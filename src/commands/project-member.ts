import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { assignableRoles, collectMember, toReference, yesOption } from "../lib/options.js";

export const registerProjectMemberCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const member = program.command("project-member").description("Work with project members and guests");

    member
        .command("list")
        .description("List project members")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).projectMembers.list(project)));

    member
        .command("list.guests")
        .description("List guests who joined through an access link")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).projectMembers.listGuests(project)));

    member
        .command("add")
        .description("Add people to a project")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--member <userId:role>", "member to add (repeatable)", collectMember)
        .option("--workspace <id>", "workspace the members join through (default: your credential's workspace)")
        .action(async (options) => {
            const workspace = toReference(options.workspace);
            const members = options.member.map(entry => ({ ...entry, workspace }));

            print(await (await client()).projectMembers.add(options.project, { members }));
        });

    member
        .command("update")
        .description("Change a project member's role")
        .requiredOption("--id <id>", "project member ID")
        .addOption(new Option("--role <role>", "project role").choices(assignableRoles).makeOptionMandatory())
        .action(async ({ id, role }) => print(await (await client()).projectMembers.update(id, { role })));

    member
        .command("remove")
        .description("Remove a project member")
        .requiredOption("--id <id>", "project member ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Remove project member", id, yes);
            print(await (await client()).projectMembers.remove(id));
        });
};
