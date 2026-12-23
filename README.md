# YouViCo CLI

Official command-line interface for YouViCo.

The CLI is built with TypeScript and uses the official [`@youvico/api`](https://www.npmjs.com/package/@youvico/api) SDK.

## Getting Started

### Install

```sh
npm install -g @youvico/cli
```

### Configure

Log in with your browser, then choose a workspace and what the CLI may access:

```sh
youvico auth login
```

To save an API key instead, run `youvico auth api`. On a remote machine without a local browser, use an API key.

The credential is stored in `~/.config/youvico/config.json` with `0600` permissions. Set `YOUVICO_CONFIG_DIR` to use another directory. `youvico auth clear` removes it, and you can revoke a login under [Connected apps](https://platform.youvico.com/connected-apps).

The CLI uses the first credential it finds:

1. The `YOUVICO_API_KEY` environment variable
2. [Workload identity](https://platform.youvico.com/docs/guides/workload-identity-federation), when `YOUVICO_WIF_RULE_ID` is set together with `YOUVICO_IDENTITY_TOKEN_FILE` or `YOUVICO_IDENTITY_TOKEN`
3. The saved login or API key

With workload identity, every command exchanges the identity token once. If the issuer rejects reused tokens (`jti`), each command needs a new token.

### Basic Usage

```sh
youvico workspace search --type FILE --keyword launch
youvico file upload.file --project <project-id> --path ./file.mp4
youvico comment list --file <file-id>
youvico comment-attachment upload --file <file-id> --path ./review.pdf
youvico comment create --file <file-id> --attachment <attachment-id> --content "Review attached"
youvico file upload.generate --project <project-id> --output-type IMAGE --model <model-id> --prompt "A sneaker on a marble table"
```

## Commands

| Command | Works with |
| --- | --- |
| `auth`, `config` | Credentials and CLI settings |
| `workspace` | Search, members, credits, and usage |
| `project`, `project-member`, `access-link`, `schedule` | Projects and who can access them |
| `folder`, `file` | Folders, files, uploads, and AI generation |
| `draft` | Video and image drafts being edited |
| `ai-model`, `generation-attachment` | Models and reference files for AI generation |
| `comment`, `comment-attachment`, `comment-reaction` | Comments |
| `skill`, `skill-version` | Skills |

Add `--help` to any command to see its subcommands and options.

### Edit Drafts

A draft is made of nodes. Read the rules for the node types you need, then send the changes as a JSON file, or pass `--path -` to read them from stdin:

```sh
youvico draft list.nodes --id <draft-id>
youvico draft list.node-rules --id <draft-id> --type TRACK TEXT
youvico draft update.nodes --id <draft-id> --path ./changes.json
```

```json
{
  "created": [{ "type": "TRACK", "parent": null, "data": {} }],
  "updated": [{ "id": "<node-id>", "data": {} }],
  "deleted": [{ "id": "<node-id>" }]
}
```

`draft list.nodes` returns 50 nodes per page, or up to 1,000 with `--limit`. A page can hold fewer when its nodes are large, so continue with `--next` until `page.next` is `null`.

A node that cannot be placed is skipped and comes back with `"isApplied": false`, while the command still succeeds. An edit cannot be undone, so run `draft duplicate` before a large one.

### Output

Except for `auth` and the `config` confirmations, commands print JSON to stdout: the API response, or `{ "ok": true }` when the API returns nothing. Errors and prompts go to stderr.

| Exit code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | The command failed |
| `130` | You declined or left a prompt |

Commands that delete something ask first. Pass `--yes` to skip the prompt, which is required without a terminal.

## Upgrading from 4.x

- `project search` is gone. Use `workspace search --type PROJECT --keyword <keyword>`, or `project list` for the projects you joined.
- `file ai-job` is gone. `file get` and `file list` show the job's status and error under `generation`.
- `draft` commands need the `drafts:read` and `drafts:write` scopes. Log in again or use an API key that has them.

## Upgrading from 3.x

- Lists page with `--next` and `--prev` instead of `--page`.
- `file update` no longer moves files, so `--folder` and `--clear-folder` are gone. `file update.tag` no longer accepts `IN_PROGRESS`.
- New files and folders are not shared with restricted reviewers unless you pass `--allow-restricted`.
- `comment-reaction` takes `--emoji thumbs_up` instead of `--type 👍`.
- `skill create` and `skill-version publish` take a zip package with `--path`. `skill update` only changes `--default-version`.
- `skill-version download.url` replaces `skill-version get`.
- `--approve` is gone. Use `--yes`, which `skill delete` and `skill-version delete` now need in scripts too.
- Delete commands print `{ "ok": true }`, and upload commands print `{ "data": { "id": "..." } }` like other create commands.

## Docs

See the [YouViCo developer docs](https://platform.youvico.com/docs/guides/getting-started).

## Requirements

The CLI supports Node.js 20 and higher.

## Development

```sh
pnpm install
pnpm test
pnpm run typecheck
pnpm run lint
pnpm run build
pnpm run pack:dry-run
```

## Getting Help

Use the [GitHub issue tracker](https://github.com/youvicohq/cli/issues) for bug reports and feature requests.

## License

MIT
