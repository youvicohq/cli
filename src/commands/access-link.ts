import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { clearable, clearDescriptionOption, guestRoles, requireChanges, yesOption } from "../lib/options.js";

const roleOption = () => new Option("--role <role>", "project role the link grants").choices(guestRoles);

export const registerAccessLinkCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const accessLink = program.command("access-link").description("Work with project access links");

    accessLink
        .command("list")
        .description("List a project's access links")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).accessLinks.list(project)));

    accessLink
        .command("get")
        .description("Get an access link")
        .requiredOption("--id <id>", "access link ID")
        .action(async ({ id }) => print(await (await client()).accessLinks.get(id)));

    accessLink
        .command("create")
        .description("Create an access link")
        .requiredOption("--project <id>", "project ID")
        .addOption(roleOption().makeOptionMandatory())
        .option("--description <description>", "access link description")
        .action(async ({ project, ...params }) => print(await (await client()).accessLinks.create(project, params)));

    accessLink
        .command("update")
        .description("Update an access link")
        .requiredOption("--id <id>", "access link ID")
        .addOption(roleOption())
        .option("--description <description>", "access link description")
        .addOption(clearDescriptionOption())
        .action(async ({ id, role, description, clearDescription }) => {
            const changes = requireChanges({ role, description: clearable(description, clearDescription) });
            print(await (await client()).accessLinks.update(id, changes));
        });

    accessLink
        .command("delete")
        .description("Delete an access link")
        .requiredOption("--id <id>", "access link ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete access link", id, yes);
            print(await (await client()).accessLinks.delete(id));
        });
};
