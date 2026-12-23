import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";

import { Option } from "@commander-js/extra-typings";
import type { DraftNodeType, UpdateDraftNodesParams } from "@youvico/api";

import type { RegisterCommands } from "../lib/context.js";
import { nextOption, parsePositiveInteger, prevOption, toReference, yesOption } from "../lib/options.js";

const nodeTypes = [
    "SEQUENCE", "TRACK", "VIDEO", "IMAGE", "AUDIO", "TEXT", "SUBTITLE", "SHAPE",
    "LINE", "COMPOSITION", "MASK", "PAGE", "GROUP", "GUIDE", "MARKER", "AI_EDIT"
] as const satisfies readonly DraftNodeType[];

export const registerDraftCommands: RegisterCommands = (program, { client, print, confirm }) => {
    const draft = program.command("draft").description("Work with video and image drafts");

    draft
        .command("list")
        .description("List a project's drafts")
        .requiredOption("--project <id>", "project ID")
        .action(async ({ project }) => print(await (await client()).drafts.list(project)));

    draft
        .command("get")
        .description("Get a draft and its editor URL")
        .requiredOption("--id <id>", "draft ID")
        .action(async ({ id }) => print(await (await client()).drafts.get(id)));

    draft
        .command("create")
        .description("Create an empty draft")
        .requiredOption("--project <id>", "project ID")
        .requiredOption("--name <name>", "draft name")
        .addOption(new Option("--type <type>", "type of draft").choices(["VIDEO", "IMAGE"] as const).makeOptionMandatory())
        .action(async ({ project, ...params }) => print(await (await client()).drafts.create(project, params)));

    draft
        .command("duplicate")
        .description("Copy a draft into the same project")
        .requiredOption("--id <id>", "draft ID")
        .requiredOption("--name <name>", "name of the copy")
        .action(async ({ id, name }) => print(await (await client()).drafts.duplicate(id, { name })));

    draft
        .command("list.nodes")
        .description("List a draft's nodes, parents before children")
        .requiredOption("--id <id>", "draft ID")
        .option("--ancestor <id>", "only nodes under this node, at any depth")
        .addOption(new Option("--type <type...>", "only nodes of these types").choices(nodeTypes))
        .option("--limit <number>", "maximum nodes per page, up to 1000 (default: 50)", parsePositiveInteger)
        .addOption(nextOption())
        .addOption(prevOption())
        .action(async ({ id, ancestor, type: types, ...page }) => {
            print(await (await client()).drafts.listNodes(id, { ...page, ancestor: toReference(ancestor), types }));
        });

    draft
        .command("list.node-rules")
        .description("List the allowed parents and data schema of node types")
        .requiredOption("--id <id>", "draft ID")
        .addOption(new Option("--type <type...>", "node types to describe").choices(nodeTypes).makeOptionMandatory())
        .action(async ({ id, type: types }) => print(await (await client()).drafts.listNodeRules(id, { types })));

    draft
        .command("update.nodes")
        .description("Add, change, move, and delete nodes. This cannot be undone")
        .requiredOption("--id <id>", "draft ID")
        .requiredOption("--path <path>", "JSON file with `created`, `updated`, or `deleted` nodes (- for stdin)")
        .addOption(yesOption())
        .action(async ({ id, path, yes }) => {
            const changes = await readNodeChanges(path);

            if (changes.deleted?.length) {
                await confirm("Delete nodes from draft", id, yes);
            }
            print(await (await client()).drafts.updateNodes(id, changes));
        });
};

async function readNodeChanges(path: string) {
    const json = path === "-" ? await text(process.stdin) : await readFile(path, "utf8");
    let changes: UpdateDraftNodesParams | null;

    try {
        changes = JSON.parse(json) as UpdateDraftNodesParams | null;
    }
    catch {
        throw new Error("The node changes are not valid JSON.");
    }

    // The API validates each node.
    if (![changes?.created, changes?.updated, changes?.deleted].some(nodes => Array.isArray(nodes) && nodes.length > 0)) {
        throw new Error("Nothing to change. Pass a JSON object with a `created`, `updated`, or `deleted` array.");
    }

    return changes!;
}
