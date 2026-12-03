import { Hono } from "hono";
import { ForbiddenException, NotFoundException } from "../../common/exceptions/http.exception.js";
import { type ApiKeyContext, canAccessStorageSpace } from "../api-keys/api-keys.service.js";
import { deleteFile, downloadResponse, ensureSpace, fileInfo, getFileByKey, listFiles, listSpaces, normalizeKey, putFile, resolveSpace, spaceInfo, uploadContentType } from "../storage/storage.service.js";
import { getApiKey } from "./api-key.middleware.js";

const app = new Hono();

const FORBIDDEN = "This API key cannot access that space";

async function allowedSpace(apiKey: ApiKeyContext, ref: string) {
  const space = await resolveSpace(ref);
  if (!space) throw new NotFoundException(`Space "${ref}" not found`);
  if (!canAccessStorageSpace(apiKey, space.id)) throw new ForbiddenException(FORBIDDEN);
  return space;
}

app.get("/", async (c) => {
  const apiKey = getApiKey(c);
  const spaces = (await listSpaces()).items.filter((space) => canAccessStorageSpace(apiKey, space.id));
  return c.json({ items: spaces.map(spaceInfo) });
});

app.get("/:space", async (c) => {
  const space = await allowedSpace(getApiKey(c), c.req.param("space"));
  const limit = Number(c.req.query("limit") ?? 100);
  const offset = Number(c.req.query("offset") ?? 0);
  const result = await listFiles(space, { prefix: c.req.query("prefix") || undefined, limit: Math.min(Math.max(1, limit || 100), 1000), offset: Math.max(0, offset || 0) });
  return c.json({ total: result.total, items: result.items.map(fileInfo) });
});

app.get("/:space/:key{.+}", async (c) => {
  const space = await allowedSpace(getApiKey(c), c.req.param("space"));
  const file = await getFileByKey(space.id, normalizeKey(c.req.param("key")));
  if (!file) throw new NotFoundException("File not found");
  return downloadResponse(file);
});

app.put("/:space/:key{.+}", async (c) => {
  const apiKey = getApiKey(c);
  const ref = c.req.param("space");
  const existing = await resolveSpace(ref);
  if (existing ? !canAccessStorageSpace(apiKey, existing.id) : !apiKey.storageUnrestricted) throw new ForbiddenException(existing ? FORBIDDEN : "This API key cannot create spaces");
  const space = existing ?? (await ensureSpace(ref));
  const saved = await putFile(space, { key: c.req.param("key"), data: c.req.raw.body ?? new Uint8Array(0), contentType: uploadContentType(c.req.header("content-type")) });
  return c.json(fileInfo(saved), 201);
});

app.delete("/:space/:key{.+}", async (c) => {
  const space = await allowedSpace(getApiKey(c), c.req.param("space"));
  const file = await getFileByKey(space.id, normalizeKey(c.req.param("key")));
  if (!file) throw new NotFoundException("File not found");
  await deleteFile(file);
  return c.json({ ok: true });
});

export default app;
