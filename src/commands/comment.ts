import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { collectReference, nextOption, parseNonNegativeInteger, prevOption, requireTarget, toReference, yesOption } from "../lib/options.js";

export const registerCommentCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const comment = program.command("comment").description("Work with comments");

    comment
        .command("list")
        .description("List a file's, project's, or draft's comments")
        .option("--file <id>", "file ID")
        .addOption(new Option("--project <id>", "project ID").conflicts("file"))
        .addOption(new Option("--draft <id>", "draft ID").conflicts(["file", "project"]))
        .addOption(new Option("--sort <field>", "sort field").choices(["createdAt", "anchor"] as const).default("createdAt" as const))
        .addOption(new Option("--direction <direction>", "sort direction").choices(["asc", "desc"] as const).default("asc" as const))
        .option("--keyword <keyword>", "search keyword")
        .option("--user <id>", "only comments by this user (repeatable)", collectReference)
        .option("--has-anchor", "only comments with a timestamp or page")
        .option("--no-has-anchor", "only comments without a timestamp or page")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async ({ file, project, draft, sort, direction, user, ...filters }) => {
            const target = requireTarget({ file, project, draft });
            const params = { ...filters, sort: { type: sort, direction }, users: user };
            const { comments } = await client();

            switch (target.type) {
                case "file": return print(await comments.listForFile(target.id, params));
                case "project": return print(await comments.listForProject(target.id, params));
                case "draft": return print(await comments.listForDraft(target.id, params));
            }
        });

    comment
        .command("get")
        .description("Get a comment")
        .requiredOption("--id <id>", "comment ID")
        .action(async ({ id }) => print(await (await client()).comments.get(id)));

    comment
        .command("replies")
        .description("List a comment's replies")
        .requiredOption("--comment <id>", "comment ID")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async ({ comment: id, ...page }) => print(await (await client()).comments.replies(id, page)));

    comment
        .command("create")
        .description("Comment on a file, project, or draft")
        .option("--file <id>", "file ID")
        .addOption(new Option("--project <id>", "project ID").conflicts(["file", "anchor", "duration"]))
        .addOption(new Option("--draft <id>", "draft ID").conflicts(["file", "project"]))
        .addOption(new Option("--node <id>", "draft node to comment on (default: the whole draft)").conflicts(["file", "project", "parent"]))
        .option("--content <content>", "comment text")
        .option("--parent <id>", "comment ID to reply to")
        .option("--attachment <id>", "uploaded comment attachment ID (repeatable)", collectReference)
        .option("--anchor <number>", "video timestamp in milliseconds (from the start of --node, if set), or document page number", parseNonNegativeInteger)
        .option("--duration <number>", "duration in the same unit as --anchor", parseNonNegativeInteger)
        .action(async ({ file, project, draft, node, content, parent, attachment: attachments, anchor, duration }) => {
            const target = requireTarget({ file, project, draft });

            if (duration !== undefined && anchor === undefined) {
                throw new Error("Use --duration only with --anchor.");
            }
            if (!content && anchor === undefined && !attachments) {
                throw new Error("Pass --content, --anchor, or --attachment.");
            }

            const params = { content, parent: toReference(parent), attachments };
            const { comments } = await client();

            switch (target.type) {
                case "file": return print(await comments.createForFile(target.id, { ...params, anchor, duration }));
                case "project": return print(await comments.createForProject(target.id, params));
                case "draft": return print(await comments.createForDraft(target.id, { ...params, node: toReference(node), anchor, duration }));
            }
        });

    comment
        .command("update")
        .description("Update your comment")
        .requiredOption("--id <id>", "comment ID")
        .requiredOption("--content <content>", "comment text")
        .action(async ({ id, content }) => print(await (await client()).comments.update(id, { content })));

    comment
        .command("delete")
        .description("Delete your comment")
        .requiredOption("--id <id>", "comment ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete comment", id, yes);
            print(await (await client()).comments.delete(id));
        });
};
