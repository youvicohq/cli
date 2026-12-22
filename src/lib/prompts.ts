import { confirm, password } from "@inquirer/prompts";

import { CancelledError } from "./errors.js";

// Prompts go to stderr so that stdout holds only the command's result.
const promptContext = { output: process.stderr };

export async function confirmDestructive(action: string, target: string) {
    if (!process.stdin.isTTY) {
        throw new Error(`${action} needs confirmation. Pass --yes to run it without a prompt.`);
    }

    const confirmed = await cancellable(confirm({ message: `${action} ${target}?`, default: false }, promptContext));
    if (!confirmed) {
        throw new CancelledError();
    }
}

export async function promptApiKey() {
    if (!process.stdin.isTTY) {
        throw new Error("Entering an API key needs a terminal. Set YOUVICO_API_KEY instead.");
    }

    return (await cancellable(password({
        message: "YouViCo API key",
        mask: "*",
        validate: value => value.trim() !== "" || "Enter an API key."
    }, promptContext))).trim();
}

async function cancellable<T>(prompt: Promise<T>) {
    try {
        return await prompt;
    }
    catch (error) {
        // Thrown by Inquirer on Ctrl+C.
        if (error instanceof Error && error.name === "ExitPromptError") {
            throw new CancelledError();
        }
        throw error;
    }
}
