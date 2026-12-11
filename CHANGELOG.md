# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- **The Claude Code plugin has five skills instead of one.** `setup`, `tools`, `jobs` and `sites` are their own skills, so Claude loads only the one for the task; `agenthands` keeps how to call the server, the rules and the data features (datatables, MCP servers, KV, secrets, storage, API keys, runtime SDK). Update with `claude plugin update agenthands@agenthands`.

## [0.7.1] - 2026-12-11

### Security

- **Tighter access checks.** All admin routes now require a signed-in user. Please update.
- **Sign-in limits.** Repeated wrong passwords for sign-in and password-protected sites are slowed down.
- **Security headers and Secure cookies** when served over HTTPS.

### Changed

- **`install.sh` starts the server as a service on Linux.** With systemd it writes an `agenthands` unit, enables it and starts it, so the server keeps running and comes back after a reboot: a system service when run as root, a user service otherwise. Running it again updates and restarts the service. If the service does not stay up, it says so and points at the logs. `AGENTHANDS_SERVICE=0` skips it.

## [0.7.0] - 2026-12-03

**The shared Core MCP key is gone.** Every agent now has its own key from a one-time setup code. Agents set up with the old key stop working after this update: copy a new setup prompt from **Connect** and paste it into each one.

### Changed

- **Setup prompts no longer contain the key.** Each **Copy setup prompt** creates a one-time setup code (`ah_setup_…`) that expires after 10 minutes. `oahctl login <url> ah_setup_…` swaps it for a key and saves the key without printing it; the MCP prompt does the swap inside the `claude mcp add` command. The exchange endpoint is `POST /mcp/core/exchange`. Older `oahctl` versions don't know setup codes, so update the client.
- **Connect → CLI and MCP are steps.** CLI: install, then one connect command. MCP: the endpoint, then a command that prints a key for one client. Each copy has a fresh setup code.
- **Claude Code plugin.** A new setup reference covers installing the server (Docker on a VPS, or the binary) and connecting Claude Code, Codex, Cursor and other MCP clients, so an agent with only the skill can set everything up. It also says what to do when the agent was disconnected, and never to print its saved key. Update it with `claude plugin update agenthands@agenthands`.

### Removed

- **The macOS app.** Agent Hands is a server you run on a VPS, where agents on any machine and other apps can reach it, so the Tauri menu bar app, its updater and `OpenAgentHands-darwin-*.app.tar.gz` are gone. `install.sh` now installs the `agenthands` binary on macOS too. If you used the app, move your data to a server (copy `~/.open-agent-hands`) or keep running the binary, then delete `/Applications/Open Agent Hands.app`.
- **The shared Core MCP key**, its **Rotate** button and `POST /api/core-mcp/rotate`. `GET /api/core-mcp` no longer returns a key.

### Added

- **Edit datatable structure.** `datatable_update_columns` renames columns (row values move with them) and changes type, options or required. Values that fit are stored in the new type (`"5"` becomes `5`); if any row would not fit, nothing changes and the error says how many rows. `datatable_delete_columns`, `datatable_rename_table` and `datatable_delete_table` round it out. Before this, `oahctl` and the Core MCP could add columns but not change or remove them. Column changes from the web UI go through the same checks.
- **API keys can reach storage.** Pick the storage spaces a key may use, or all of them, next to its datatables and KV keys. Scripts read, write, list and delete files over `/api/v1/storage` (`GET /storage/:space/:key`, `PUT` with the raw bytes). Keys made before this reach no storage until you give them spaces. The setup prompt on each key's page covers storage too.
- **Manage API keys from the Core MCP and `oahctl`.** `api_key_create` makes a key for another site or service. It shows the key only after the user agrees it may appear in the chat (`confirm=true`); otherwise it returns the exact `oahctl` command for the user to run in their own terminal. `api_key_list` shows each key's access by name, `api_key_update` changes its name or what it can reach (`"all"` or a list of datatable projects, KV keys and spaces), and `api_key_revoke` and `api_key_delete` stop it. Key names are now unique.
- **Connections.** Every setup code an agent swaps gets its own key, named after the client and machine (`oahctl on macbook`, `Claude Code on macbook`). The CLI and MCP tabs of **Connect** list them with when each was last used, and disconnecting one stops only that agent.

