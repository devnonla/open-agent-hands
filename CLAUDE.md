# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Agent Hands (`agenthands`) is a self-hosted, single-binary server, meant to run on a VPS, for **tools, MCP, KV, secrets, datatables, file storage and cron jobs**. AI coding agents (Claude Code, Codex) connect to it over MCP. Stack: Bun + Hono API, React 19/Vite UI, SQLite via Drizzle. Bun workspaces are `src/server`, `src/web` and `src/cli`. Requires Bun ≥ 1.4.3.

It has no in-app LLM agents. The agent, chat, provider, skill and team features, the outbound remote MCP client, multi-user management and roles, workspaces, Postgres and the macOS desktop app (Tauri) were removed on purpose: it runs as a server reached over the network, not as a local app. The root `Dockerfile` and `docker-compose.yml` only package the single binary for a VPS; keep them that thin. The `Dockerfile` default target builds from source, and its `release` target wraps a prebuilt linux binary for the GHCR image that `docker-compose.yml` pulls. It is single-user: one account created at `/setup`, and every authenticated request has full access. Don't reintroduce them.

## Product principle: agent-first, human-observes

Agent Hands is built **for AI agents to use, not for people to operate**. Agents (Claude Code, Codex) create and change things through the Core MCP (`/mcp/core`). The web UI is mainly for people to **watch, inspect and correct**. Apply this to every feature:

