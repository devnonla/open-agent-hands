import { join } from "node:path";
import { replaceReadmeToolsBlock } from "../src/server/src/modules/core-mcp/core-mcp-docs.ts";

const path = join(import.meta.dir, "..", "README.md");
const before = await Bun.file(path).text();
const after = replaceReadmeToolsBlock(before);
if (after === before) console.log("README.md is in sync");
else {
  await Bun.write(path, after);
  console.log("README.md tool table updated");
}
process.exit(0);