### Fixed

- **`create_tool` no longer leaves a broken tool behind.** Code without `export default` (or a `return`) was rejected after the tool had already been saved. It is now checked first, the same way for the Core MCP and the web UI.
- **`agenthands.datatable.query({ ids })` works.** The guide listed `ids`, but the runtime dropped it.
- **Editing a secret no longer fills the search box.** The browser took the value field for a login form and put a saved username into **Search keys**. Password fields other than the login now ask browsers not to autofill them (`devnonla-ui` 0.20.5).
- **Tool folder names stay unique** when created or renamed from the web UI, as they already were through the Core MCP.
- **One runtime SDK for tools, jobs and sites.** They had three separate copies that had drifted apart. Site backends gain `secrets.get(KEY, default)`, and every `query` result also has `rows` as well as `items`.

## [0.6.0] - 2026-11-24

**Some Core MCP tools were renamed** (see Changed). Agents pick up the new names from `tools/list`, but prompts or scripts that call the old names need updating. Update the Claude Code plugin too: `claude plugin update agenthands@agenthands`.

### Added

- **`oahctl`, a command line client.** A small client (about 20 KB, Node 18+ or Bun), separate from the server and installed by `install.sh` (`AGENTHANDS_CLI_ONLY=1` installs only the client). `oahctl login`, then every Core MCP tool is a command (`oahctl list_tools`, `oahctl kv set A=1`, `oahctl tools create --code-file ./x.ts`). Any agent that can run shell commands can use it without MCP setup, and new server tools show up without restarting anything. Save several servers and pick one per call (`-s vps`), per folder (`oahctl pin vps`) or by default (`oahctl use`). `oahctl upload` and `oahctl download` move files of any size.
- **Connect page.** One place to hook up an agent, with CLI, MCP and API tabs. Each has a setup prompt to paste into your agent, plus the server address and the key.
- **API key pages.** API keys moved from Settings to **Connect → API**. Open a key to see which datatables and KV keys it can reach, with a setup prompt that covers only those. Right after you create a key, its page shows the secret once and a prompt that already includes it.
- **Edit code by text.** `edit_tool_code` and `edit_site_file` replace exact pieces of text instead of rewriting the whole file. All edits apply together or not at all.
- **`get_tool_schema`.** Reads the input schema of one or more tools without their code.
- **Files of any size over links.** `storage_upload_link` and `storage_download_link` return one-time links (valid for 1 hour) that the agent uses with `curl`, so large and binary files never pass through the chat.

### Changed

- **Renamed Core MCP tools:**
  - `datatable_add_column` → `datatable_add_columns` (adds several columns at once)
  - `datatable_update_row` → `datatable_update_rows` (updates up to 200 rows at once)
  - `write_site_file` → `edit_site_file`
  - `storage_put_file` → `storage_upload_link`
- **All or nothing writes.** Inserting or updating many datatable rows, or adding many columns, checks every item first. One bad item changes nothing, and the error names it.
- **Storage knows file types.** The type is detected from the file's bytes, not only its name. Public images (except SVG), PDFs, video and audio now open in the browser.
- **Tool parameters are checked.** A malformed `@param` line or an unknown type is rejected when the tool is saved, and the error shows the right format.

### Removed

- **The macOS app.** Agent Hands is a server you run on a VPS, where agents on any machine and other apps can reach it, so the Tauri menu bar app, its updater and `OpenAgentHands-darwin-*.app.tar.gz` are gone. `install.sh` now installs the `agenthands` binary on macOS too. If you used the app, move your data to a server (copy `~/.open-agent-hands`) or keep running the binary, then delete `/Applications/Open Agent Hands.app`.
- **Core MCP card under MCP Servers.** The Core MCP key and setup now live on the **Connect** page.

## [0.5.1] - 2026-11-23

### Added

- **Public URL.** Set the address people use to reach Agent Hands. Links to public storage files and published sites start with it, so tools, jobs, sites and agents get full links they can hand out. New installs set it at `/setup`. Existing installs ask once after sign-in, filled in with the address you opened the app from. Change it later in **Settings → General**.

### Changed

