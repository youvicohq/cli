import { describeAuth, requireAuth, resolveAuth, type Auth } from "../lib/auth.js";
import { updateConfig } from "../lib/config.js";
import type { RegisterCommands } from "../lib/context.js";
import { AUTH_HINTS } from "../lib/errors.js";
import { promptApiKey } from "../lib/prompts.js";
import { formatSuccess, formatWarning } from "../lib/ui.js";

const sourceLabels: Record<Auth["source"], string> = {
    "environment": "YOUVICO_API_KEY",
    "workload-identity": "workload identity",
    "config": "saved API key"
};

export const registerAuthCommands: RegisterCommands = (program, { env, stdout }) => {
    const auth = program.command("auth").description("Manage YouViCo API authentication");

    auth
        .command("api")
        .description("Prompt for, validate, and save an API key")
        .action(async () => {
            const apiKey = await promptApiKey();
            const details = await describeAuth(env, { source: "config", apiKey });

            await updateConfig(env, { apiKey });
            stdout(formatSuccess({ title: "API key saved", body: details }));
        });

    auth
        .command("status")
        .description("Show which credential is used and what it can access")
        .action(async () => {
            const current = await resolveAuth(env);

            if (!current) {
                stdout(formatWarning({ title: "Authentication is not configured", hints: AUTH_HINTS }));
                return;
            }

            stdout(formatSuccess({
                title: `Authentication configured via ${sourceLabels[current.source]}`,
                body: await describeAuth(env, current)
            }));
        });

    auth
        .command("ping")
        .description("Check the configured credential against YouViCo")
        .action(async () => {
            stdout(formatSuccess({ title: "PONG", body: await describeAuth(env, await requireAuth(env)) }));
        });

    auth
        .command("clear")
        .description("Remove the saved API key")
        .action(async () => {
            await updateConfig(env, { apiKey: undefined });
            stdout(formatSuccess({ title: "Saved API key removed" }));
        });
};
