export const CLI_INSTALL_COMMAND = "curl -fsSL https://github.com/devnonla/open-agent-hands/releases/latest/download/install.sh | AGENTHANDS_CLI_ONLY=1 sh";

export function cliLoginCommand(server: string, key: string): string {
  return `oahctl login ${server} ${key}`;
}

const SETUP_CODE_RULES = "The setup code works once and expires 10 minutes after I copied this prompt. If it is refused, ask me for a new prompt. The command turns it into the real key without showing it: never print, echo or read that key, and never ask me for it.";

export function cliAgentPrompt(server: string, setupCode: string): string {
  return `Connect yourself to Agent Hands, my server for tools, hosted MCP servers, KV, secrets, datatables, storage, sites and cron jobs. You use it through the oahctl command line.

Do this:
1. If oahctl --version fails, install it:
   ${CLI_INSTALL_COMMAND}
   It needs Node 18+ (or run it with bun). If ~/.local/bin is not on PATH, call ~/.local/bin/oahctl.
2. Log in to this server with the one-time setup code:
   ${cliLoginCommand(server, setupCode)}
   If oahctl does not accept the code, it is too old: run the install command above again, then retry.
3. Check it with oahctl servers, then oahctl list_tools.
4. If you are Claude Code, install the Agent Hands skills, which have the exact formats for tools, jobs, sites and data:
   claude plugin marketplace add devnonla/open-agent-hands
   claude plugin install agenthands@agenthands
   Then add "Bash(oahctl:*)" to permissions.allow in ~/.claude/settings.json so I am not asked for every call.
5. Tell me in one line what you set up, or what failed and why.

Using it: every Agent Hands tool is a command with the same name. oahctl help lists them and oahctl help <tool> shows the arguments. Results are JSON on stdout. If more than one server is saved, pass -s <name>, or ask me which one.

${SETUP_CODE_RULES}`;
}

export function coreMcpAgentPrompt(server: string, setupCode: string): string {
  const url = `${server}/mcp/core`;
  return `Connect yourself to Agent Hands, my server for tools, hosted MCP servers, KV, secrets, datatables, sites and cron jobs.

MCP server
- Name: agenthands
- Transport: Streamable HTTP
- URL: ${url}
- Header: Authorization: Bearer <key>

Do this:
1. Add the server to your own MCP config, available in all my projects. If you are Claude Code, run this one command, which swaps the setup code for the key and adds the server:
   KEY=$(${mcpKeyCommand(server, setupCode, "Claude Code")}) && claude mcp add --transport http agenthands ${url} --scope user --header "Authorization: Bearer $KEY"
   Another client: get the key the same way (POST code=<setup code>, client=mcp and name=<your client> on <this machine> to ${url}/exchange; the body is the key) and pass it straight to your config command inside the same shell command. If you cannot do that without seeing the key, stop and tell me to add the server myself.
2. If you are Claude Code, also install the Agent Hands skills, which have the exact formats for tools, jobs, sites and data:
   claude plugin marketplace add devnonla/open-agent-hands
   claude plugin install agenthands@agenthands
3. Check the connection by calling the list_tools tool, or with claude mcp list. Never run claude mcp get agenthands or open your MCP config file: they show the key. If your client must restart to load a new MCP server, tell me to restart and check again after.
4. Tell me in one line what you set up, or what failed and why.

${SETUP_CODE_RULES}`;
}

export function mcpKeyCommand(server: string, setupCode: string, clientName: string): string {
  return `curl -fsS -X POST ${server}/mcp/core/exchange -d code=${setupCode} -d client=mcp --data-urlencode "name=${clientName} on $(hostname)"`;
}