- `publicUrl` from storage (Core MCP, `agenthands.storage` in tools, jobs and sites) and the `url` from `create_site` and `publish_site` are full links, not paths.

## [0.5.0] - 2026-11-23

**Workspaces are gone.** Everything now lives in one shared space. Your data is merged when you upgrade, and names that clash get the old workspace name added (see Removed). Back up `~/.open-agent-hands` (or the Docker volume) first: you can't go back to 0.4 after the upgrade.

### Added

- **Storage.** Keep files in spaces, Drive-style: reports, images, exports, any size. Agents use nine `storage_*` tools and code uses `agenthands.storage.space(name)` with `put`, `get`, `stream`, `list` and `delete`. In the UI you browse files by folder, preview them, upload and download. A public space gives each file its own link that can't be guessed. You can reset a link to stop the old one working.
- **KV projects.** KV keys are grouped into projects. Code without a project uses `default`, and `agenthands.kv.project(name)` reaches another one. `kv_set` creates a project when it doesn't exist yet. New tools: `kv_list_projects` and `kv_delete_project`.
- **Jobs can take input, return output and retry.**
  - `run_job` takes an `input` (any JSON). The script reads it in `agenthands.run`, along with `lastSuccessAt`, `scheduledFor`, `trigger` and the attempt number.
  - `agenthands.output(value)` stores a result on the run, which `run_job wait=true` and `get_job_runs` return.
  - `agenthands.step(name, fn, { retries })` retries one flaky step. `max_retries` on the job re-runs the whole script.
  - A job never overlaps itself, and extra runs wait as `queued`.
  - A new run view shows each step as a bar with its duration, next to the logs.
  - `clear_job_runs` and a button in the UI clear a job's run history.
- **Tool icons.** Agents can give a tool an inline SVG icon with `create_tool` or `update_tool`. It shows in the tools list and cards.
- **MCP server pages.** Each hosted MCP server has its own page with its tools, connection snippets and an on/off switch for each tool.
- **Docker image.** Each release publishes `ghcr.io/devnonla/open-agent-hands` for `amd64` and `arm64`, and `docker-compose.yml` uses it. To update, run `docker compose pull && docker compose up -d`. If you used the old compose file that builds from source, download the new one once.
- **New version notice.** When a newer release is out, the sidebar shows **Update available**, and **Settings → General** shows the command that updates your install (Docker or `install.sh`). The server checks GitHub at most every 6 hours. Set `AGENTHANDS_UPDATE_REPO=off` to turn it off. The Mac app keeps its own updater.

### Changed

- **Sites have no review step.** Every `write_site_file` goes live on the site right away. Check each change with `preview_site`.
- **A lighter, simpler UI.** Pages have a white header with tabs inside. The page background is brighter, and the user menu is shorter.
- **A flatter data folder.** Sites live in `sites/<id>/` and generated tool folders in `tools/<id>/`. They are moved out of the old `workspaces/<id>/` folders when the server starts.

### Removed

- **The macOS app.** Agent Hands is a server you run on a VPS, where agents on any machine and other apps can reach it, so the Tauri menu bar app, its updater and `OpenAgentHands-darwin-*.app.tar.gz` are gone. `install.sh` now installs the `agenthands` binary on macOS too. If you used the app, move your data to a server (copy `~/.open-agent-hands`) or keep running the binary, then delete `/Applications/Open Agent Hands.app`.
- **Workspaces.** The workspace picker, **Settings → Workspace**, the `workspace` argument and the `list_workspaces`, `create_workspace`, `update_workspace` and `delete_workspace` tools are gone. On upgrade, every workspace is merged into one space. When a name already exists, the one from another workspace gets the workspace name added:
  - tools get `_<workspace>`, e.g. `send_email` from workspace "Client A" becomes `send_email_client_a`;
  - KV and secret keys get `_<WORKSPACE>`, e.g. `API_TOKEN_CLIENT_A`;
  - datatable projects, folders, MCP servers, jobs and API keys get ` (<Workspace>)`.

  Existing MCP server URLs and keys keep working. API keys made inside one workspace now reach everything, so review them under **Settings → API keys**.
- **`approve_site`.** There is no draft to approve any more.

