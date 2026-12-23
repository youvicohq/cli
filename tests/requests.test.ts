import { afterEach, expect, test, vi } from "vitest";

import { run, stubApi } from "./support.js";

afterEach(() => vi.unstubAllGlobals());

test.each<[command: string, method: string, url: string, body?: unknown]>([
    ["workspace search --type PROJECT --keyword launch --next N", "QUERY", "/workspace/search", { type: "PROJECT", keyword: "launch", next: "N" }],
    ["workspace search --type FILE --keyword launch --project P1 --user U1 --user U2", "QUERY", "/workspace/search", {
        type: "FILE", keyword: "launch", project: { id: "P1" }, users: [{ id: "U1" }, { id: "U2" }]
    }],
    ["workspace members", "GET", "/workspace/members"],
    ["workspace member-credits", "GET", "/workspace/members/credits"],
    ["workspace plan-credits --next N", "QUERY", "/workspace/plan-credits", { next: "N" }],
    ["workspace purchased-credits --prev P", "QUERY", "/workspace/purchased-credits", { prev: "P" }],
    ["workspace usage", "GET", "/workspace/usage"],

    ["project list", "GET", "/workspace/projects"],
    ["project get --id P1", "GET", "/projects/P1"],
    ["project create --name Launch --access-range ONLY_PROJECT_MEMBER", "POST", "/projects", {
        name: "Launch", accessRange: "ONLY_PROJECT_MEMBER", members: []
    }],
    ["project create --name Launch --description D --access-range ALLOW_WORKSPACE_MEMBER --member U1:PROJECT_MANAGER --member U2:PROJECT_REVIEWER", "POST", "/projects", {
        name: "Launch",
        description: "D",
        accessRange: "ALLOW_WORKSPACE_MEMBER",
        members: [{ user: { id: "U1" }, role: "PROJECT_MANAGER" }, { user: { id: "U2" }, role: "PROJECT_REVIEWER" }]
    }],
    ["project update --id P1 --name New", "PATCH", "/projects/P1", { name: "New" }],
    ["project update --id P1 --clear-description", "PATCH", "/projects/P1", { description: null }],
    ["project archive --id P1", "POST", "/projects/P1/archive"],
    ["project unarchive --id P1", "POST", "/projects/P1/unarchive"],
    ["project list.archived", "QUERY", "/workspace/projects.archived", {}],
    ["project delete.schedule --id P1 --yes", "POST", "/projects/P1/delete"],
    ["project delete.cancel --id P1", "POST", "/projects/P1/delete.cancel"],
    ["project list.deleted", "GET", "/workspace/projects.deleted"],

    ["project-member list --project P1", "GET", "/projects/P1/members"],
    ["project-member list.guests --project P1", "GET", "/projects/P1/guests"],
    ["project-member add --project P1 --member U1:PROJECT_MEMBER", "POST", "/projects/P1/members", {
        members: [{ user: { id: "U1" }, role: "PROJECT_MEMBER" }]
    }],
    ["project-member add --project P1 --member U1:PROJECT_MEMBER --workspace W1", "POST", "/projects/P1/members", {
        members: [{ user: { id: "U1" }, role: "PROJECT_MEMBER", workspace: { id: "W1" } }]
    }],
    ["project-member update --id M1 --role PROJECT_REVIEWER", "PATCH", "/project-members/M1", { role: "PROJECT_REVIEWER" }],
    ["project-member remove --id M1 --yes", "DELETE", "/project-members/M1"],

    ["access-link list --project P1", "GET", "/projects/P1/access-links"],
    ["access-link get --id L1", "GET", "/project-access-links/L1"],
    ["access-link create --project P1 --role PROJECT_REVIEWER --description D", "POST", "/projects/P1/access-links", {
        role: "PROJECT_REVIEWER", description: "D"
    }],
    ["access-link update --id L1 --clear-description", "PATCH", "/project-access-links/L1", { description: null }],
    ["access-link delete --id L1 --yes", "DELETE", "/project-access-links/L1"],

    ["schedule list --project P1", "GET", "/projects/P1/schedules"],
    ["schedule get --id S1", "GET", "/project-schedules/S1"],
    ["schedule create --project P1 --name Review --start-date 2026-05-31", "POST", "/projects/P1/schedules", {
        name: "Review", startDate: "2026-05-31", startTime: null, endDate: null, endTime: null, color: "NONE"
    }],
    ["schedule create --project P1 --name Review --start-date 2026-05-31 --start-time 09:00 --end-date 2026-06-01 --end-time 18:00 --color BLUE", "POST", "/projects/P1/schedules", {
        name: "Review", startDate: "2026-05-31", startTime: "09:00", endDate: "2026-06-01", endTime: "18:00", color: "BLUE"
    }],
    ["schedule update --id S1 --clear-start-time --clear-end-time --end-date 2026-06-02", "PATCH", "/project-schedules/S1", {
        startTime: null, endTime: null, endDate: "2026-06-02"
    }],
    ["schedule delete --id S1 --yes", "DELETE", "/project-schedules/S1"],

    ["folder list --project P1", "GET", "/projects/P1/folders"],
    ["folder get --id D1", "GET", "/folders/D1"],
    ["folder create --project P1 --name Final", "POST", "/projects/P1/folders", { name: "Final", allowRestricted: false }],
    ["folder create --project P1 --name Final --parent D1 --allow-restricted", "POST", "/projects/P1/folders", {
        name: "Final", parent: { id: "D1" }, allowRestricted: true
    }],
    ["folder update --id D1 --no-allow-restricted", "PATCH", "/folders/D1", { allowRestricted: false }],
    ["folder update.order --project P1 --folder D2 --folder D1", "PATCH", "/projects/P1/folders.order", {
        parent: null, folders: [{ id: "D2" }, { id: "D1" }]
    }],
    ["folder update.order --project P1 --parent D3 --folder D1", "PATCH", "/projects/P1/folders.order", {
        parent: { id: "D3" }, folders: [{ id: "D1" }]
    }],
    ["folder delete --id D1 --yes", "DELETE", "/folders/D1"],

    ["file list --project P1", "GET", "/projects/P1/files"],
    ["file get --id F1", "GET", "/files/F1"],
    ["file upload.youtube --project P1 --url https://youtu.be/x", "POST", "/projects/P1/files/upload.youtube", {
        url: "https://youtu.be/x", allowRestricted: false
    }],
    ["file upload.generate --project P1 --output-type TTS --model m", "POST", "/projects/P1/files/upload.generate", {
        output: { type: "TTS", model: "m" }, prompt: null, attachments: [], folder: null, allowRestricted: false
    }],
    ["file upload.generate --project P1 --output-type 3D --model m --prompt 'A shoe' --attachment G1 --configs '{\"start\":\"G1\"}' --enhanced --folder D1 --allow-restricted", "POST", "/projects/P1/files/upload.generate", {
        output: { type: "3D", model: "m" },
        prompt: "A shoe",
        attachments: [{ id: "G1" }],
        configs: { start: "G1" },
        enhanced: true,
        folder: { id: "D1" },
        allowRestricted: true
    }],
    ["file upload.generate.estimate --project P1 --output-type IMAGE --model m --prompt 'A shoe'", "POST", "/projects/P1/files/upload.generate/estimate", {
        output: { type: "IMAGE", model: "m" }, prompt: "A shoe", attachments: []
    }],
    ["file download.url --id F1", "POST", "/files/F1/download.url"],
    ["file update --id F1 --name New --allow-restricted", "PATCH", "/files/F1", { name: "New", allowRestricted: true }],
    ["file update --id F1 --no-allow-restricted", "PATCH", "/files/F1", { allowRestricted: false }],
    ["file update.order --project P1 --file F2 --file F1", "PATCH", "/projects/P1/files.order", {
        folder: null, files: [{ id: "F2" }, { id: "F1" }]
    }],
    ["file update.order --project P1 --folder D1 --file F1", "PATCH", "/projects/P1/files.order", {
        folder: { id: "D1" }, files: [{ id: "F1" }]
    }],
    ["file update.tag --id F1 --tag APPROVED", "PATCH", "/files/F1/tag", { tag: "APPROVED" }],
    ["file delete --id F1 --yes", "DELETE", "/files/F1"],

    ["draft list --project P1", "GET", "/projects/P1/drafts"],
    ["draft get --id R1", "GET", "/drafts/R1"],
    ["draft create --project P1 --name Teaser --type VIDEO", "POST", "/projects/P1/drafts", { name: "Teaser", type: "VIDEO" }],
    ["draft duplicate --id R1 --name Copy", "POST", "/drafts/R1/duplicate", { name: "Copy" }],
    ["draft list.nodes --id R1", "QUERY", "/drafts/R1/nodes", {}],
    ["draft list.nodes --id R1 --ancestor N1 --type VIDEO --type TEXT --limit 1000 --next N", "QUERY", "/drafts/R1/nodes", {
        ancestor: { id: "N1" }, types: ["VIDEO", "TEXT"], limit: 1000, next: "N"
    }],
    ["draft list.node-rules --id R1 --type TRACK VIDEO", "QUERY", "/drafts/R1/node-rules", { types: ["TRACK", "VIDEO"] }],

    ["ai-model list", "GET", "/ai/models"],

    ["comment list --file F1", "QUERY", "/files/F1/comments", { sort: { type: "createdAt", direction: "asc" } }],
    ["comment list --project P1 --sort anchor --direction desc --keyword logo --user U1 --user U2 --no-has-anchor --prev P", "QUERY", "/projects/P1/comments", {
        sort: { type: "anchor", direction: "desc" },
        keyword: "logo",
        users: [{ id: "U1" }, { id: "U2" }],
        hasAnchor: false,
        prev: "P"
    }],
    ["comment list --draft R1", "QUERY", "/drafts/R1/comments", { sort: { type: "createdAt", direction: "asc" } }],
    ["comment get --id C1", "GET", "/comments/C1"],
    ["comment replies --comment C1 --next N", "QUERY", "/comments/C1/replies", { next: "N" }],
    ["comment create --file F1 --anchor 0 --duration 3", "POST", "/files/F1/comments", { anchor: 0, duration: 3 }],
    ["comment create --project P1 --content 'Looks good' --parent C1 --attachment A1 --attachment A2", "POST", "/projects/P1/comments", {
        content: "Looks good", parent: { id: "C1" }, attachments: [{ id: "A1" }, { id: "A2" }]
    }],
    ["comment create --draft R1 --content Nice --node N1 --anchor 500", "POST", "/drafts/R1/comments", {
        content: "Nice", node: { id: "N1" }, anchor: 500
    }],
    ["comment update --id C1 --content Done", "PATCH", "/comments/C1", { content: "Done" }],
    ["comment delete --id C1 --yes", "DELETE", "/comments/C1"],

    ["comment-attachment download.url --id A1", "POST", "/comment-attachments/A1/download.url"],
    ["comment-attachment delete --id A1 --yes", "DELETE", "/comment-attachments/A1"],

    ["comment-reaction list --comment C1", "GET", "/comments/C1/reactions"],
    ["comment-reaction create --comment C1 --emoji thumbs_up", "POST", "/comments/C1/reactions", { emoji: { slug: "thumbs_up" } }],
    ["comment-reaction delete --comment C1 --emoji thumbs_up --yes", "DELETE", "/comments/C1/reactions/thumbs_up"],

    ["skill list", "GET", "/skills"],
    ["skill get --id K1", "GET", "/skills/K1"],
    ["skill update --id K1 --default-version V1", "PATCH", "/skills/K1", { default: { id: "V1" } }],
    ["skill delete --id K1 --yes", "DELETE", "/skills/K1"],

    ["skill-version download.url --id V1", "POST", "/skill-versions/V1/download.url"],
    ["skill-version delete --id V1 --yes", "DELETE", "/skill-versions/V1"]
])("%s", async (command, method, url, body) => {
    const requests = stubApi();
    const result = await run(command);

    expect(result).toEqual({ exitCode: 0, stdout: JSON.stringify({ ok: true }, null, 2), stderr: "" });
    expect(requests).toEqual([{ method, url, authorization: "Bearer test-key", body }]);
});
