import { readFileSync } from "node:fs";

import { Command, CommanderError } from "@commander-js/extra-typings";

import { registerAccessLinkCommands } from "./commands/access-link.js";
import { registerAiModelCommands } from "./commands/ai-model.js";
import { registerAuthCommands } from "./commands/auth.js";
import { registerCommentAttachmentCommands } from "./commands/comment-attachment.js";
import { registerCommentReactionCommands } from "./commands/comment-reaction.js";
import { registerCommentCommands } from "./commands/comment.js";
import { registerConfigCommands } from "./commands/config.js";
import { registerDraftCommands } from "./commands/draft.js";
import { registerFileCommands } from "./commands/file.js";
import { registerFolderCommands } from "./commands/folder.js";
import { registerGenerationAttachmentCommands } from "./commands/generation-attachment.js";
import { registerProjectMemberCommands } from "./commands/project-member.js";
import { registerProjectCommands } from "./commands/project.js";
import { registerScheduleCommands } from "./commands/schedule.js";
import { registerSkillVersionCommands } from "./commands/skill-version.js";
import { registerSkillCommands } from "./commands/skill.js";
import { registerWorkspaceCommands } from "./commands/workspace.js";
import { createContext, type Context, type ContextOptions } from "./lib/context.js";
import { CancelledError, formatError } from "./lib/errors.js";
import { formatCancelled } from "./lib/ui.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };

const registrars = [
    registerAuthCommands,
    registerConfigCommands,
    registerWorkspaceCommands,
    registerProjectCommands,
    registerProjectMemberCommands,
    registerAccessLinkCommands,
    registerScheduleCommands,
    registerFolderCommands,
    registerFileCommands,
    registerDraftCommands,
    registerAiModelCommands,
    registerGenerationAttachmentCommands,
    registerCommentCommands,
    registerCommentAttachmentCommands,
    registerCommentReactionCommands,
    registerSkillCommands,
    registerSkillVersionCommands
];

function createProgram(context: Context) {
    // Subcommands inherit these settings, so they must be set before registration.
    const program = new Command("youvico")
        .description("YouViCo command-line interface")
        .version(version, "-v, --version", "print CLI version")
        .showHelpAfterError("Run the command with --help to see its options.")
        .configureOutput({
            writeOut: text => context.stdout(text.trimEnd()),
            writeErr: text => context.stderr(text.trimEnd())
        })
        .exitOverride();

    program
        .command("version")
        .description("Print CLI version")
        .action(() => context.stdout(version));

    for (const register of registrars) {
        register(program, context);
    }

    return program;
}

/** Runs the CLI with `args` and returns its exit code. */
export async function main(args: string[], options?: ContextOptions) {
    const context = createContext(options);

    try {
        await createProgram(context).parseAsync(args, { from: "user" });
        return 0;
    }
    catch (error) {
        if (error instanceof CommanderError) {
            // Commander has already printed the message.
            return error.exitCode;
        }
        if (error instanceof CancelledError) {
            context.stderr(formatCancelled());
            return 130;
        }

        context.stderr(formatError(error));
        return 1;
    }
}