## [0.4.2] - 2026-11-21

### Fixed

- **The Mac app now tells you when an update is out.** The window comes forward with the update prompt, and the menu bar item changes to **Install Update X.Y.Z…** with a tooltip, so a missed prompt is no longer lost. Choosing Later keeps that item until you install.
- **You can see an update happening.** Checking shows "Checking for Updates…" in the menu. Installing shows the download percentage in the menu and in a bar at the bottom of the window, then "Installing…" before the app restarts. If it fails, a message says so and your current version keeps working. Update activity is written to `~/.open-agent-hands/logs/desktop.log`.

## [0.4.1] - 2026-11-20

### Added

- **A Claude Code skill that knows the exact formats.** Install the `agenthands` plugin and Claude reads the right part before it writes a tool, job, site or datatable query, so the header, column types and `where` syntax come out right the first time. Run `claude plugin marketplace add devnonla/open-agent-hands`, then `claude plugin install agenthands@agenthands`.
- **Agents can organize tools into folders.** Two new Core MCP tools: `manage_tool_folder` (list, create, update, delete) and `move_tool`. `create_tool` also accepts a folder name.
- **Switch and manage workspaces without leaving the page.** The workspace menu in the sidebar switches workspaces and creates a new one. **Settings → Workspace** renames or deletes the current workspace. The separate Workspaces page is gone.

## [0.4.0] - 2026-11-20

### Added

- **The Mac app updates itself.** It checks for a new release when it starts and every 6 hours, and **Check for Updates…** in the menu bar checks right away. When a new version is out, it shows what changed and asks before installing, then restarts with the new version. Updates are signed and checked before they are installed. Apps from 0.3.0 and earlier need one last update with the install command.
- **Forks never update from this repo.** The update address and key are added when the release is built, from the fork's own repo and keys. A fork without keys builds an app with no updater. CONTRIBUTING.md explains how to set it up.

## [0.3.0] - 2026-11-20

### Added

- **Run it on a server with Docker.** The repo has a `Dockerfile` and `docker-compose.yml`. `docker compose up -d --build` builds the binary and runs it with data in a volume, bound to `127.0.0.1:8429` for a reverse proxy. The compose file allows bubblewrap so tools and jobs stay sandboxed. See "Run on a server with Docker" in the README.
- **A DEV marker for `bun run dev`.** It appears next to the logo, in the sign-in and setup cards and as `· dev` after the version, and the tab title starts with `[DEV]`. Release builds never show it.

### Removed

- **The macOS app.** Agent Hands is a server you run on a VPS, where agents on any machine and other apps can reach it, so the Tauri menu bar app, its updater and `OpenAgentHands-darwin-*.app.tar.gz` are gone. `install.sh` now installs the `agenthands` binary on macOS too. If you used the app, move your data to a server (copy `~/.open-agent-hands`) or keep running the binary, then delete `/Applications/Open Agent Hands.app`.
- **The tool on/off switch.** Tools no longer have an active state. Every tool assigned to a hosted MCP server is listed and callable. The switch on the tool page, the "Inactive" tag and the `active` argument of `update_tool` are gone, and the `agent_tools.is_active` column is dropped on upgrade. Tools that were switched off become callable again.

## [0.2.1] - 2026-11-20

### Fixed

- **The macOS app is now attached to the release.** The v0.2.0 app job was cancelled because GitHub no longer supports the `macos-14` runner, so v0.2.0 shipped binaries only. On macOS, the one-line install now sets up `Open Agent Hands.app` as intended.
- **The app job no longer rebuilds the web UI on macOS.** That build ran out of memory. The job now reuses the darwin binaries from the release job, so the app bundles exactly the released binaries.

### Changed

- **The release workflow can be dry-run.** `workflow_dispatch` builds everything without publishing and checks the app bundles first.

## [0.2.0] - 2026-11-20

### Added

- **Desktop app for macOS** (`bun run build:desktop`). It is a light Tauri wrapper that bundles the binary, starts the server on 8429 and shows the dashboard in a window. A menu bar icon offers Open, Open in Browser, Start at Login and Quit.
- **The one-line install sets up the Mac app.** On macOS, `install.sh` installs `Open Agent Hands.app`, links `agenthands` to the binary inside it and opens it. It falls back to the plain binary when a release has no app. Release builds `OpenAgentHands-darwin-{arm64,x64}.app.tar.gz` on a macOS runner.

