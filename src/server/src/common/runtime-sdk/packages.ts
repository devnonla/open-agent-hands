import coreSource from "./core.js" with { type: "text" };
import jobSource from "./job.js" with { type: "text" };
import toolSource from "./tool.js" with { type: "text" };

export const RUNTIME_PACKAGE_NAMES = ["@agenthands/runtime", "@nonla-agents/runtime", "nonlaagents"] as const;

export type RuntimeKind = "tool" | "job";

function text(source: unknown, file: string): string {
  if (typeof source !== "string") throw new Error(`runtime SDK ${file} was bundled as a module, not text. Import it only with { type: "text" }.`);
  return source;
}

export function runtimePackageFiles(kind: RuntimeKind): Record<string, string> {
  return { "core.ts": text(coreSource, "core.ts"), "index.ts": kind === "job" ? text(jobSource, "job.ts") : text(toolSource, "tool.ts") };
}

export function runtimePackageJson(name: string): string {
  return `${JSON.stringify({ name, version: "0.0.0", type: "module", main: "index.ts" }, null, 2)}\n`;
}

async function writeIfChanged(path: string, content: string): Promise<void> {
  try {
    if ((await Bun.file(path).text()) === content) return;
  } catch {}
  await Bun.write(path, content);
}

export async function writeRuntimePackages(rootDir: string, kind: RuntimeKind) {
  for (const name of RUNTIME_PACKAGE_NAMES) {
    const dir = `${rootDir}/node_modules/${name}`;
    await writeIfChanged(`${dir}/package.json`, runtimePackageJson(name));
    for (const [file, content] of Object.entries(runtimePackageFiles(kind))) await writeIfChanged(`${dir}/${file}`, content);
  }
}
