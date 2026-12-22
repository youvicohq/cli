import { readFileSync, statSync, chmodSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { maskApiKey } from "../src/lib/auth.js";
import { readConfig, updateConfig } from "../src/lib/config.js";
import { promptApiKey } from "../src/lib/prompts.js";
import { run, stubApi, tempDir } from "./support.js";

vi.mock("../src/lib/prompts.js", () => ({ confirmDestructive: vi.fn(), promptApiKey: vi.fn() }));

const API_KEY = "xpi.live.djlasfnksaABCDEFG";
const ping = () => Response.json({
    data: { pong: true, workspace: { id: "W1", name: "Design Team", avatarUrl: null }, scopes: ["files:read", "files:write"] }
});

let env: Record<string, string>;
let configFile: string;

beforeEach(() => {
    env = { YOUVICO_CONFIG_DIR: tempDir() };
    configFile = path.join(env.YOUVICO_CONFIG_DIR!, "config.json");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

test("auth api validates the key before saving it privately", async () => {
    vi.mocked(promptApiKey).mockResolvedValue(API_KEY);

    stubApi(() => Response.json({ error: { code: "INVALID", message: "Invalid key." } }, { status: 401 }));
    await expect(run("auth api", { env })).resolves.toMatchObject({ exitCode: 1 });
    await expect(readConfig(env)).resolves.toEqual({});

    const requests = stubApi(ping);
    const result = await run("auth api", { env });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain(API_KEY);
    expect(requests).toMatchObject([{ url: "/ping", authorization: `Bearer ${API_KEY}` }]);
    await expect(readConfig(env)).resolves.toEqual({ apiKey: API_KEY });
    expect(statSync(configFile).mode & 0o777).toBe(0o600);
});

test("auth status describes the credential in use", async () => {
    stubApi(ping);
    await updateConfig(env, { apiKey: "saved-key" });

    const saved = await run("auth status", { env });
    const environment = await run("auth status", { env: { ...env, YOUVICO_API_KEY: API_KEY } });

    expect(saved.stdout).toContain("configured via saved API key");
    expect(environment.stdout).toContain("configured via YOUVICO_API_KEY");
    expect(environment.stdout).toContain("Workspace: Design Team (W1)");
    expect(environment.stdout).toContain("API key: xpi.live.djlasfnksa....");
    expect(environment.stdout).toContain("Scopes: files:read, files:write");
});

test("workload identity takes precedence over the saved key", async () => {
    vi.stubEnv("YOUVICO_IDENTITY_TOKEN_FILE", undefined);
    vi.stubEnv("YOUVICO_IDENTITY_TOKEN", "platform-jwt");
    await updateConfig(env, { apiKey: "saved-key" });

    const requests = stubApi(({ url }) => url.endsWith("/auth/oauth/token")
        ? Response.json({ access_token: "xwif.token", token_type: "Bearer", expires_in: 3600 })
        : undefined);
    const result = await run("project list.deleted", { env: { ...env, YOUVICO_WIF_RULE_ID: "R1" } });

    expect(result.exitCode).toBe(0);
    expect(requests[0]?.body).toContain("wif_rule_id=R1");
    expect(requests[1]?.authorization).toBe("Bearer xwif.token");
});

test("commands without a credential explain how to set one", async () => {
    const requests = stubApi();

    expect((await run("auth status", { env })).stdout).toContain("Authentication is not configured");
    await expect(run("project list.deleted", { env })).resolves.toMatchObject({
        exitCode: 1, stderr: expect.stringContaining("youvico auth login")
    });
    expect(requests).toEqual([]);
});

test("auth clear and config clear leave each other's values", async () => {
    await updateConfig(env, { apiKey: "saved-key", baseUrl: "https://a.test", timeoutMs: 1000 });

    await run("config clear --timeout-ms", { env });
    await expect(readConfig(env)).resolves.toEqual({ apiKey: "saved-key", baseUrl: "https://a.test" });

    await run("auth clear", { env });
    await expect(readConfig(env)).resolves.toEqual({ baseUrl: "https://a.test" });

    await run("config clear", { env });
    await expect(readConfig(env)).resolves.toEqual({});
});

test("config set merges values that requests then use", async () => {
    await run("config set --base-url https://a.test/api", { env });
    await run("config set --timeout-ms 1000", { env });

    expect(JSON.parse((await run("config get", { env })).stdout)).toEqual({ baseUrl: "https://a.test/api", timeoutMs: 1000 });

    const requests = stubApi();
    await run("skill list", { env: { ...env, YOUVICO_API_KEY: "key" } });
    expect(requests).toMatchObject([{ url: "https://a.test/api/skills" }]);
});

test("config get never prints the API key", async () => {
    await updateConfig(env, { apiKey: "saved-key" });
    expect((await run("config get", { env })).stdout).toBe("{}");
});

test("saving restores private permissions on an existing file", async () => {
    await updateConfig(env, { apiKey: "saved-key" });
    chmodSync(configFile, 0o644);
    await updateConfig(env, { timeoutMs: 1000 });

    expect(statSync(configFile).mode & 0o777).toBe(0o600);
});

test.each(["{broken", "[]"])("a config file containing %s is reported and kept", async (content) => {
    writeFileSync(configFile, content);
    const result = await run("config set --timeout-ms 1000", { env });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("is not a valid config file");
    expect(readFileSync(configFile, "utf8")).toBe(content);
});

test("masks keys without revealing a whole one", () => {
    expect(maskApiKey(API_KEY)).toBe("xpi.live.djlasfnksa....");
    expect(maskApiKey("xpi.live.djlasfnksa")).toBe("xpi.....");
    expect(maskApiKey("short")).toBe("shor....");
});
