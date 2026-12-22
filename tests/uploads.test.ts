import { writeFileSync } from "node:fs";
import path from "node:path";

import { afterEach, expect, test, vi } from "vitest";

import { run, stubApi, tempDir } from "./support.js";

const localPath = path.join(tempDir(), "clip.mp4");
writeFileSync(localPath, "hello");

afterEach(() => vi.unstubAllGlobals());

test.each([
    ["file upload.file --project P1", "/projects/P1/files", "/files", { name: "clip.mp4", allowRestricted: false }],
    ["file upload.file --project P1 --name Cut --folder D1 --allow-restricted", "/projects/P1/files", "/files", {
        name: "Cut", folder: { id: "D1" }, allowRestricted: true
    }],
    ["comment-attachment upload --file F1", "/files/F1/comment-attachments", "/comment-attachments", { name: "clip.mp4" }],
    ["comment-attachment upload --project P1 --name Note", "/projects/P1/comment-attachments", "/comment-attachments", { name: "Note" }],
    ["generation-attachment upload --project P1", "/projects/P1/generation-attachments", "/generation-attachments", { name: "clip.mp4" }]
])("%s", async (command, startUrl, resourceUrl, params) => {
    const requests = stubApi(({ url }) => {
        if (url.endsWith("/upload.multipart")) {
            return Response.json({ data: { id: "NEW", parts: [{ partNumber: 1, url: "https://files.test/1" }] } });
        }
        if (url === "https://files.test/1") {
            return new Response(null, { headers: { etag: "tag" } });
        }
        return undefined;
    });
    const result = await run(`${command} --path ${localPath}`);

    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual({ data: { id: "NEW" } });
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
        ["POST", `${startUrl}/upload.multipart`],
        ["PUT", "https://files.test/1"],
        ["POST", `${resourceUrl}/NEW/upload.complete`]
    ]);
    expect(requests[0]?.body).toEqual({ ...params, size: 5 });
});

test.each([
    ["skill create", "/skills"],
    ["skill-version publish --skill K1", "/skills/K1/versions"]
])("%s", async (command, url) => {
    const requests = stubApi();
    const result = await run(`${command} --path ${localPath}`);

    expect(result.exitCode).toBe(0);
    expect(requests).toMatchObject([{ method: "POST", url }]);
    await expect(((requests[0]?.body as FormData).get("file") as File).text()).resolves.toBe("hello");
});

test("reports a missing local file without calling the API", async () => {
    const requests = stubApi();
    const result = await run("file upload.file --project P1 --path /missing.mp4");

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("ENOENT");
    expect(requests).toEqual([]);
});
