import { describeAuth, requireAuth, resolveAuth, type Auth } from "../lib/auth.js";
import { readConfig, updateConfig } from "../lib/config.js";
import type { RegisterCommands } from "../lib/context.js";
import { AUTH_HINTS } from "../lib/errors.js";
import { logIn } from "../lib/oauth.js";
import { promptApiKey } from "../lib/prompts.js";
import { formatSuccess, formatWarning } from "../lib/ui.js";

const sourceLabels: Record<Auth["source"], string> = {
    "environment": "YOUVICO_API_KEY",
    "workload-identity": "workload identity",
    "login": "browser login",
    "config": "saved API key"
};

export const registerAuthCommands: RegisterCommands = (program, { env, stdout, stderr }) => {
    const auth = program.command("auth").description("Manage YouViCo API authentication");

    auth
        .command("login")
        .description("Log in with your browser")
        .action(async () => {
            await updateConfig(env, { login: await logIn(env, stderr), apiKey: undefined });

            const { source } = await requireAuth(env);
            stdout(formatSuccess({
                title: "Logged in",
                body: await describeAuth(env, { source: "login" }),
                hints: source === "login"
                    ? []
                    : [`Commands still use ${sourceLabels[source]} from your environment. Unset it to use this login.`]
            }));
        });

    auth
        .command("api")
        .description("Prompt for, validate, and save an API key")
        .action(async () => {
            const apiKey = await promptApiKey();
            const details = await describeAuth(env, { source: "config", apiKey });

            await updateConfig(env, { apiKey, login: undefined });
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
        .description("Remove the saved login or API key")
        .action(async () => {
            const { login } = await readConfig(env);

            await updateConfig(env, { apiKey: undefined, login: undefined });
            stdout(formatSuccess({
                title: "Saved credential removed",
                hints: login ? ["To also revoke access, disconnect YouViCo CLI: https://platform.youvico.com/connected-apps"] : []
            }));
        });
};
