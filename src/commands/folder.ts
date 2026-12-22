import type { RegisterCommands } from "../lib/context.js";
import { requireChanges, toReference, yesOption } from "../lib/options.js";

export const registerFolderCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const folder = program.command("folder").description("Work with folders");

    folder
        .command("list")
        .description("List a project's folders")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).folders.list(project)));

    folder
        .command("get")
        .description("Get a folder")
        .requiredOption("--id <id>", "folder ID")
        .action(async ({ id }) => print(await (await client()).folders.get(id)));

    folder
        .command("create")
        .description("Create a folder")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--name <name>", "folder name")
        .option("--parent <id>", "parent folder ID (default: project root)")
        .option("--allow-restricted", "share with restricted reviewers", false)
        .action(async ({ project, parent, ...params }) => {
            print(await (await client()).folders.create(project, { ...params, parent: toReference(parent) }));
        });

    folder
        .command("update")
        .description("Update a folder")
        .requiredOption("--id <id>", "folder ID")
        .option("--name <name>", "folder name")
        .option("--allow-restricted", "share with restricted reviewers")
        .option("--no-allow-restricted", "stop sharing with restricted reviewers")
        .action(async ({ id, name, allowRestricted }) => {
            const changes = requireChanges({ name, allowRestricted });
            print(await (await client()).folders.update(id, changes));
        });

    folder
        .command("delete")
        .description("Delete a folder")
        .requiredOption("--id <id>", "folder ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete folder", id, yes);
            print(await (await client()).folders.delete(id));
        });
};
