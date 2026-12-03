import { and, eq, isNull, ne } from "drizzle-orm";
import { type NewAgentTool, agentTools, getDb } from "../../common/db/client.js";
import { type RawQuery, listQuery } from "../../common/db/list-query.util.js";
import { qall, qone, qrun } from "../../common/db/query.js";
import { BadRequestException } from "../../common/exceptions/http.exception.js";
import { slugify } from "../../common/utils/slug.js";
import { wsHub } from "../../common/ws/wsHub.js";
import { normalizeToolIcon } from "./common/tool-icon.js";
import { buildJsonSchemaFromCode, isAnnotationComment, paramAnnotationError, parseMetaFromCode, syncAnnotationHeader } from "./common/code-annotations.js";
import { executeTool, removeToolSandbox } from "./common/tool-runner.js";

async function nextSortOrder(folderId: string | null): Promise<number> {
  const db = getDb();
  const rows =
    folderId == null
      ? await qall(db.select({ sortOrder: agentTools.sortOrder }).from(agentTools).where(isNull(agentTools.folderId)))
      : await qall(
          db
            .select({ sortOrder: agentTools.sortOrder })
            .from(agentTools)
            .where(eq(agentTools.folderId, folderId)),
        );
  return rows.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
}

export async function listTools(query: RawQuery = {}) {
  const result = await listQuery({ table: agentTools }, query);
  const items = result.items.map(({ codeContent, draftCode, ...rest }: any) => rest);
  return { ...result, items };
}

export async function getTool(id: string) {
  return await qone(
    getDb()
      .select()
      .from(agentTools)
      .where(eq(agentTools.id, id)),
  );
}

async function assertToolNameAvailable(name: string, excludeId?: string) {
  const db = getDb();
  const dup = excludeId
    ? await qone(
        db
          .select()
          .from(agentTools)
          .where(and(eq(agentTools.name, name), ne(agentTools.id, excludeId))),
      )
    : await qone(
        db
          .select()
          .from(agentTools)
          .where(eq(agentTools.name, name)),
      );
  if (dup) {
    throw new BadRequestException("Tool name already exists");
  }
}

export function toolFieldsFromCode(code: string, overrides: { label?: string | null; description?: string | null; parameters?: unknown } = {}) {
  const meta = parseMetaFromCode(code);
  const label = (overrides.label?.trim() || meta.label || "").trim();
  const description = (overrides.description?.trim() || meta.description || "").trim();
  const missing: string[] = [];
  if (!label) missing.push("// @name <Label> header");
  if (!description) missing.push("// @description <text> header");
  if (!code.split("\n").some((l) => l.trim() && !isAnnotationComment(l.trim()))) missing.push("code body");
  if (!/export\s+default\b/.test(code) && !/\breturn\b/.test(code)) missing.push("export default async function main(input)");
  if (missing.length) throw new BadRequestException(`Missing required: ${missing.join(", ")}. Nothing was saved.`);
  const typeError = paramAnnotationError(code);
  if (typeError) throw new BadRequestException(typeError);
  const parameters = (overrides.parameters ?? buildJsonSchemaFromCode(code)) as NewAgentTool["parameters"];
  return { label, name: meta.name || slugify(label, "_"), description, parameters, codeContent: syncAnnotationHeader(code, { label, description }, parameters) };
}

export async function createTool(
  body: Partial<Pick<NewAgentTool, "name" | "label" | "description" | "parameters" | "icon">> & {
    codeContent: string;
    folderId?: string | null;
    sortOrder?: number;
  },
) {
  const { folderId = null, sortOrder, icon, ...input } = body;
  const fields = toolFieldsFromCode(input.codeContent, input);
  const rest = { ...fields, name: input.name || fields.name, draftCode: fields.codeContent, icon };
  await assertToolNameAvailable(rest.name);
  const tool: NewAgentTool = {
    ...rest,
    icon: normalizeToolIcon(rest.icon),
    id: crypto.randomUUID(),
    folderId,
    sortOrder: sortOrder ?? (await nextSortOrder(folderId)),
    createdAt: new Date(),
  };
  await qrun(getDb().insert(agentTools).values(tool));
  wsHub.emit("tools:created", tool);
  return tool;
}

