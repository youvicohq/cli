import type { RegisterCommands } from "../lib/context.js";
import { yesOption } from "../lib/options.js";

export const registerCommentReactionCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const reaction = program.command("comment-reaction").description("Work with emoji reactions to comments");

    reaction
        .command("list")
        .description("List a comment's reactions")
        .requiredOption("--comment <id>", "comment ID")
        .action(async ({ comment }) => print(await (await client()).reactions.list(comment)));

    reaction
        .command("create")
        .description("React to a comment")
        .requiredOption("--comment <id>", "comment ID")
        .requiredOption("--emoji <slug>", "emoji slug, such as thumbs_up")
        .action(async ({ comment, emoji }) => {
            print(await (await client()).reactions.create(comment, { emoji: { slug: emoji } }));
        });

    reaction
        .command("delete")
        .description("Remove your reaction")
        .requiredOption("--comment <id>", "comment ID")
        .requiredOption("--emoji <slug>", "emoji slug, such as thumbs_up")
        .addOption(yesOption())
        .action(async ({ comment, emoji, yes }) => {
            await confirm("Delete reaction", emoji, yes);
            print(await (await client()).reactions.delete(comment, emoji));
        });
};
