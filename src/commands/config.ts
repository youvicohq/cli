import { readConfig, updateConfig } from "../lib/config.js";
import type { RegisterCommands } from "../lib/context.js";
import { parseHttpUrl, parsePositiveInteger } from "../lib/options.js";
import { formatSuccess } from "../lib/ui.js";

export const registerConfigCommands: RegisterCommands = (program, { env, stdout, print }) => {
    const config = program.command("config").description("Manage CLI configuration");

    config
        .command("get")
        .description("Print CLI configuration")
        .action(async () => {
            const { baseUrl, timeoutMs } = await readConfig(env);
            print({ baseUrl, timeoutMs });
        });

    config
        .command("set")
        .description("Set CLI configuration")
        .option("--base-url <url>", "YouViCo API base URL", parseHttpUrl)
        .option("--timeout-ms <ms>", "request timeout in milliseconds", parsePositiveInteger)
        .action(async (options) => {
            if (Object.keys(options).length === 0) {
                throw new Error("Pass --base-url or --timeout-ms.");
            }

            await updateConfig(env, options);
            stdout(formatSuccess({ title: "Config saved" }));
        });

    config
        .command("clear")
        .description("Clear CLI configuration, or only the given options")
        .option("--base-url", "clear the saved base URL")
        .option("--timeout-ms", "clear the saved timeout")
        .action(async ({ baseUrl, timeoutMs }) => {
            const all = !baseUrl && !timeoutMs;

            await updateConfig(env, {
                ...(all || baseUrl) && { baseUrl: undefined },
                ...(all || timeoutMs) && { timeoutMs: undefined }
            });
            stdout(formatSuccess({ title: "Config cleared" }));
        });
};
