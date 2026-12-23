import path from "node:path";

import { Option } from "@commander-js/extra-typings";
import type { EstimateGenerationParams, GenerationOutputType, Reference } from "@youvico/api";

import type { RegisterCommands } from "../lib/context.js";
import { clearable, clearDescriptionOption, collectReference, parseJsonObject, requireChanges, toReference, yesOption } from "../lib/options.js";

const outputTypeOption = () => new Option("--output-type <type>", "type of file to generate")
    .choices(["PDF", "MARKDOWN", "IMAGE", "VIDEO", "3D", "MUSIC", "SOUND_EFFECT", "TTS", "STT"] as const)
    .makeOptionMandatory();

const tagOption = () => new Option("--tag <tag>", "review tag")
    .choices(["NEED_REVIEW", "NEED_EDIT", "ON_HOLD", "APPROVED", "REJECTED", "CLOSED"] as const)
    .makeOptionMandatory();

export const registerFileCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const file = program.command("file").description("Work with files");

    file
        .command("list")
        .description("List a project's files")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).files.list(project)));

    file
        .command("get")
        .description("Get a file")
        .requiredOption("--id <id>", "file ID")
        .action(async ({ id }) => print(await (await client()).files.get(id)));

    file
        .command("upload.file")
        .description("Upload a local file")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--path <path>", "local file path")
        .option("--name <name>", "file name (default: name of the local file)")
        .option("--folder <id>", "target folder ID (default: project root)")
        .option("--allow-restricted", "share with restricted reviewers", false)
        .action(async (options) => {
            const data = await (await client()).files.upload(options.project, {
                name: options.name ?? path.basename(options.path),
                path: options.path,
                folder: toReference(options.folder),
                allowRestricted: options.allowRestricted
            });
            print({ data });
        });

    file
        .command("upload.youtube")
        .description("Add a YouTube video")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--url <url>", "YouTube URL")
        .option("--allow-restricted", "share with restricted reviewers", false)
        .action(async ({ project, ...params }) => print(await (await client()).files.uploadYoutube(project, params)));

    file
        .command("upload.generate")
        .description("Start generating a file with AI. `file get` shows its progress under `generation`")
        .requiredOption("--project <id>", "project ID")
        .addOption(outputTypeOption())
        .requiredOption("--model <id>", "model ID from `youvico ai-model list`")
        .option("--prompt <prompt>", "generation prompt")
        .option("--attachment <id>", "file or generation attachment ID used in --configs (repeatable)", collectReference)
        .option("--configs <json>", "model settings as a JSON object", parseJsonObject)
        .option("--enhanced", "improve the prompt before generating")
        .option("--folder <id>", "target folder ID (default: project root)")
        .option("--allow-restricted", "share with restricted reviewers", false)
        .action(async ({ project, folder, allowRestricted, ...options }) => {
            print(await (await client()).files.generate(project, {
                ...generationParams(options),
                folder: toReference(folder) ?? null,
                allowRestricted
            }));
        });

    file
        .command("upload.generate.estimate")
        .description("Estimate the credits a generation would use")
        .requiredOption("--project <id>", "project ID")
        .addOption(outputTypeOption())
        .requiredOption("--model <id>", "model ID from `youvico ai-model list`")
        .option("--prompt <prompt>", "generation prompt")
        .option("--attachment <id>", "file or generation attachment ID used in --configs (repeatable)", collectReference)
        .option("--configs <json>", "model settings as a JSON object", parseJsonObject)
        .option("--enhanced", "improve the prompt before generating")
        .action(async ({ project, ...options }) => {
            print(await (await client()).files.estimateGeneration(project, generationParams(options)));
        });

    file
        .command("download.url")
        .description("Issue a download URL that works for one hour")
        .requiredOption("--id <id>", "file ID")
        .action(async ({ id }) => print(await (await client()).files.getDownloadUrl(id)));

    file
        .command("update")
        .description("Update a file")
        .requiredOption("--id <id>", "file ID")
        .option("--name <name>", "file name")
        .option("--description <description>", "file description")
        .addOption(clearDescriptionOption())
        .option("--allow-restricted", "share with restricted reviewers")
        .option("--no-allow-restricted", "stop sharing with restricted reviewers")
        .action(async ({ id, name, description, clearDescription, allowRestricted }) => {
            const changes = requireChanges({
                name,
                description: clearable(description, clearDescription),
                allowRestricted
            });
            print(await (await client()).files.update(id, changes));
        });

    file
        .command("update.order")
        .description("Move files into a folder and set their display order")
        .requiredOption("--project <id>", "project ID")
        .option("--folder <id>", "folder to put the files in (default: project root)")
        .requiredOption("--file <id>", "every file of the folder in display order, including the ones already there (repeatable)", collectReference)
        .action(async ({ project, folder, file: files }) => {
            print(await (await client()).files.updateOrder(project, { folder: toReference(folder) ?? null, files }));
        });

    file
        .command("update.tag")
        .description("Change a file's review tag")
        .requiredOption("--id <id>", "file ID")
        .addOption(tagOption())
        .action(async ({ id, tag }) => print(await (await client()).files.updateTag(id, { tag })));

    file
        .command("delete")
        .description("Delete a file")
        .requiredOption("--id <id>", "file ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete file", id, yes);
            print(await (await client()).files.delete(id));
        });
};

function generationParams({ outputType, model, prompt = null, attachment = [], configs, enhanced }: {
    outputType: GenerationOutputType;
    model: string;
    prompt?: string | null;
    attachment?: Reference[];
    configs?: Record<string, unknown>;
    enhanced?: boolean;
}): EstimateGenerationParams {
    return { output: { type: outputType, model }, prompt, attachments: attachment, configs, enhanced };
}
