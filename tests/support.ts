import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { vi } from "vitest";

import type { ContextOptions } from "../src/lib/context.js";
import { main } from "../src/program.js";

export type SentRequest = {
    method: string;
    url: string;
    authorization: string | null;
    body: unknown;
};

export function tempDir() {
    return mkdtempSync(path.join(tmpdir(), "youvico-cli-"));
}

/** Replaces `fetch` below the real SDK and records what is sent. Answers `204` unless `respond` returns a response. */
export function stubApi(respond: (request: SentRequest) => Response | undefined = () => undefined) {
    const requests: SentRequest[] = [];

    vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit = {}) => {
        const headers = new Headers(init.headers);
        const request = {
            method: init.method ?? "GET",
            url: String(url).replace("https://api.youvico.com/api", ""),
            authorization: headers.get("authorization"),
            body: headers.get("content-type") === "application/json" ? JSON.parse(init.body as string) : init.body
        };

        requests.push(request);
        return respond(request) ?? new Response(null, { status: 204 });
    });

    return requests;
}

/** Runs a command line, where single quotes group words. Uses an API key and an empty config directory by default. */
export async function run(command: string, options: ContextOptions = {}) {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const args = (command.match(/'[^']*'|\S+/g) ?? []).map(arg => arg.replace(/^'(.*)'$/, "$1"));
    const exitCode = await main(args, {
        env: { YOUVICO_API_KEY: "test-key", YOUVICO_CONFIG_DIR: tempDir() },
        stdout: text => stdout.push(text),
        stderr: text => stderr.push(text),
        ...options
    });

    return { exitCode, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}