- **Every capability is an MCP tool first.** A new feature is not done until the Core MCP can do it (`modules/core-mcp/core-mcp.tools.ts`). The UI is optional.
- **The UI does not create agent-authored resources.** There are no "New tool / New site / New job / New MCP server" buttons. Empty states point to the matching Core MCP tool (`AskClaudeHint`). The UI keeps view, inspect, edit, toggle and delete.
- **Config agents write is read-only in the UI.** This covers job schedules and datatable structure. Show it in plain words, with switches to pause or resume (for example a job's `enabled`), never an editor for it. Which tools a hosted MCP server exposes is the exception: each tool has an on/off switch in the server detail.
- **Humans still enter things an agent should not see or invent.** Secrets, KV values, datatable rows, folders and settings stay editable in the UI. Never require secret values to pass through chat.
- **Optimize the agent's experience.** Tool names are predictable (`verb_noun`, grouped by prefix). Arguments accept names as well as ids. Results are compact JSON. Errors are explicit, set `isError`, and say how to fix the call. `get_guide` documents how to write tools, jobs and sites. Long or side-effecting actions say so in their description.
- **Fail loudly and safely.** Destructive tools need `confirm=true`. Agents must never silently fall back to something they did not ask for (e.g. `requestedLanguageMatched`).

## Commands

```bash
bun install
bun run dev                    # server :18429 (data ~/.open-agent-hands-dev, bun --watch) + Vite HMR http://localhost:18430 (proxies /api, /ws, /mcp). Port 8429 (the binary default) and ~/.open-agent-hands stay free for the installed binary.
bun run build                  # vite build web, then compile single binary → dist/agenthands
bun run build:binary:all       # cross-compile dist/agenthands-{darwin,linux}-{arm64,x64}
bun run start                  # run server from source
bun run test                   # bun test src/server/src/__tests__/ src/cli/test/
bun test src/server/src/__tests__/tools.test.ts -t "name"   # single file / test
bun run lint                   # biome lint (web only)
bun run typecheck              # web (cd src/web && bun check)
bun run typecheck:server       # server (cd src/server && bun check)
bun run typecheck:cli          # oahctl CLI (cd src/cli && bun check)
bun run build:cli              # dist/oahctl.js, the oahctl client (Node 18+ or Bun)
bun run sync:docs              # regenerate the README Core MCP tool table from the catalog
```

CI (`.github/workflows/ci.yml`) runs lint, both typechecks and tests. Use Conventional Commits (`feat(scope): …`) and branches named `feat/`, `fix/`, `docs/`, `refactor/` or `chore/`.

**Releasing:** always follow the `release` skill (`.claude/skills/release/SKILL.md`), every gate, in order. Pushing a `v*` tag runs `release.yml`:
- an ubuntu job builds the 4 binaries, the `oahctl` client (`dist/oahctl.js`) and `install.sh`, and creates the release with notes taken from the matching `CHANGELOG.md` section;
- a `docker` job wraps the linux binaries in the `Dockerfile` `release` target and pushes `ghcr.io/devnonla/open-agent-hands` (`X.Y.Z`, `X.Y`, `latest`; amd64 + arm64).

Dry-run with `gh workflow run Release --ref main` before tagging. Never retag a published release; fix forward with a patch.

**This machine has a real install** on 8429 with real data in `~/.open-agent-hands` (an old Mac app build, plus `~/.local/bin/agenthands`). Never smoke-test against those; use a spare port and `--data-dir` in the scratchpad. `bun run build` briefly rewrites `embedded-assets.ts`, which can kill a running `bun run dev`, so restart dev afterwards. Dev builds show a purple DEV badge and a `[DEV]` title (`IS_DEV_BUILD` in `components/AppLogo.tsx`).

## Architecture

### Server (`src/server/src`)
- `index.ts` is the CLI entry (`--port/--host/--data-dir`). It runs `initDb` (applies migrations), then `startJobsScheduler`, then `createAppServer` (`common/ws/create-app-server.ts`: Bun HTTP + `/ws` WebSocket for UI live updates via `wsHub`). `app.ts` mounts the routers and serves the SPA.
- Feature code lives in `modules/<feature>/*.route.ts` + `*.service.ts`. The features are tools, tool-folders, my-mcp-servers (hosted MCP), sites, kvstore, secrets, datatables, storage, jobs, settings, auth, api-keys and v1.
- **Core MCP** (`modules/core-mcp/`): a built-in admin MCP server at `POST /mcp/core`, authenticated with an `ah_core_…` Bearer key per connection (`core_mcp_connections`, stored as a SHA-256 hash, no shared key). The UI's `POST /api/core-mcp/setup-code` makes a one-time `ah_setup_…` code (in memory, 10 minutes); `POST /mcp/core/exchange` swaps it for a new connection key, which `oahctl login` saves without printing. `/api/core-mcp/connections` lists and disconnects them. `core-mcp.tools.ts` is the tool catalog. Each tool calls the existing services directly. `core-mcp-guide.ts` holds the authoring guide that `get_guide` returns. When you add a feature, add matching core tools.
- **CLI `oahctl`** (`src/cli/`, its own workspace): a small client, separate from the server binary, that only speaks HTTP to `POST /mcp/core`. It must stay Node 18+ compatible (no Bun APIs; its tsconfig has only node types) and is built by `scripts/build-cli.ts` into one file, `dist/oahctl.js`, shipped as a release asset and installed by `install.sh` (`AGENTHANDS_CLI_ONLY=1` for the client alone). It saves several servers (`login`/`logout`/`servers`/`use`, `~/.config/agenthands/credentials.json`, mode 600) and picks one by `-s/--server`, `AGENTHANDS_SERVER`, `AGENTHANDS_URL`+`AGENTHANDS_KEY`, the nearest `.agenthands.json` (`pin`), then the default. Every other command is a Core MCP tool: the CLI reads `tools/list` and turns `inputSchema` into positionals and flags (`args.ts`), so a new core tool is a CLI command with no CLI change. Help groups tools by `_meta["agenthands/group"]`, which the server sets from `core-mcp-groups.ts`. `upload`/`download` wrap the storage link tools. Tests are in `src/cli/test/` and run against the real app.
- **MCP plumbing**: `common/mcp/json-rpc.ts` is the shared stateless JSON-RPC/Streamable-HTTP handler used by both Core MCP and hosted MCP servers.
- **Hosted MCP**: `modules/my-mcp-servers/mcp-http.route.ts` is a stateless JSON-RPC Streamable HTTP endpoint at `POST /mcp/:id`, authenticated with a per-server `ra_mcp_…` Bearer key. It exposes the tools assigned to that server and runs them through `executeTool`.
- **Tool execution**: `modules/tools/common/tool-runner.ts` writes the tool code into a per-tool sandbox dir under `DATA_DIR`. It `bun add`s any detected imports, then spawns `process.execPath` wrapped by `common/sandbox` (bubblewrap on Linux, Seatbelt on macOS, otherwise unsandboxed). Tool metadata and the JSON schema come from `// @name`, `// @description` and `// @param` annotations (`common/code-annotations.ts`).
- **Runtime SDK** (`common/runtime-sdk/`): one SDK for tools, jobs and site backends. `core.ts` holds kv, secrets, datatable and storage; `tool.ts` re-exports it and `job.ts` adds `run`, `output`, `log` and `step`. `packages.ts` writes them as `@agenthands/runtime` (plus the legacy `@nonla-agents/runtime` and `nonlaagents`) into each tool sandbox, job run dir and site `.data-runtime` dir, and the site worker loads it from there. These files are imported only `with { type: "text" }`: importing one as code too makes the compiled binary bundle it as a module (`[object Object]` in the sandbox). They talk to the localhost RPC proxy (`runtime-proxy.ts`).
- **Sites** (`modules/sites/`): React sites made of `app.tsx`, `backend.ts`, `styles.css` and `package.json`, with no review step: `updateSiteFile` writes both the `draft/` tree and the live tree, so every write is live at once. `sites-bundle.ts` bundles `app.tsx` with `Bun.build`; `sites-deps.ts` installs npm imports. `backend.ts` exports `handle({ request, params, query, agenthands, nonlaagents })` and runs in a subprocess (`sites-backend-runner.ts` → `sites-backend-worker.ts`). A compiled binary runs that worker by re-invoking itself with `__sites-backend-worker` (see `index.ts`). Published sites are served at `/public/sites/:slug`, optionally behind a password, with data and actions under `/api/public/sites/:slug`. Files live in `{DATA_DIR}/sites/<id>/`, with the draft tree in `draft/`.
- **Storage** (`modules/storage/`): files grouped in spaces, Drive-style (do not call them buckets or objects). Metadata is in `storage_spaces` / `storage_files`; bytes live on disk at `{DATA_DIR}/storage/<space-id>/<file-id>` (keyed by id, never by the user's key). There is no size limit: every write streams to a temp file in the space folder while hashing (`writeStreamToFile`), then `commitFile` renames it into place, so never buffer whole bodies; `Bun.serve` sets `maxRequestBodySize` to `MAX_SAFE_INTEGER`. In a public space each file is served at `/public/storage/<public_token>/<file name>`: the token is random per file so links cannot be guessed or listed, every miss is the same 404, and responses carry `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` and `Content-Security-Policy: sandbox`. Scripts outside reach files through `/api/v1/storage` with an API key scoped to spaces. Code uses `agenthands.storage.space(name)`: `put`/`get`/`stream` send raw bytes to `/storage/<space>/<key>` on the runtime proxy, `list`/`delete` go over JSON RPC.
- **Update check** (`modules/settings/update-check.ts`): `GET /api/settings/update` reads the latest GitHub release (`AGENTHANDS_UPDATE_REPO`, default this repo, `off` disables) at most every 6h and returns the install kind (`docker` via `AGENTHANDS_INSTALL=docker` set in the image, `binary`, `source`) with its update command. It skips the network for `source`. The web shows it in the sidebar and Settings → General.
- **Jobs**: cron scripts run by `jobs-runner.ts` with `process.execPath run main.ts`. `jobs-scheduler.ts` claims due jobs through lease columns.

### One shared space
- There are no workspaces (removed in migration `0007_drop_workspaces.sql`, which merged them and renamed clashing names). Every tool, folder, MCP server, KV key, secret, datatable project, storage space, job, site and API key is visible to everything else, so any MCP server can expose any tool. Tool names, secret keys and datatable project names are globally unique. KV keys are unique per KV project (`kv_projects`, migrations `0008`–`0009`). Every key has a project; the `default` project always exists, cannot be changed or deleted, and is what code without a project uses. Code reaches another project with `agenthands.kv.project(name)`.
- WebSocket events go to every connected client.

### Single binary
- `scripts/build-binary.ts` generates `src/server/src/embedded-assets.ts`, which imports every `src/web/dist` file with `{ type: "file" }`. It then runs `bun build --compile` and restores the empty stub. Keep the stub committed as an empty map; `app.ts` falls back to `src/web/dist` on disk when the map is empty.
- Child processes run the binary itself as Bun by setting `BUN_BE_BUN=1` (`common/sandbox/env.ts`, `jobs-runner.ts`). Always spawn `process.execPath`, never a bare `bun`.
- `scripts/install.sh` installs the binary to `~/.local/bin` and, on Linux with systemd, writes, enables and (re)starts an `agenthands` unit (system unit as root, user unit otherwise; `AGENTHANDS_SERVICE=0` skips it). It exits non-zero if the service does not stay up.
- Migrations are embedded via `import … with { type: "text" }` in `common/db/migrations/index.ts`. A new migration needs a new `00NN_name.sql` **and** an entry in that index.

### Claude Code plugin (`plugins/agenthands/`)
- A plugin with five skills in `skills/<name>/SKILL.md`, listed by `.claude-plugin/marketplace.json`, so agents get the exact formats without a tool call and each can be tuned on its own: `setup` (install the server, connect clients; keep it in step with the Connect page and `install.sh`), `tools`, `jobs`, `sites`, and `agenthands`, the entry point with how to call the server, the rules, and `references/<group>.md` for datatables, mcp-servers, kv, secrets, storage, api-keys and runtime. Claude loads a skill only when its description matches, then reads only the reference it needs.
- Keep each skill and reference in step with `core-mcp-guide.ts` and the Core MCP tools (see **Keep everything in sync**). Bump `plugin.json` `version` only in a release where the plugin changed (the `release` skill checks this).

### Database
SQLite only (`bun:sqlite`, `{DATA_DIR}/data.db`, WAL). The schema is in `common/db/schema.ts`, using the helpers in `common/db/columns.ts`: timestamps as unix-second integers, JSON as TEXT, booleans as integers. Tests run the real migrations on an in-memory DB (`__tests__/test-helpers.ts`). Datatable filtering uses SQLite `json_extract` / `json_each` (`datatable-where.util.ts`).

### Web (`src/web`)
Feature modules live in `modules/<feature>/` and mirror the server. Shared API client, types and hooks are in `common/`; the Redux Toolkit store is in `store/` (`BaseReducer` CRUD slices). The UI uses `devnonla-ui` + Tailwind. Biome uses 2-space indent and a 320-column line width, and runs only on `src/web`.

## Keep everything in sync

One change updates every place that describes or uses it, in the same change. Never leave one copy behind.

- **Logic lives once, in the service.** Validation, all-or-nothing batches and safety checks (e.g. a datatable column change that existing rows would not fit) go in `modules/<feature>/*.service.ts`. The HTTP route (UI), the Core MCP tool and the runtime proxy all call that one function; they only parse arguments and shape the result. Never re-implement a rule in a tool or route.
- **One runtime SDK.** Change kv/secrets/datatable/storage calls only in `common/runtime-sdk/core.ts`; tools, jobs and sites all get it. A new SDK argument also needs `runtime-proxy.ts`, `core-mcp-guide.ts` and `skills/agenthands/references/runtime.md`.
- **API key scopes are declared once.** `SCOPES` in `api-keys.service.ts` lists datatables, KV and storage; create, update, auth and the name-based Core MCP tools all loop over it. A new scope is one entry there plus its migration, a `/v1` route, a picker in `ApiKeyFormDialog` (options from `loadApiKeyScopeOptions`), a section in `apiKeyPrompt.ts` and `skills/agenthands/references/api-keys.md`.
- **Shared shapes are constants.** Repeated input schemas and texts in `core-mcp.tools.ts` (e.g. `TABLE_REF`, `NEW_COLUMNS`, `COLUMN_CHANGES`, `COLUMN_TYPES_TEXT`) are defined once and spread in.
- **The tool catalog is the source of truth for docs.** When you add, rename or change a Core MCP tool, in the same change update:
  - the plugin skill or reference for its group (under `plugins/agenthands/skills/`, mapped in `core-mcp-docs.ts`);
  - `core-mcp-guide.ts` if it affects how code is written;
  - the README tool table: run `bun run sync:docs` (generated between `<!-- core-tools:* -->` markers, never edit by hand);
  - UI hints that name the tool (`AskClaudeHint`, empty states);
  - `CHANGELOG.md` under Unreleased.
  The CLI needs no change: it reads `tools/list`.
- `__tests__/docs-sync.test.ts` enforces this: the README table must match, every tool must be named in its plugin reference, and README, CLAUDE.md, the plugin, the guide and the web UI may only name tools that exist. Fix the docs, don't loosen the test.

## Conventions
- Don't write code comments; the code is the source of truth.
- Web UI: `devnonla-ui` + Tailwind utilities only, with no custom `.css` files beyond `index.css`.
- Web data fetching:
  - List pages make one list request. Counts come from `*Count` fields aggregated server-side, never from per-item child GETs.
  - List DTOs stay lean, and detail views fetch their own `GET /:id`.
  - After a create, update or delete, patch the Redux list from the response or WS event instead of refetching.
  - Handle loading, empty and error states.
- Web structure: a thin page container in `modules/<feature>/`, with `common/` (slice, api, types), feature-only `components/`, and an `[id]/` detail subtree. `src/web/src/components/` holds only components shared across features.

## Data dir
`DATA_DIR` defaults to `~/.open-agent-hands`. Layout:
- `data.db`: SQLite. Tool and job code lives here.
- `tools/<tool-id>/`: tool sandbox (generated, can be deleted)
- `sites/<site-id>/`: site source with a `draft/` subfolder; this is the only code stored on disk
- `storage/<space-id>/<file-id>`: storage file bytes (metadata in `data.db`)
- `job_runs/<run-id>/`: temporary, removed after each run

Build paths with `common/utils/data-paths.ts`, never by hand. `common/utils/legacy-layout.ts` runs at startup: it moves site folders out of the old `workspaces/<id>/` layout and deletes `tool_envs/` and leftover tool sandboxes. `bunfig.toml` preloads `__tests__/preload.ts`, which points `DATA_DIR` at a temp folder so tests never write to the real data dir.
