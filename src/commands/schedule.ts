import { Option } from "@commander-js/extra-typings";

import type { RegisterCommands } from "../lib/context.js";
import { clearable, clearDescriptionOption, requireChanges, yesOption } from "../lib/options.js";

const colorOption = () => new Option("--color <color>", "schedule color")
    .choices(["NONE", "RED", "ORANGE", "YELLOW", "GREEN", "BLUE", "PURPLE", "PINK", "GRAY"] as const);

export const registerScheduleCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const schedule = program.command("schedule").description("Work with project schedules");

    schedule
        .command("list")
        .description("List a project's schedules")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).schedules.list(project)));

    schedule
        .command("get")
        .description("Get a schedule")
        .requiredOption("--id <id>", "schedule ID")
        .action(async ({ id }) => print(await (await client()).schedules.get(id)));

    schedule
        .command("create")
        .description("Create a schedule")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--name <name>", "schedule name")
        .option("--description <description>", "schedule description")
        .requiredOption("--start-date <YYYY-MM-DD>", "start date")
        .option("--start-time <HH:mm>", "start time (default: all day)")
        .option("--end-date <YYYY-MM-DD>", "end date, when later than the start date")
        .option("--end-time <HH:mm>", "end time")
        .addOption(colorOption().default("NONE" as const))
        .action(async ({ project, startTime = null, endDate = null, endTime = null, ...params }) => {
            print(await (await client()).schedules.create(project, { ...params, startTime, endDate, endTime }));
        });

    schedule
        .command("update")
        .description("Update a schedule")
        .requiredOption("--id <id>", "schedule ID")
        .option("--name <name>", "schedule name")
        .option("--description <description>", "schedule description")
        .addOption(clearDescriptionOption())
        .option("--start-date <YYYY-MM-DD>", "start date")
        .option("--start-time <HH:mm>", "start time")
        .addOption(new Option("--clear-start-time", "make it an all-day schedule").conflicts("startTime"))
        .option("--end-date <YYYY-MM-DD>", "end date, when later than the start date")
        .addOption(new Option("--clear-end-date", "end on the start date").conflicts("endDate"))
        .option("--end-time <HH:mm>", "end time")
        .addOption(new Option("--clear-end-time", "remove the end time").conflicts("endTime"))
        .addOption(colorOption())
        .action(async ({ id, ...options }) => {
            const changes = requireChanges({
                name: options.name,
                description: clearable(options.description, options.clearDescription),
                startDate: options.startDate,
                startTime: clearable(options.startTime, options.clearStartTime),
                endDate: clearable(options.endDate, options.clearEndDate),
                endTime: clearable(options.endTime, options.clearEndTime),
                color: options.color
            });
            print(await (await client()).schedules.update(id, changes));
        });

    schedule
        .command("delete")
        .description("Delete a schedule")
        .requiredOption("--id <id>", "schedule ID")
        .addOption(yesOption())
        .action(async ({ id, yes }) => {
            await confirm("Delete schedule", id, yes);
            print(await (await client()).schedules.delete(id));
        });
};
