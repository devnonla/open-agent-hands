---
name: agenthands
description: Work with an Agent Hands server through its Core MCP (tools mcp__agenthands__*) or the oahctl CLI. Covers writing tools (// @name, // @description, // @param header), cron jobs, sites, datatables, hosted MCP servers, KV, secrets, file storage and the @agenthands/runtime SDK. Also covers installing the server (Docker on a VPS, or the binary) and connecting Claude Code, Codex, Cursor or other MCP clients to it. Use when asked to install, set up, update or connect Agent Hands, before calling create_tool, edit_tool_code, create_job, create_site, edit_site_file, datatable_*, storage_*, create_mcp_server, kv_set or secret_set, or when writing code that imports @agenthands/runtime.
---

# Agent Hands

Agent Hands is a local server that agents control through the Core MCP. There is one shared space: every tool, job, site, KV key, secret, datatable and storage space is visible to all of them.

## Two ways in

- **CLI** (preferred when `oahctl servers` runs in your shell): every Core MCP tool is a command with the same name and arguments, e.g. `oahctl list_tools`, `oahctl kv_set A=1`, `oahctl run_tool weather --input '{"city":"Hanoi"}'`. Required arguments can be positional; others are `--name value` (underscores become dashes, `--confirm` for true). Pass code or file contents with `--code-file ./x.ts` / `--content-file ./app.tsx` instead of pasting them. `oahctl help <tool>` shows the arguments. Results are JSON on stdout; errors go to stderr with exit code 1.
- **MCP**: the `mcp__agenthands__*` tools, when the CLI is not installed.

Not installed or not connected yet, or a call says the key was rejected or disconnected: follow [references/setup.md](references/setup.md). In short, the user copies a one-time `ah_setup_…` code from **Connect** in the web UI and you swap it for your own key. Never print or read that key: don't `cat ~/.config/agenthands/credentials.json`, don't run `claude mcp get agenthands`, and don't ask the user for it.

Several servers: run `oahctl servers` first. It shows the saved servers and which one applies in this folder (from `-s <name>`, `AGENTHANDS_SERVER`, the nearest `.agenthands.json`, or the default). Each call prints `→ <server>` on stderr; check it before changing anything. If the user did not say which server and the folder is not pinned, ask. Files of any size: `oahctl upload <space> <path...>` and `oahctl download <space> <key...> --out <dir>`.

Read the reference for what you are about to do, before the first call. Each one has the exact format. `get_guide(topic)` returns the same writing guide from the server, for tools, jobs, sites and the runtime SDK.

| You want to | Read |
|---|---|
| Install, update or remove the server, or connect an agent or MCP client | [references/setup.md](references/setup.md) |
| Write or change a tool (a TypeScript function agents can call), or give it an icon | [references/tools.md](references/tools.md) |
| Run a script on a schedule | [references/jobs.md](references/jobs.md) |
| Build a web page with a backend | [references/sites.md](references/sites.md) |
| Store structured rows, query them | [references/datatables.md](references/datatables.md) |
| Expose tools to an MCP client | [references/mcp-servers.md](references/mcp-servers.md) |
| Store a plain setting | [references/kv.md](references/kv.md) |
| Store a token or password | [references/secrets.md](references/secrets.md) |
| Store files (reports, images, exports), optionally with a public link | [references/storage.md](references/storage.md) |
| Let a script outside this machine use the HTTP API, or change what an API key can reach | [references/api-keys.md](references/api-keys.md) |
| Use kv, secrets, datatables or storage inside tool, job or site code | [references/runtime.md](references/runtime.md) |

How to work:
- Look first (`list_tools`, `list_jobs`, `datatable_get_schema`, `get_site_files`), then create or change. Reuse what exists.
- Test before you report done: `run_tool`, `run_job wait=true`, `preview_site`. Read the logs and fix failures.
- Errors name the problem and the fix. Read them before retrying, and don't retry the same call.
- After creating something, say in one line what you made and how to use it.

Rules everywhere:
- Destructive tools need `confirm=true`. Ask the user before deleting.
- Errors say how to fix the call. Read them before retrying.
- Never put secret values through chat. Ask the user to add them in the web UI and reference the key.
- The web UI is for people to watch and correct what you build. Create and change things with the tools.
