import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

export type Env = Record<string, string | undefined>;

export type Config = {
    apiKey?: string;
    baseUrl?: string;
    timeoutMs?: number;
};

function configPath(env: Env) {
    return path.join(env.YOUVICO_CONFIG_DIR || path.join(homedir(), ".config", "youvico"), "config.json");
}

export async function readConfig(env: Env): Promise<Config> {
    const file = configPath(env);
    let raw: string;

    try {
        raw = await readFile(file, "utf8");
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return {};
        }
        throw error;
    }

    try {
        const parsed: unknown = JSON.parse(raw);

        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
            return parsed;
        }
    }
    catch {
        // Reported below, together with JSON that is not an object.
    }

    throw new Error(`${file} is not a valid config file. Fix or delete it.`);
}

/** Merges `changes` into the saved config. A key set to `undefined` is removed. */
export async function updateConfig(env: Env, changes: Config) {
    const file = configPath(env);
    const config = { ...await readConfig(env), ...changes };

    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
    // `mode` applies only to new files.
    await chmod(file, 0o600);
}
