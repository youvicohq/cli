import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { readConfig, updateConfig } from "../src/lib/config.js";
import { run, stubApi, tempDir } from "./support.js";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

const ISSUER = "https://api.youvico.com";
const TOKEN_ENDPOINT = `${ISSUER}/auth/oauth/token`;
const realFetch = globalThis.fetch;

let env: Record<string, string>;
let consentUrl: URL | undefined;

beforeEach(() => {
    env = { YOUVICO_CONFIG_DIR: tempDir() };
});

afterEach(() => vi.unstubAllGlobals());

const tokens = (id: number) => Response.json({ access_token: `access-${id}`, refresh_token: `refresh-${id}`, token_type: "Bearer", expires_in: 3600 });
const login = (expiresAt: number) => ({ tokenEndpoint: TOKEN_ENDPOINT, accessToken: "access-1", refreshToken: "refresh-1", expiresAt });

function stubServer(token: () => Response = () => tokens(1)) {
    return stubApi(({ url }) => {
        if (url.endsWith("/.well-known/oauth-authorization-server")) {
            return Response.json({ issuer: ISSUER, authorization_endpoint: "https://app.youvico.com/oauth/authorize", token_endpoint: TOKEN_ENDPOINT });
        }
        if (url === TOKEN_ENDPOINT) {
            return token();
        }
        if (url === "/ping") {
            return Response.json({ data: { pong: true, workspace: { id: "W1", name: "Design Team", avatarUrl: null }, scopes: ["files:read"] } });
        }
        return undefined;
    });
}

/** Stands in for the browser: receives the consent URL and calls back with each set of parameters. */
function stubBrowser(...callbacks: Record<string, string>[]) {
    const statuses: number[] = [];

    vi.mocked(spawn).mockImplementation(((_command: string, args: string[]) => {
        consentUrl = new URL(args.at(-1)!);
        void (async () => {
            for (const params of callbacks) {
                const url = new URL(consentUrl!.searchParams.get("redirect_uri")!);
                url.search = new URLSearchParams({ state: consentUrl!.searchParams.get("state")!, iss: ISSUER, ...params }).toString();
                statuses.push((await realFetch(url)).status);
            }
        })();
        return Object.assign(new EventEmitter(), { unref: () => undefined });
    }) as unknown as typeof spawn);

    return statuses;
}

test("logs in as the official client with PKCE and replaces the saved API key", async () => {
    await updateConfig(env, { apiKey: "saved-key" });
    stubBrowser({ code: "the-code" });
    const requests = stubServer();
    const result = await run("auth login", { env });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("Workspace: Design Team (W1)");
    expect(result.stdout + result.stderr).not.toContain("access-1");
    expect(result.stderr).toContain(consentUrl!.href);

    const query = consentUrl!.searchParams;
    expect(Object.fromEntries(query)).toMatchObject({ response_type: "code", client_id: "youvico-cli", code_challenge_method: "S256" });
    expect(query.get("redirect_uri")).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);

    const exchange = new URLSearchParams(requests.find(({ url }) => url === TOKEN_ENDPOINT)!.body as string);
    expect(Object.fromEntries(exchange)).toEqual({
        grant_type: "authorization_code",
        client_id: "youvico-cli",
        code: "the-code",
        redirect_uri: query.get("redirect_uri"),
        code_verifier: expect.any(String)
    });
    expect(createHash("sha256").update(exchange.get("code_verifier")!).digest("base64url")).toBe(query.get("code_challenge"));

    expect(requests.at(-1)).toMatchObject({ url: "/ping", authorization: "Bearer access-1" });
    expect(await readConfig(env)).toEqual({ login: { ...login(0), expiresAt: expect.any(Number) } });
});

test("ignores callbacks with another state or issuer", async () => {
    const statuses = stubBrowser({ code: "forged", state: "other" }, { code: "forged", iss: "https://evil.test" }, { code: "real" });
    const requests = stubServer();

    expect((await run("auth login", { env })).exitCode).toBe(0);
    expect(statuses.slice(0, 2)).toEqual([404, 404]);
    expect(requests.filter(({ url }) => url === TOKEN_ENDPOINT).map(({ body }) => new URLSearchParams(body as string).get("code"))).toEqual(["real"]);
});

test("denying consent changes nothing", async () => {
    await updateConfig(env, { apiKey: "saved-key" });
    stubBrowser({ error: "access_denied" });
    stubServer();

    expect((await run("auth login", { env })).exitCode).toBe(130);
    expect(await readConfig(env)).toEqual({ apiKey: "saved-key" });
});

test("uses a valid access token without refreshing", async () => {
    await updateConfig(env, { login: login(Date.now() + 3_600_000) });
    const requests = stubServer();

    await run("skill list", { env });
    expect(requests).toMatchObject([{ url: "/skills", authorization: "Bearer access-1" }]);
});

test("commands running at once refresh an expired token only once", async () => {
    await updateConfig(env, { login: login(Date.now()) });
    const requests = stubServer(() => tokens(2));
    const results = await Promise.all(Array.from({ length: 5 }, () => run("skill list", { env })));

    expect(results.map(({ exitCode }) => exitCode)).toEqual([0, 0, 0, 0, 0]);
    const refreshes = requests.filter(({ url }) => url === TOKEN_ENDPOINT);
    expect(refreshes).toHaveLength(1);
    expect(Object.fromEntries(new URLSearchParams(refreshes[0]!.body as string))).toEqual({
        grant_type: "refresh_token", client_id: "youvico-cli", refresh_token: "refresh-1"
    });
    expect(requests.filter(({ url }) => url === "/skills").every(({ authorization }) => authorization === "Bearer access-2")).toBe(true);
    expect((await readConfig(env)).login?.refreshToken).toBe("refresh-2");
});

test("refreshes and retries when the API rejects the token", async () => {
    await updateConfig(env, { login: login(Date.now() + 3_600_000) });
    const requests = stubApi(({ url, authorization }) => {
        if (url === TOKEN_ENDPOINT) {
            return tokens(2);
        }
        return authorization === "Bearer access-1" ? new Response(null, { status: 401 }) : undefined;
    });

    expect((await run("skill list", { env })).exitCode).toBe(0);
    expect(requests.map(({ url }) => url)).toEqual(["/skills", TOKEN_ENDPOINT, "/skills"]);
});

test("forgets a login the server no longer accepts, but keeps it through an outage", async () => {
    await updateConfig(env, { login: login(Date.now()) });

    stubServer(() => new Response("Unavailable", { status: 503 }));
    expect((await run("skill list", { env })).stderr).toContain("the server answered 503");
    expect((await readConfig(env)).login).toBeDefined();

    stubServer(() => Response.json({ error: "invalid_grant" }, { status: 400 }));
    const result = await run("skill list", { env });
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("Run `youvico auth login`");
    expect(await readConfig(env)).toEqual({});
});

test("auth clear removes the login and tells how to revoke it", async () => {
    await updateConfig(env, { login: login(0) });

    expect((await run("auth clear", { env })).stdout).toContain("connected-apps");
    expect(await readConfig(env)).toEqual({});
});
