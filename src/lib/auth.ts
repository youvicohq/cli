import { Client, credentials } from "@youvico/api";

import { readConfig, type Env } from "./config.js";
import { savedLogin } from "./oauth.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const API_KEY_PREVIEW_LENGTH = 19;
const SHORT_API_KEY_PREVIEW_LENGTH = 4;

export type Auth =
    | { source: "environment" | "config"; apiKey: string } |
    { source: "workload-identity" | "login" };

/** Finds the credential to use: `YOUVICO_API_KEY`, then workload identity, then the saved login or API key. */
export async function resolveAuth(env: Env): Promise<Auth | undefined> {
    if (env.YOUVICO_API_KEY) {
        return { source: "environment", apiKey: env.YOUVICO_API_KEY };
    }
    if (env.YOUVICO_WIF_RULE_ID) {
        return { source: "workload-identity" };
    }

    const { apiKey, login } = await readConfig(env);
    if (login) {
        return { source: "login" };
    }

    return apiKey ? { source: "config", apiKey } : undefined;
}

export async function requireAuth(env: Env) {
    const auth = await resolveAuth(env);
    if (!auth) {
        throw new Error("Not logged in. Run `youvico auth login` or set YOUVICO_API_KEY.");
    }

    return auth;
}

export async function createClient(env: Env, auth: Auth) {
    const { baseUrl, timeoutMs = DEFAULT_TIMEOUT_MS } = await readConfig(env);

    return new Client({
        credentials: credentialsFor(env, auth),
        baseUrl,
        timeoutMs
    });
}

function credentialsFor(env: Env, auth: Auth) {
    switch (auth.source) {
        case "workload-identity": return credentials.workloadIdentity({ ruleId: env.YOUVICO_WIF_RULE_ID });
        case "login": return savedLogin(env);
        default: return credentials.apiKey({ key: auth.apiKey });
    }
}

/** Checks the credential against the API and describes what it belongs to. */
export async function describeAuth(env: Env, auth: Auth) {
    const { data: { workspace, scopes } } = await (await createClient(env, auth)).ping();

    return [
        `Workspace: ${workspace.name} (${workspace.id})`,
        ...auth.source === "workload-identity" ? [`Trust rule: ${env.YOUVICO_WIF_RULE_ID}`] : [],
        ..."apiKey" in auth ? [`API key: ${maskApiKey(auth.apiKey)}`] : [],
        `Scopes: ${scopes.join(", ") || "none"}`
    ].join("\n");
}

export function maskApiKey(apiKey: string) {
    const length = apiKey.length > API_KEY_PREVIEW_LENGTH ? API_KEY_PREVIEW_LENGTH : SHORT_API_KEY_PREVIEW_LENGTH;
    return `${apiKey.slice(0, length)}....`;
}
