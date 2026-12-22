import path from "node:path";

import type { RegisterCommands } from "../lib/context.js";

export const registerGenerationAttachmentCommands: RegisterCommands = (program, { client, print }) => {
    const attachment = program.command("generation-attachment").description("Work with AI generation reference files");

    attachment
        .command("upload")
        .description("Upload a reference file to use within 23 hours")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--path <path>", "local file path")
        .option("--name <name>", "attachment name (default: name of the local file)")
        .action(async (options) => {
            const data = await (await client()).generationAttachments.upload(options.project, {
                name: options.name ?? path.basename(options.path),
                path: options.path
            });
            print({ data });
        });
};
