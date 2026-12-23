import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterEach, expect, test, vi } from "vitest";

import { CancelledError } from "../src/lib/errors.js";
import { run, stubApi, tempDir } from "./support.js";

afterEach(() => vi.unstubAllGlobals());

function changesFile(content: string) {
    const file = path.join(tempDir(), "changes.json");
    writeFileSync(file, content);
    return file;
}

test("sends the node changes in the file and prints which were applied", async () => {
    const changes = { created: [{ type: "TRACK", parent: null, data: {} }], updated: [{ id: "N1", data: { name: null } }] };
    const response = { data: { created: [{ id: "N2", isApplied: true }], updated: [{ id: "N1", isApplied: false }], deleted: [] } };
    const requests = stubApi(() => Response.json(response));
    const confirm = vi.fn();
    const result = await run(`draft update.nodes --id R1 --path ${changesFile(JSON.stringify(changes))}`, { confirm });

    expect(result).toMatchObject({ exitCode: 0, stderr: "" });
    expect(JSON.parse(result.stdout)).toEqual(response);
    expect(requests).toMatchObject([{ method: "PATCH", url: "/drafts/R1/nodes", body: changes }]);
    expect(confirm).not.toHaveBeenCalled();
});

test("asks before deleting nodes", async () => {
    const requests = stubApi();
    const confirm = vi.fn().mockRejectedValue(new CancelledError());
    const command = `draft update.nodes --id R1 --path ${changesFile("{\"deleted\":[{\"id\":\"N1\"}]}")}`;

    await expect(run(command, { confirm })).resolves.toMatchObject({ exitCode: 130 });
    expect(requests).toEqual([]);

    await expect(run(`${command} --yes`, { confirm })).resolves.toMatchObject({ exitCode: 0 });
    expect(requests).toHaveLength(1);
});

test.each([
    ["{", "not valid JSON"],
    ["null", "Nothing to change"],
    ["[]", "Nothing to change"],
    ["{\"created\":[]}", "Nothing to change"]
])("rejects node changes: %s", async (content, message) => {
    const requests = stubApi();
    const result = await run(`draft update.nodes --id R1 --path ${changesFile(content)}`);

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(message);
    expect(requests).toEqual([]);
});
