import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { collectReference, nextOption, prevOption, toReference } from "../lib/options.js";

export const registerWorkspaceCommands: RegisterCommands = (program, { client, print }) => {
    const workspace = program.command("workspace").description("Search the workspace and view its members, credits, and usage");

    workspace
        .command("search")
        .description("Search projects, files, comments, or comment attachments by keyword")
        .addOption(new Option("--type <type>", "what to search")
            .choices(["PROJECT", "FILE", "COMMENT", "ATTACHMENT"] as const)
            .makeOptionMandatory())
        .requiredOption("--keyword <keyword>", "search keyword")
        .option("--project <id>", "search only this project")
        .option("--user <id>", "only results this user uploaded or wrote (repeatable)", collectReference)
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async ({ project, user: users, ...params }) => {
            if (params.type === "PROJECT" && (project !== undefined || users)) {
                throw new Error("--project and --user do not work with --type PROJECT.");
            }
            print(await (await client()).workspace.search({ ...params, project: toReference(project), users }));
        });

    workspace
        .command("members")
        .description("List workspace members")
        .action(async () => print(await (await client()).workspace.listMembers()));

    workspace
        .command("member-credits")
        .description("List each member's credit limit and use")
        .action(async () => print(await (await client()).workspace.listMemberCredits()));

    workspace
        .command("plan-credits")
        .description("List plan credits")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async page => print(await (await client()).workspace.listPlanCredits(page)));

    workspace
        .command("purchased-credits")
        .description("List purchased credits")
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async page => print(await (await client()).workspace.listPurchasedCredits(page)));

    workspace
        .command("usage")
        .description("Show the workspace's usage and limits")
        .action(async () => print(await (await client()).workspace.getUsage()));
};
