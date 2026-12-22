import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

/** A lock older than this was left by a process that died. Work under the lock must finish sooner. */
const STALE_LOCK_MS = 30_000;
const LOCK_RETRY_MS = 50;

export type Env = Record<string, string | undefined>;

export type SavedLogin = {
    tokenEndpoint: string;
    accessToken: string;
    refreshToken: string;

    /** Unix time in milliseconds. */
    expiresAt: number;
};

export type Config = {
    /** Only one of `apiKey` and `login` is saved at a time. */
    apiKey?: string;
    login?: SavedLogin;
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
    await withConfigLock(env, save => save(changes));
}

/** Runs `work` while no other CLI process can change the config. `work` saves with the function it receives. */
export async function withConfigLock<T>(env: Env, work: (save: (changes: Config) => Promise<void>) => Promise<T>) {
    const file = configPath(env);
    const lock = `${file}.lock`;

    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await acquireLock(lock);

    try {
        return await work(async changes => writeConfig(file, { ...await readConfig(env), ...changes }));
    }
    finally {
        await rm(lock, { force: true });
    }
}

/** Replaces the file in one step, so a reader never sees half of it. */
async function writeConfig(file: string, config: Config) {
    const temporary = `${file}.${process.pid}.tmp`;

    await writeFile(temporary, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
    await rename(temporary, file);
}

async function acquireLock(lock: string) {
    for (;;) {
        try {
            await (await open(lock, "wx")).close();
            return;
        }
        catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
                throw error;
            }
        }

        const createdAt = await stat(lock).then(({ mtimeMs }) => mtimeMs, () => undefined);

        if (createdAt !== undefined && Date.now() - createdAt > STALE_LOCK_MS) {
            await rm(lock, { force: true });
        }
        else {
            await sleep(LOCK_RETRY_MS);
        }
    }
}
