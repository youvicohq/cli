import path from "node:path";

import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { requireTarget, yesOption } from "../lib/options.js";

export const registerCommentAttachmentCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const attachment = program.command("comment-attachment").description("Work with comment attachments");

    attachment
        .command("upload")
        .description("Upload an attachment for a file, project, or draft comment")
        .option("--file <id>", "file ID")
        .addOption(new Option("--project <id>", "project ID, also for a comment on one of its drafts").conflicts("file"))
        .requiredOption("--path <path>", "local file path")
        .option("--name <name>", "attachment name (default: name of the local file)")
        .action(async (options) => {
            const target = requireTarget({ file: options.file, project: options.project });
            const params = { name: options.name ?? path.basename(options.path), path: options.path };
            const { commentAttachments } = await client();
            const data = target.type === "file"
                ? await commentAttachments.uploadForFile(target.id, params)
                : await commentAttachments.uploadForProject(target.id, params);

            print({ data });
        });

    attachment
        .command("download.url")
        .description("Issue a download URL")
        .requiredOption("--id <id>", "comment attachment ID")
        .action(async ({ id }) => print(await (await client()).commentAttachments.getDownloadUrl(id)));

    attachment
        .command("delete")
        .description("Delete an attachment")
        .requiredOption("--id <id>", "comment attachment ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete comment attachment", id, yes);
            print(await (await client()).commentAttachments.delete(id));
        });
};
