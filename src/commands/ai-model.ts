import type { RegisterCommands } from "../lib/context.js";

export const registerAiModelCommands: RegisterCommands = (program, { client, print }) => {
    const aiModel = program.command("ai-model").description("View AI generation models");

    aiModel
        .command("list")
        .description("List models with their settings schema")
        .action(async () => print(await (await client()).aiModels.list()));
};
