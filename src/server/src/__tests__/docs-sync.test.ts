import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { PLUGIN_REFERENCE_FOR_GROUP, TOOL_NAME_PATTERN, coreToolNames, readmeToolsBlock, replaceReadmeToolsBlock } from "../modules/core-mcp/core-mcp-docs.js";
import { listCoreToolGroups } from "../modules/core-mcp/core-mcp.tools.js";

const ROOT = join(import.meta.dir, "..", "..", "..", "..");
const SKILL_DIR = join(ROOT, "plugins", "agenthands", "skills", "agenthands");
const read = (path: string) => Bun.file(path).text();

function filesUnder(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && ext.test(e.name) && !e.parentPath.includes("node_modules"))
    .map((e) => join(e.parentPath, e.name));
}

describe("docs stay in sync with the Core MCP catalog", () => {
  test("README tool table matches the catalog (fix: bun run sync:docs)", async () => {
    const readme = await read(join(ROOT, "README.md"));
    expect(readme).toContain(readmeToolsBlock());
    expect(replaceReadmeToolsBlock(readme)).toBe(readme);
  });

  test("every tool is explained in its plugin reference", async () => {
    const missing: string[] = [];
    for (const group of listCoreToolGroups()) {
      const file = PLUGIN_REFERENCE_FOR_GROUP[group.group];
      expect(file, `No plugin reference mapped for group "${group.group}" in core-mcp-docs.ts`).toBeDefined();
      const text = await read(join(SKILL_DIR, file));
      for (const tool of group.tools) if (!new RegExp(`\\b${tool.name}\\b`).test(text)) missing.push(`${tool.name} → ${file}`);
    }
    expect(missing).toEqual([]);
  });

  test("docs, guide and UI only name tools that exist", async () => {
    const known = new Set(coreToolNames());
    const files = [join(ROOT, "README.md"), join(ROOT, "CLAUDE.md"), ...filesUnder(SKILL_DIR, /\.md$/), join(ROOT, "src", "server", "src", "modules", "core-mcp", "core-mcp-guide.ts"), ...filesUnder(join(ROOT, "src", "web", "modules"), /\.tsx?$/)];
    const unknown: string[] = [];
    for (const file of files) {
      const text = (await read(file)).replace(/agenthands\.[\w.]+\([^)]*\)/g, "");
      for (const name of new Set(text.match(TOOL_NAME_PATTERN) ?? [])) if (!known.has(name)) unknown.push(`${name} in ${file.slice(ROOT.length + 1)}`);
    }
    expect(unknown).toEqual([]);
  });
});
