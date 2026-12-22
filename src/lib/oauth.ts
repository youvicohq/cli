import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { CredentialsProvider } from "@youvico/api";

import { readConfig, withConfigLock, type Env, type SavedLogin } from "./config.js";
import { CancelledError } from "./errors.js";

/** Official client registered in the YouViCo API, which also holds its name, logo, and loopback callback address. */
const CLIENT_ID = "youvico-cli";
const CALLBACK_PATH = "/callback";
const LOGO_URL = "https://files.youvico.com/static/icons/youvico-logo-tile.png";
const DEFAULT_BASE_URL = "https://api.youvico.com/api";
const LOGIN_TIMEOUT_MS = 5 * 60_000;

/** Must stay below the lock's stale time, because tokens are refreshed under the config lock. */
const REQUEST_TIMEOUT_MS = 15_000;
const REFRESH_BEFORE_MS = 60_000;

type AuthorizationServer = {
    issuer: string;
    authorization_endpoint: string;
    token_endpoint: string;
};

/** Logs in through the browser with the authorization code flow and PKCE. */
export async function logIn(env: Env, log: (text: string) => void): Promise<SavedLogin> {
    const { baseUrl = DEFAULT_BASE_URL } = await readConfig(env);
    const server = await discover(baseUrl);
    const verifier = randomBytes(32).toString("base64url");
    const state = randomBytes(32).toString("base64url");
    const callback = await listenForCallback(state, server.issuer);

    try {
        const url = new URL(server.authorization_endpoint);
        url.search = new URLSearchParams({
            response_type: "code",
            client_id: CLIENT_ID,
            redirect_uri: callback.redirectUri,
            code_challenge: createHash("sha256").update(verifier).digest("base64url"),
            code_challenge_method: "S256",
            state
        }).toString();

        log(`Opening your browser to log in. If it does not open, visit:\n\n${url}\n`);
        openBrowser(url.toString());

        return await requestTokens(server.token_endpoint, {
            grant_type: "authorization_code",
            code: await callback.code,
            redirect_uri: callback.redirectUri,
            code_verifier: verifier
        });
    }
    finally {
        callback.close();
    }
}

/** Sends the saved access token, and refreshes it when it is about to expire or was rejected. */
export function savedLogin(env: Env): CredentialsProvider {
    let rejected: string | undefined;

    const isUsable = (login: SavedLogin) => login.accessToken !== rejected && login.expiresAt - Date.now() > REFRESH_BEFORE_MS;

    return {
        async getToken() {
            const { login } = await readConfig(env);
            if (login && isUsable(login)) {
                return login.accessToken;
            }

            // A refresh token works once, and reusing it later revokes the whole login. So only one process
            // refreshes at a time, and the others pick up what it saved.
            return await withConfigLock(env, async (save) => {
                const { login: current } = await readConfig(env);
                if (!current) {
                    throw new Error("Not logged in. Run `youvico auth login`.");
                }
                if (isUsable(current)) {
                    return current.accessToken;
                }

                try {
                    const next = await requestTokens(current.tokenEndpoint, {
                        grant_type: "refresh_token",
                        refresh_token: current.refreshToken
                    });

                    await save({ login: next });
                    return next.accessToken;
                }
                catch (error) {
                    if (error instanceof OAuthError && error.code === "invalid_grant") {
                        await save({ login: undefined });
                        throw new Error("Your login has expired or was disconnected. Run `youvico auth login`.");
                    }
                    throw error;
                }
            });
        },
        invalidate(token) {
            rejected = token;
        }
    };
}

class OAuthError extends Error {
    constructor(readonly code: string | undefined, description: string) {
        super(`Login failed: ${description}`);
    }
}

async function discover(baseUrl: string): Promise<AuthorizationServer> {
    // OAuth endpoints sit at the server root, outside the `/api` prefix.
    const root = baseUrl.replace(/\/+$/, "").replace(/\/api$/, "");
    const response = await fetch(`${root}/.well-known/oauth-authorization-server`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const server = response.ok ? await response.json() as Partial<AuthorizationServer> : {};

    if (!server.issuer || !server.authorization_endpoint || !server.token_endpoint) {
        throw new Error(`${root} does not support browser login. Run \`youvico auth api\` instead.`);
    }

    return server as AuthorizationServer;
}

async function requestTokens(tokenEndpoint: string, params: Record<string, string>): Promise<SavedLogin> {
    const requestedAt = Date.now();
    const response = await fetch(tokenEndpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "accept": "application/json" },
        body: new URLSearchParams({ client_id: CLIENT_ID, ...params }).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const body = await response.json().catch(() => ({})) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error?: string;
        error_description?: string;
    };

    if (!response.ok) {
        throw new OAuthError(body.error, body.error_description ?? body.error ?? `the server answered ${response.status}.`);
    }
    if (!body.access_token || !body.refresh_token || !body.expires_in) {
        throw new OAuthError(undefined, "the server sent an invalid token response.");
    }

    return {
        tokenEndpoint,
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        expiresAt: requestedAt + body.expires_in * 1000
    };
}

/** Waits on a loopback port for the browser to come back with the authorization code. */
async function listenForCallback(state: string, issuer: string) {
    let resolve!: (code: string) => void;
    let reject!: (reason: unknown) => void;
    const code = new Promise<string>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });

    const server = createServer((request, response) => {
        const { pathname, searchParams } = new URL(request.url ?? "/", "http://127.0.0.1");

        // Any page can call this port, so ignore requests that do not answer this login.
        if (pathname !== CALLBACK_PATH || searchParams.get("state") !== state || searchParams.get("iss") !== issuer) {
            response.writeHead(404).end();
            return;
        }

        const received = searchParams.get("code");
        const error = searchParams.get("error");

        response
            .writeHead(200, { "content-type": "text/html; charset=utf-8", "connection": "close" })
            .end(callbackPage(received ? "Return to your terminal to continue." : "Login was not completed. You can close this tab."));

        if (received) {
            resolve(received);
        }
        else if (error === "access_denied") {
            reject(new CancelledError());
        }
        else {
            reject(new OAuthError(error ?? undefined, searchParams.get("error_description") ?? error ?? "no code was returned."));
        }
    });
    const timeout = setTimeout(() => reject(new Error("Login timed out. Run `youvico auth login` again.")), LOGIN_TIMEOUT_MS);

    await new Promise<void>((listening, failed) => {
        server.once("error", failed).listen(0, "127.0.0.1", listening);
    });

    return {
        code,
        redirectUri: `http://127.0.0.1:${(server.address() as AddressInfo).port}${CALLBACK_PATH}`,
        close() {
            clearTimeout(timeout);
            server.close();
        }
    };
}

function callbackPage(message: string) {
    return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>YouViCo CLI</title>
<style>
    :root { color-scheme: light dark; }
    body { display: grid; place-content: center; justify-items: center; gap: 12px; min-height: 100vh; margin: 0; font: 16px system-ui, sans-serif; }
    img { width: 64px; height: 64px; border-radius: 14px; }
    h1, p { margin: 0; }
    h1 { font-size: 20px; }
</style>
<img src="${LOGO_URL}" alt="">
<h1>YouViCo CLI</h1>
<p>${message}</p>
</html>
`;
}

function openBrowser(url: string) {
    const [command, ...args] = process.platform === "darwin"
        ? ["open", url]
        : process.platform === "win32"
            ? ["rundll32", "url.dll,FileProtocolHandler", url]
            : ["xdg-open", url];

    // The URL is printed too, so a machine without a browser is fine.
    spawn(command!, args, { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
}
