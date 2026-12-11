import { listCoreToolGroups } from "./core-mcp.tools.js";

export const README_TOOLS_START = "<!-- core-tools:start -->";
export const README_TOOLS_END = "<!-- core-tools:end -->";

export const PLUGIN_REFERENCE_FOR_GROUP: Record<string, string> = {
  Guide: "agenthands/SKILL.md",
  Tools: "tools/SKILL.md",
  "MCP servers": "agenthands/references/mcp-servers.md",
  KV: "agenthands/references/kv.md",
  Secrets: "agenthands/references/secrets.md",
  Datatables: "agenthands/references/datatables.md",
  Storage: "agenthands/references/storage.md",
  "API keys": "agenthands/references/api-keys.md",
  Sites: "sites/SKILL.md",
  Jobs: "jobs/SKILL.md",
};

const VERBS = "list|get|set|create|update|delete|run|edit|add|remove|move|manage|publish|preview|clear|rename|query|insert|upload|download|reset";

export const TOOL_NAME_PATTERN = new RegExp(`\\b(?:(?:datatable|kv|secret|storage|api_key)_(?:${VERBS})(?:_[a-z]+)*|(?:${VERBS})_[a-z]+(?:_[a-z]+)*)\\b`, "g");

export function coreToolNames(): string[] {
  return listCoreToolGroups().flatMap((g) => g.tools.map((t) => t.name));
}

export function readmeToolsBlock(): string {
  const groups = listCoreToolGroups();
  const count = groups.reduce((n, g) => n + g.tools.length, 0);
  return [
    README_TOOLS_START,
    `<summary><b>Everything the Core MCP can do</b> (${count} tools)</summary>`,
    "",
    "| Group | Tools |",
    "| --- | --- |",
    ...groups.map((g) => `| ${g.group} | ${g.tools.map((t) => `\`${t.name}\``).join(" ")} |`),
    README_TOOLS_END,
  ].join("\n");
}

export function replaceReadmeToolsBlock(readme: string): string {
  const start = readme.indexOf(README_TOOLS_START);
  const end = readme.indexOf(README_TOOLS_END);
  if (start < 0 || end < start) throw new Error(`README.md needs ${README_TOOLS_START} and ${README_TOOLS_END} around the Core MCP tool table`);
  return readme.slice(0, start) + readmeToolsBlock() + readme.slice(end + README_TOOLS_END.length);
}
