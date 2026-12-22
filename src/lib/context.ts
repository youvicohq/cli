import type { Command } from "@commander-js/extra-typings";
import type { Client } from "@youvico/api";

import { createClient, requireAuth } from "./auth.js";
import type { Env } from "./config.js";
import { confirmDestructive } from "./prompts.js";

type Writer = (text: string) => void;

export type ContextOptions = {
    env?: Env;
    stdout?: Writer;
    stderr?: Writer;
    confirm?: (action: string, target: string) => Promise<void>;
};

/** What every command needs to do its work. */
export type Context = {
    env: Env;
    stdout: Writer;
    stderr: Writer;

    /** Client for the configured credential. */
    client(): Promise<Client>;

    /** Prints an API result as JSON, or `{ "ok": true }` when the API returns nothing. */
    print(result: unknown): void;

    /** Asks before a destructive action unless `yes` is set. Rejects when declined. */
    confirm(action: string, target: string, yes: boolean | undefined): Promise<void>;
};

export type RegisterCommands = (program: Command, context: Context) => void;

export function createContext({
    env = process.env,
    stdout = text => console.log(text),
    stderr = text => console.error(text),
    confirm = confirmDestructive
}: ContextOptions = {}): Context {
    return {
        env,
        stdout,
        stderr,
        client: async () => createClient(env, await requireAuth(env)),
        print: result => stdout(JSON.stringify(result ?? { ok: true }, null, 2)),
        confirm: async (action, target, yes) => {
            if (!yes) {
                await confirm(action, target);
            }
        }
    };
}
