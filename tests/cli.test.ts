import { readdirSync, readFileSync } from "node:fs";

import { Client } from "@youvico/api";
import { afterEach, describe, expect, test, vi } from "vitest";

import packageJson from "../package.json" with { type: "json" };
import { CancelledError } from "../src/lib/errors.js";
import { run, stubApi } from "./support.js";

afterEach(() => vi.unstubAllGlobals());

test("covers every SDK method except the steps the upload commands run", () => {
    const uploadSteps = /^(start|complete|cancel)(\w*)Upload$|^startFor/;
    const source = readdirSync("src/commands").map(file => readFileSync(`src/commands/${file}`, "utf8")).join("\n");
    const methods = Object.entries(new Client({ credentials: async () => "key" }))
        .filter(([name, value]) => typeof value === "object" && !["options", "transport"].includes(name))
        .flatMap(([resource, value]) => Object.keys(value).map(method => ({ resource, method })))
        .filter(({ method }) => !uploadSteps.test(method))
        .map(({ resource, method }) => `${resource}.${method}(`);

    expect(methods.length).toBeGreaterThan(50);
    expect(methods.filter(call => !source.includes(call))).toEqual([]);
});

test.each(["version", "--version", "-v"])("%s prints the package version", async (command) => {
    await expect(run(command)).resolves.toEqual({ exitCode: 0, stdout: packageJson.version, stderr: "" });
});

test("prints help to stdout on request and to stderr for an incomplete command", async () => {
    const requested = await run("file --help");
    const incomplete = await run("file");

    expect(requested).toMatchObject({ exitCode: 0, stderr: "" });
    expect(requested.stdout).toContain("Usage: youvico file");
    expect(incomplete).toMatchObject({ exitCode: 1, stdout: "" });
    expect(incomplete.stderr).toContain("Usage: youvico file");
});

test.each([
    ["project serch", "unknown command 'serch'"],
    ["project get", "required option '--id <id>' not specified"],
    ["workspace search --type FILE --keyword a --next N --prev P", "cannot be used with"],
    ["workspace search --type PROJECT --keyword a --project P1", "do not work with --type PROJECT"],
    ["project create --name A --access-range ONLY_PROJECT_MEMBER --member U1:OWNER", "must be userId:role"],
    ["project create --name A --access-range ONLY_PROJECT_MEMBER --member U1", "must be userId:role"],
    ["project update --id P1", "Nothing to change"],
    ["project update --id P1 --description D --clear-description", "cannot be used with"],
    ["folder update --id D1", "Nothing to change"],
    ["file update --id F1", "Nothing to change"],
    ["file update.tag --id F1 --tag DONE", "Allowed choices are NEED_REVIEW"],
    ["file upload.generate --project P1 --output-type IMAGE --model m --configs []", "must be a JSON object"],
    ["schedule update --id S1 --end-date 2026-06-01 --clear-end-date", "cannot be used with"],
    ["access-link update --id L1", "Nothing to change"],
    ["comment list", "Pass one of --file, --project, --draft."],
    ["comment list --file F1 --project P1", "cannot be used with"],
    ["comment list --draft R1 --file F1", "cannot be used with"],
    ["comment create --file F1 --content A --node N1", "cannot be used with"],
    ["comment create --draft R1 --content A --node N1 --parent C1", "cannot be used with"],
    ["draft list.nodes --id R1 --type CLIP", "Allowed choices are SEQUENCE"],
    ["file update.order --project P1", "required option '--file <id>' not specified"],
    ["comment create --file F1", "Pass --content, --anchor, or --attachment"],
    ["comment create --file F1 --content A --duration 3", "Use --duration only with --anchor"],
    ["comment create --file F1 --anchor 1.5", "must be a non-negative integer"],
    ["comment create --project P1 --anchor 1", "cannot be used with"],
    ["comment-attachment upload --path a.txt", "Pass one of --file, --project."],
    ["config set", "Pass --base-url or --timeout-ms"],
    ["config set --timeout-ms 0", "must be a positive integer"],
    ["config set --base-url example.com", "must be an http or https URL"]
])("rejects: %s", async (command, message) => {
    const requests = stubApi();
    const result = await run(command);

    expect(result).toMatchObject({ exitCode: 1, stdout: "" });
    expect(result.stderr).toContain(message);
    expect(requests).toEqual([]);
});

describe("confirmation", () => {
    test.each([
        "project delete.schedule --id X",
        "project-member remove --id X",
        "access-link delete --id X",
        "schedule delete --id X",
        "folder delete --id X",
        "file delete --id X",
        "comment delete --id X",
        "comment-attachment delete --id X",
        "comment-reaction delete --comment C1 --emoji X",
        "skill delete --id X",
        "skill-version delete --id X"
    ])("%s sends nothing when declined", async (command) => {
        const requests = stubApi();
        const confirm = vi.fn().mockRejectedValue(new CancelledError());
        const result = await run(command, { confirm });

        expect(confirm).toHaveBeenCalledWith(expect.any(String), "X");
        expect(result).toMatchObject({ exitCode: 130, stdout: "" });
        expect(result.stderr).toContain("No changes were made");
        expect(requests).toEqual([]);
    });

    test("continues when accepted", async () => {
        const requests = stubApi();
        const result = await run("file delete --id F1", { confirm: async () => undefined });

        expect(result.exitCode).toBe(0);
        expect(requests).toHaveLength(1);
    });
});