### Changed

- **Dev runs beside the installed binary.** `bun run dev` uses API 18429 and UI 18430 with its own data in `~/.open-agent-hands-dev`. The binary keeps port 8429 and `~/.open-agent-hands`.
- **Jobs are watched, not configured.** The job page has Overview, Activities and Code tabs. Overview shows each cron in plain words, the next three runs, and a pause switch. The schedule editor and the settings form are gone, and agents set the schedule with `update_job`.
- **Pause keeps the schedule.** A paused job keeps its cron. It stays paused when an agent changes the cron, until someone resumes it or an agent passes `enabled=true`. Job results include `status` (`scheduled`, `paused` or `manual`) and `nextRuns`.
- **Datatables and hosted MCP servers.** The "New project", "Add table", "Edit tools" and "Pick tools" controls are removed. Empty states name the Core MCP tool to ask for instead. Rows stay editable.
- **Docs for two readers.** The README is now for people who use the app: install, connect, day to day, update, uninstall and troubleshooting. CONTRIBUTING.md covers developing, building and releasing a fork.
- **Release notes come from CHANGELOG.md.** The release workflow fails if the tag has no changelog section.

## [0.1.0] - 2026-11-20

Open Agent Hands is a local server where AI coding agents (Claude Code, Codex) build and run tools, hosted MCP servers, sites, jobs, KV, secrets and datatables over MCP. People mostly watch and correct through the web UI. It started as a fork of Nonla Agents, with the in-app LLM agents removed.

### Added

- **Core MCP** at `/mcp/core`. It is a built-in admin MCP server with 49 tools, grouped by area, that manage workspaces, tools, hosted MCP servers, KV, secrets, datatables, sites and jobs. It also includes `get_guide`, an authoring guide for agents. The MCP Servers page shows the key, lets you rotate it, and gives a ready-made `claude mcp add` command.
- **Workspaces.** Every resource belongs to one, and a `Default` workspace always exists. The app asks you to pick a workspace when you open it, and you can create, rename and delete workspaces. Data on disk is grouped under `workspaces/<id>/`.
- **Hosted MCP servers.** Each server has its own token, and a **Connect** dialog shows the URL, token and client config.
- **Sites.** These are React sites (`app.tsx` + `backend.ts`) with a draft/approve flow and optional password-protected publishing at `/public/sites/<slug>`.
- **A single `agenthands` binary** for macOS and Linux (arm64/x64) with the web UI and migrations embedded, a one-line `install.sh`, and the CLI flags `--port`, `--host` and `--data-dir`. Data lives in `~/.open-agent-hands`.
- **An optional OS sandbox** (bubblewrap/Seatbelt) for tools and site backends. It is off by default and can be turned on in Settings.
- **Per-account theme** in Profile → Appearance.
- **Runtime SDK `@agenthands/runtime`** for tools, jobs and site backends. The old names `@nonla-agents/runtime` and `nonlaagents` still work as aliases.
- **New name and logo**: Open Agent Hands.

### Changed

- **Agent-first UI.** Tools, sites, jobs and hosted MCP servers are created by agents through Core MCP, so the UI has no "New" buttons for them. Folders, secrets, KV values, settings and workspaces stay editable by hand.

### Removed

- **The macOS app.** Agent Hands is a server you run on a VPS, where agents on any machine and other apps can reach it, so the Tauri menu bar app, its updater and `OpenAgentHands-darwin-*.app.tar.gz` are gone. `install.sh` now installs the `agenthands` binary on macOS too. If you used the app, move your data to a server (copy `~/.open-agent-hands`) or keep running the binary, then delete `/Applications/Open Agent Hands.app`.
- In-app agents, chat, LLM providers, skills, teams, public chat sharing and Open Graph images.
- Coding-agent panels in tools, jobs, datatables and sites.
- The outbound remote MCP client. Hosted MCP servers at `/mcp/:id` remain.
- Multi-user management and roles. The app is single-user.
- PostgreSQL and Docker. The app runs on SQLite only.
