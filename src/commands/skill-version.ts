import type { RegisterCommands } from "../lib/context.js";
import { yesOption } from "../lib/options.js";

export const registerSkillVersionCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const version = program.command("skill-version").description("Work with skill versions");

    version
        .command("publish")
        .description("Upload a new version, which becomes the skill's default")
        .requiredOption("--skill <id>", "skill ID")
        .requiredOption("--path <path>", "zip of a folder that contains SKILL.md")
        .action(async ({ skill, path }) => print(await (await client()).skills.publishVersion(skill, { path })));

    version
        .command("download.url")
        .description("Issue a download URL for a version's package")
        .requiredOption("--id <id>", "skill version ID")
        .action(async ({ id }) => print(await (await client()).skillVersions.getDownloadUrl(id)));

    version
        .command("delete")
        .description("Delete a version")
        .requiredOption("--id <id>", "skill version ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete skill version", id, yes);
            print(await (await client()).skillVersions.delete(id));
        });
};
