import { afterEach, expect, test, vi } from "vitest";

import { formatError } from "../src/lib/errors.js";
import { run, stubApi } from "./support.js";

afterEach(() => vi.unstubAllGlobals());

test.each([
    [401, "Authentication failed"],
    [403, "Request forbidden"],
    [404, "API request failed"],
    [429, "Rate limit exceeded"]
])("a %i response is reported as %s", async (status, title) => {
    stubApi(() => Response.json(
        { error: { code: "SOME_CODE", message: "Server message.", details: { property: "keyword" } } },
        { status, headers: { "x-youvico-request-id": "req-1" } }
    ));
    const result = await run("project get --id P1");

    expect(result).toMatchObject({ exitCode: 1, stdout: "" });
    for (const text of [title, "Server message.", "Code: SOME_CODE", "Details: {\"property\":\"keyword\"}", "Request ID: req-1"]) {
        expect(result.stderr).toContain(text);
    }
    expect(result.stderr.includes("youvico auth login")).toBe(status === 401);
});

test.each([
    new DOMException("This operation was aborted", "AbortError"),
    new TypeError("fetch failed", { cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" }) }),
    Object.assign(new Error("read"), { code: "ECONNRESET" })
])("%s is reported as a network error", (error) => {
    expect(formatError(error)).toContain("Network error");
});

test("other errors keep their message", () => {
    expect(formatError(new Error("Pass --yes."))).toBe("❌ Command failed\n\nPass --yes.");
});
