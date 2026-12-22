import type { RegisterCommands } from "../lib/context.js";
import { nextOption, prevOption } from "../lib/options.js";

export const registerWorkspaceCommands: RegisterCommands = (program, { client, print }) => {
    const workspace = program.command("workspace").description("View workspace members, credits, and usage");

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
