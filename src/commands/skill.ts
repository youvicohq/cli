import type { RegisterCommands } from "../lib/context.js";
import { yesOption } from "../lib/options.js";

export const registerSkillCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const skill = program.command("skill").description("Work with skills");

    skill
        .command("list")
        .description("List skills")
        .action(async () => print(await (await client()).skills.list()));

    skill
        .command("get")
        .description("Get a skill and its versions")
        .requiredOption("--id <id>", "skill ID")
        .action(async ({ id }) => print(await (await client()).skills.get(id)));

    skill
        .command("create")
        .description("Create a skill from a zip package")
        .requiredOption("--path <path>", "zip of a folder that contains SKILL.md")
        .action(async ({ path }) => print(await (await client()).skills.create({ path })));

    skill
        .command("update")
        .description("Change a skill's default version")
        .requiredOption("--id <id>", "skill ID")
        .requiredOption("--default-version <id>", "skill version ID")
        .action(async ({ id, defaultVersion }) => {
            print(await (await client()).skills.update(id, { default: { id: defaultVersion } }));
        });

    skill
        .command("delete")
        .description("Delete a skill and all its versions")
        .requiredOption("--id <id>", "skill ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete skill", id, yes);
            print(await (await client()).skills.delete(id));
        });
};
