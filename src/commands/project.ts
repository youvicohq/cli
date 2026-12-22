import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { clearable, clearDescriptionOption, collectMember, nextOption, prevOption, requireChanges, yesOption } from "../lib/options.js";

const accessRangeOption = () => new Option("--access-range <range>", "who in the workspace can access the project")
    .choices(["ONLY_PROJECT_MEMBER", "ALLOW_WORKSPACE_MEMBER"] as const);

export const registerProjectCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const project = program.command("project").description("Work with projects");

    project
        .command("search")
        .description("Search projects by keyword")
        .requiredOption("--keyword <keyword>", "search keyword")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async params => print(await (await client()).projects.search(params)));

    project
        .command("get")
        .description("Get a project")
        .requiredOption("--id <id>", "project ID")
        .action(async ({ id }) => print(await (await client()).projects.get(id)));

    project
        .command("create")
        .description("Create a project")
        .requiredOption("--name <name>", "project name")
        .option("--description <description>", "project description")
        .addOption(accessRangeOption().makeOptionMandatory())
        .option("--member <userId:role>", "member to add (repeatable)", collectMember)
        .action(async ({ member = [], ...params }) => {
            print(await (await client()).projects.create({ ...params, members: member }));
        });

    project
        .command("update")
        .description("Update a project")
        .requiredOption("--id <id>", "project ID")
        .option("--name <name>", "project name")
        .option("--description <description>", "project description")
        .addOption(clearDescriptionOption())
        .addOption(accessRangeOption())
        .action(async ({ id, name, description, clearDescription, accessRange }) => {
            const changes = requireChanges({
                name,
                description: clearable(description, clearDescription),
                accessRange
            });
            print(await (await client()).projects.update(id, changes));
        });

    project
        .command("archive")
        .description("Archive a project")
        .requiredOption("--id <id>", "project ID")
        .action(async ({ id }) => print(await (await client()).projects.archive(id)));

    project
        .command("unarchive")
        .description("Unarchive a project")
        .requiredOption("--id <id>", "project ID")
        .action(async ({ id }) => print(await (await client()).projects.unarchive(id)));

    project
        .command("list.archived")
        .description("List archived projects")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async page => print(await (await client()).projects.listArchived(page)));

    project
        .command("delete.schedule")
        .description("Schedule a project for deletion")
        .requiredOption("--id <id>", "project ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Schedule deletion of project", id, yes);
            print(await (await client()).projects.scheduleDeletion(id));
        });

    project
        .command("delete.cancel")
        .description("Cancel a scheduled project deletion")
        .requiredOption("--id <id>", "project ID")
        .action(async ({ id }) => print(await (await client()).projects.cancelDeletion(id)));

    project
        .command("list.deleted")
        .description("List projects scheduled for deletion")
        .action(async () => print(await (await client()).projects.listDeleted()));
};
