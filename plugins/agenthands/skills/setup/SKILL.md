---
name: setup
description: Install, update or remove an Agent Hands server (Docker on a VPS, or the binary as a systemd service) and connect Claude Code, Codex, Cursor or other MCP clients to it with a one-time setup code. Use when asked to install, set up, update, remove or connect Agent Hands, or when an oahctl or mcp__agenthands__* call says the key was rejected or disconnected.
---

# Install the server and connect clients

Use this when the user asks to install, run, update or remove Agent Hands, or to connect an agent or MCP client to it. Do the shell work yourself; leave the account, the password and the copy from the web UI to the user.

## 1. Pick where it runs

| User has | Install |
|---|---|
| A VPS or a shared server | Docker, behind a reverse proxy with HTTPS (default). |
| A Linux server without Docker | The `agenthands` binary as a systemd service, behind the same proxy. |
| Only a laptop, to try it | The `agenthands` binary (Linux or macOS). |

It is meant to run on a server, so agents on any machine and other apps can reach it. If it is unclear, ask. Default port is `8429`, data is in `~/.open-agent-hands` (the `agenthands-data` volume with Docker). Check first whether it already runs: `curl -fsS http://127.0.0.1:8429/api/health`. If it answers, skip to step 3.

## 2. Install

### Docker on a VPS

```bash
curl -fsSLO https://raw.githubusercontent.com/devnonla/open-agent-hands/main/docker-compose.yml
docker compose up -d
```

- If the image pull is denied, build it from a clone: `git clone https://github.com/devnonla/open-agent-hands && cd open-agent-hands && docker build -t ghcr.io/devnonla/open-agent-hands:latest .`, then `docker compose up -d` next to the compose file.
- The port is bound to `127.0.0.1:8429` only. Put HTTPS in front, for example Caddy: `agenthands.example.com { reverse_proxy 127.0.0.1:8429 }`. Never publish the port without HTTPS.
- Data is in the `agenthands-data` volume. Keep `seccomp:unconfined` from the compose file: the tool sandbox needs it.

### Binary

```bash
curl -fsSL https://github.com/devnonla/open-agent-hands/releases/latest/download/install.sh | sh
```

- Installs `~/.local/bin/agenthands`. On Linux with systemd it also enables and starts an `agenthands` service: a system service as root (`/etc/systemd/system/agenthands.service`), a user service otherwise (`~/.config/systemd/user/agenthands.service`; it tells you to run `sudo loginctl enable-linger <user>` if it could not keep it running after logout). Running the script again updates the binary and restarts the service. `AGENTHANDS_SERVICE=0` skips the service.
- Install `bubblewrap` first (`sudo apt-get install -y bubblewrap`) so tools and jobs run sandboxed.
- Options (`--port`, `--host`, `--data-dir`; default host `127.0.0.1`) go in the unit's `ExecStart`. On macOS or without systemd, run `agenthands` yourself.
- Service down: `systemctl status agenthands` and `journalctl -u agenthands` (add `--user` for a user service).

- Port 8429 busy: `lsof -nP -iTCP:8429 -sTCP:LISTEN`, or run on another port with `agenthands --port 9000`.

## 3. The user creates the account

Tell the user to open the server in a browser (`http://127.0.0.1:8429`, or the HTTPS address) and create the account at `/setup`. There is one account with full access, so on a VPS this must happen right after the first start. Never pick or type the password yourself. On a VPS the app then asks for the public URL; the address it was opened from is usually right.

## 4. Connect an agent

Every agent gets its own key from a one-time setup code (`ah_setup_…`, works once, for 10 minutes). Only the user can make one, in the web UI under **Connect**. The key itself never goes through chat. Never print or read it afterwards.

### Agents that run shell commands (Claude Code, Codex, Gemini CLI, Cursor agent): oahctl

1. Install the client if `oahctl --version` fails (needs Node 18+ or Bun; on the server's own machine `install.sh` already added it):

   ```bash
   curl -fsSL https://github.com/devnonla/open-agent-hands/releases/latest/download/install.sh | AGENTHANDS_CLI_ONLY=1 sh
   ```

2. Ask the user for the connect command from **Connect → CLI** (step 2, "Connect"), or for the whole setup prompt. Run it:

   ```bash
   oahctl login <server url> ah_setup_… [--name <name>]
   ```

   `--name` matters only with several servers (for example `--name vps`). The key is saved in `~/.config/agenthands/credentials.json`.
3. Check: `oahctl servers`, then `oahctl list_tools`.
4. Claude Code: add `"Bash(oahctl:*)"` to `permissions.allow` in `~/.claude/settings.json` so each call does not ask.

### Claude Code over MCP

Ask the user for a setup code (the **Copy setup prompt** on **Connect → MCP** contains one), then run, with the code and server filled in:

```bash
KEY=$(curl -fsS -X POST <server url>/mcp/core/exchange -d code=ah_setup_… -d client=mcp --data-urlencode "name=Claude Code on $(hostname)") && claude mcp add --transport http agenthands <server url>/mcp/core --scope user --header "Authorization: Bearer $KEY"
```

Check with `claude mcp list` (not `claude mcp get`, which prints the key). The user restarts Claude Code to load it.

### Other MCP clients (Cursor, Claude Desktop, …)

Core MCP is Streamable HTTP at `<server url>/mcp/core`, with header `Authorization: Bearer <key>`. A config file would put the key in front of you, so let the user do it: they copy the **Key** command from **Connect → MCP** (step 2), run it in a terminal, and paste the printed key into the client's config. For Cursor, `~/.cursor/mcp.json`:

```json
{ "mcpServers": { "agenthands": { "url": "<server url>/mcp/core", "headers": { "Authorization": "Bearer <key>" } } } }
```

### Hosted MCP servers

A hosted server exposes only the tools assigned to it, at `<server url>/mcp/<id>` with its own `ra_mcp_…` key. That key is for clients that should only use those tools, not for managing Agent Hands. See [mcp-servers.md](../agenthands/references/mcp-servers.md).

## 5. The skills

In Claude Code:

```bash
claude plugin marketplace add devnonla/open-agent-hands
claude plugin install agenthands@agenthands
```

The plugin has five skills: `setup` (this one), `tools`, `jobs`, `sites`, and `agenthands` for how to call the server, the rules and the data features. Update them with `claude plugin update agenthands@agenthands`.

## Troubleshooting

- `Cannot reach … Is the server running?`: start the app or `agenthands`, then `curl -fsS <server url>/api/health`.
- `rejected the key` or `Invalid or disconnected Core MCP key`: the user disconnected this agent under **Connect**, or the server was reset. Ask for a new connect command and log in again.
- `refused the setup code`: it was used or is older than 10 minutes. Ask for a new one.
- `oahctl` does not accept `ah_setup_…`: it is too old. Run the client install command again.
- Several servers saved: pass `-s <name>`, or pin the folder with `oahctl pin <name>`.

## Update and remove

- Binary: run the install command again; it restarts the service. Docker: `docker compose pull && docker compose up -d`, after backing up the volume.
- Remove: Docker, `docker compose down` (add `-v` only to delete the data). Binary: stop it, then `rm ~/.local/bin/agenthands ~/.local/bin/oahctl`. Deleting `~/.open-agent-hands` deletes all data; ask first, it cannot be undone.