export async function updateTool(id: string, body: Partial<NewAgentTool>) {
  const db = getDb();
  const existing = await qone(
    db
      .select()
      .from(agentTools)
      .where(eq(agentTools.id, id)),
  );
  if (!existing) throw new BadRequestException("Not found");

  if (body.icon !== undefined) body.icon = normalizeToolIcon(body.icon);

  if (typeof body.codeContent === "string") {
    const submittedCode = body.codeContent;
    const fields = toolFieldsFromCode(submittedCode, body);
    body.label = fields.label;
    if (!body.name) body.name = fields.name;
    body.description = fields.description;
    body.parameters = fields.parameters;
    body.codeContent = fields.codeContent;
    if (body.draftCode === undefined || body.draftCode === submittedCode) {
      body.draftCode = body.codeContent;
    }
  }

  if (body.name) {
    await assertToolNameAvailable(body.name, id);
  }

  if (body.folderId !== undefined && body.sortOrder === undefined) {
    const nextFolderId = body.folderId ?? null;
    if ((existing.folderId ?? null) !== nextFolderId) {
      body.sortOrder = await nextSortOrder(nextFolderId);
    }
  }

  await qrun(
    db
      .update(agentTools)
      .set(body)
      .where(eq(agentTools.id, id)),
  );
  const updated = await qone(
    db
      .select()
      .from(agentTools)
      .where(eq(agentTools.id, id)),
  );
  if (!updated) throw new BadRequestException("Not found");

  // Spec / icon updates must not broadcast codeContent — that resets an unsaved editor.
  if (body.codeContent !== undefined) {
    wsHub.emit("tools:updated", updated);
  } else {
    const slim: Record<string, unknown> = { id: updated.id };
    for (const key of Object.keys(body) as (keyof typeof updated)[]) {
      if (key === "id") continue;
      slim[key] = updated[key];
    }
    wsHub.emit("tools:updated", slim);
  }
  return updated;
}

/** Set folder + sort order for tools in one column (kanban). */
export async function reorderTools(folderId: string | null, toolIds: string[]) {
  const db = getDb();
  for (let i = 0; i < toolIds.length; i++) {
    const id = toolIds[i];
    if (!id) continue;
    await qrun(
      db
        .update(agentTools)
        .set({ folderId, sortOrder: i })
        .where(eq(agentTools.id, id)),
    );
  }
  wsHub.emit("tools:reordered", { folderId, toolIds });
  return { folderId, toolIds };
}

export async function deleteTool(id: string) {
  await qrun(
    getDb()
      .delete(agentTools)
      .where(eq(agentTools.id, id)),
  );
  removeToolSandbox(id);
  wsHub.emit("tools:deleted", { id });
}

export async function runTool(id: string, inputJson = "{}", code?: string) {
  const tool = await getTool(id);
  if (!tool) return null;
  const codeToRun = code ?? tool.codeContent;
  const resultStr = await executeTool(id, codeToRun, inputJson);
  return JSON.parse(resultStr);
}

export async function getToolCode(id: string): Promise<string | null> {
  const row = await qone(
    getDb()
      .select({ codeContent: agentTools.codeContent })
      .from(agentTools)
      .where(eq(agentTools.id, id)),
  );
  if (!row) return null;
  return row.codeContent ?? "";
}

export async function saveToolCode(id: string, code: string): Promise<string> {
  const updated = await updateTool(id, { codeContent: code });
  return updated?.codeContent ?? code;
}

export async function runToolCode(id: string, inputJson = "{}", abortSignal?: AbortSignal) {
  const code = await getToolCode(id);
  if (!code) return null;
  return executeTool(id, code, inputJson, undefined, abortSignal);
}
