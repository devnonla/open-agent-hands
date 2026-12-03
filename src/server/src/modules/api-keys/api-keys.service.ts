import { asc, eq, inArray } from "drizzle-orm";
import { apiKeyDatatableProjects, apiKeyKvEntries, apiKeyStorageSpaces, apiKeys, datatableProjects, getDb, kvProjects, kvStore, storageSpaces, users } from "../../common/db/client.js";
import { qall, qone, qrun } from "../../common/db/query.js";
import { BadRequestException, NotFoundException } from "../../common/exceptions/http.exception.js";
import { resolveProject } from "../datatables/datatables.service.js";
import { getKvByKey, resolveKvProject } from "../kvstore/kvstore.service.js";
import { resolveSpace } from "../storage/storage.service.js";

const KEY_PREFIX_LEN = 12;

export type ScopeName = "datatables" | "kv" | "storage";

type ScopeIds = { datatableProjectIds: string[]; kvEntryIds: string[]; storageSpaceIds: string[] };
type ScopeFlags = { datatablesUnrestricted: boolean; kvUnrestricted: boolean; storageUnrestricted: boolean };

export type ApiKeyMeta = ScopeFlags &
  ScopeIds & {
    id: string;
    name: string;
    keyPrefix: string;
    createdBy: string;
    createdAt: Date;
    lastUsedAt: Date | null;
    revokedAt: Date | null;
  };

export type ApiKeyDetail = ApiKeyMeta & {
  datatableProjects: { id: string; name: string }[];
  kvEntries: { id: string; key: string; projectId: string; projectName: string }[];
  storageSpaces: { id: string; name: string }[];
};

export type ApiKeyContext = ScopeFlags & ScopeIds & { id: string; createdBy: string };

export type ApiKeyWriteBody = Partial<ScopeFlags & ScopeIds> & { name?: string };

type ApiKeyRow = typeof apiKeys.$inferSelect;

const SCOPES: Record<ScopeName, { flag: keyof ScopeFlags; ids: keyof ScopeIds; label: string; load: (keyId: string) => Promise<string[]>; existing: (ids: string[]) => Promise<string[]>; replace: (keyId: string, ids: string[]) => Promise<void> }> = {
  datatables: {
    flag: "datatablesUnrestricted",
    ids: "datatableProjectIds",
    label: "datatable projects",
    load: async (keyId) => (await qall(getDb().select({ id: apiKeyDatatableProjects.projectId }).from(apiKeyDatatableProjects).where(eq(apiKeyDatatableProjects.apiKeyId, keyId)))).map((r) => r.id),
    existing: async (ids) => (await qall(getDb().select({ id: datatableProjects.id }).from(datatableProjects).where(inArray(datatableProjects.id, ids)))).map((r) => r.id),
    replace: async (keyId, ids) => {
      await qrun(getDb().delete(apiKeyDatatableProjects).where(eq(apiKeyDatatableProjects.apiKeyId, keyId)));
      if (ids.length) await qrun(getDb().insert(apiKeyDatatableProjects).values(ids.map((projectId) => ({ apiKeyId: keyId, projectId }))));
    },
  },
  kv: {
    flag: "kvUnrestricted",
    ids: "kvEntryIds",
    label: "KV entries",
    load: async (keyId) => (await qall(getDb().select({ id: apiKeyKvEntries.kvEntryId }).from(apiKeyKvEntries).where(eq(apiKeyKvEntries.apiKeyId, keyId)))).map((r) => r.id),
    existing: async (ids) => (await qall(getDb().select({ id: kvStore.id }).from(kvStore).where(inArray(kvStore.id, ids)))).map((r) => r.id),
    replace: async (keyId, ids) => {
      await qrun(getDb().delete(apiKeyKvEntries).where(eq(apiKeyKvEntries.apiKeyId, keyId)));
      if (ids.length) await qrun(getDb().insert(apiKeyKvEntries).values(ids.map((kvEntryId) => ({ apiKeyId: keyId, kvEntryId }))));
    },
  },
  storage: {
    flag: "storageUnrestricted",
    ids: "storageSpaceIds",
    label: "storage spaces",
    load: async (keyId) => (await qall(getDb().select({ id: apiKeyStorageSpaces.spaceId }).from(apiKeyStorageSpaces).where(eq(apiKeyStorageSpaces.apiKeyId, keyId)))).map((r) => r.id),
    existing: async (ids) => (await qall(getDb().select({ id: storageSpaces.id }).from(storageSpaces).where(inArray(storageSpaces.id, ids)))).map((r) => r.id),
    replace: async (keyId, ids) => {
      await qrun(getDb().delete(apiKeyStorageSpaces).where(eq(apiKeyStorageSpaces.apiKeyId, keyId)));
      if (ids.length) await qrun(getDb().insert(apiKeyStorageSpaces).values(ids.map((spaceId) => ({ apiKeyId: keyId, spaceId }))));
    },
  },
};

const SCOPE_NAMES = Object.keys(SCOPES) as ScopeName[];

function hashApiKey(raw: string): string {
  return new Bun.CryptoHasher("sha256").update(raw).digest("hex");
}

function generateRawKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.filter((id) => typeof id === "string" && id.trim()))];
}

async function loadIds(keyId: string): Promise<ScopeIds> {
  const ids = {} as ScopeIds;
  for (const name of SCOPE_NAMES) ids[SCOPES[name].ids] = await SCOPES[name].load(keyId);
  return ids;
}

function flagsOf(row: ApiKeyRow): ScopeFlags {
  return { datatablesUnrestricted: Boolean(row.datatablesUnrestricted), kvUnrestricted: Boolean(row.kvUnrestricted), storageUnrestricted: Boolean(row.storageUnrestricted) };
}

function toMeta(row: ApiKeyRow, ids: ScopeIds): ApiKeyMeta {
  return { id: row.id, name: row.name, keyPrefix: row.keyPrefix, ...flagsOf(row), ...ids, createdBy: row.createdBy, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt, revokedAt: row.revokedAt };
}

async function checkedIds(body: ApiKeyWriteBody): Promise<Partial<ScopeIds>> {
  const out: Partial<ScopeIds> = {};
  for (const name of SCOPE_NAMES) {
    const scope = SCOPES[name];
    const raw = body[scope.ids];
    if (raw === undefined) continue;
    const ids = uniqueIds(raw);
    if (ids.length && (await scope.existing(ids)).length !== ids.length) throw new BadRequestException(`One or more ${scope.label} were not found`);
    out[scope.ids] = ids;
  }
  return out;
}

function flagPatch(body: ApiKeyWriteBody): Partial<ScopeFlags> {
  const patch: Partial<ScopeFlags> = {};
  for (const name of SCOPE_NAMES) {
    const flag = SCOPES[name].flag;
    if (body[flag] !== undefined) patch[flag] = Boolean(body[flag]);
  }
  return patch;
}

async function writeIds(keyId: string, ids: Partial<ScopeIds>) {
  for (const name of SCOPE_NAMES) {
    const value = ids[SCOPES[name].ids];
    if (value !== undefined) await SCOPES[name].replace(keyId, value);
  }
}

async function findRow(id: string): Promise<ApiKeyRow> {
  const row = await qone(getDb().select().from(apiKeys).where(eq(apiKeys.id, id)));
  if (!row) throw new NotFoundException("API key not found");
  return row;
}

export function canAccessDatatable(apiKey: ApiKeyContext, projectId: string): boolean {
  return apiKey.datatablesUnrestricted || apiKey.datatableProjectIds.includes(projectId);
}

export function canAccessKvEntry(apiKey: ApiKeyContext, entryId: string): boolean {
  return apiKey.kvUnrestricted || apiKey.kvEntryIds.includes(entryId);
}

export function canAccessStorageSpace(apiKey: ApiKeyContext, spaceId: string): boolean {
  return apiKey.storageUnrestricted || apiKey.storageSpaceIds.includes(spaceId);
}

export async function listApiKeys(): Promise<{ items: ApiKeyMeta[]; total: number }> {
  const rows = await qall(getDb().select().from(apiKeys).orderBy(asc(apiKeys.createdAt)));
  const items: ApiKeyMeta[] = [];
  for (const row of rows) items.push(toMeta(row, await loadIds(row.id)));
  return { items, total: items.length };
}

export async function resolveApiKey(ref: string): Promise<ApiKeyMeta | null> {
  const value = ref.trim();
  if (!value) return null;
  const row = (await qone(getDb().select().from(apiKeys).where(eq(apiKeys.id, value)))) ?? (await qone(getDb().select().from(apiKeys).where(eq(apiKeys.name, value))));
  return row ? toMeta(row, await loadIds(row.id)) : null;
}

export async function getApiKey(id: string): Promise<ApiKeyDetail> {
  const row = await findRow(id);
  const ids = await loadIds(row.id);
  const db = getDb();
  const projects = ids.datatableProjectIds.length ? await qall(db.select({ id: datatableProjects.id, name: datatableProjects.name }).from(datatableProjects).where(inArray(datatableProjects.id, ids.datatableProjectIds)).orderBy(asc(datatableProjects.name))) : [];
  const entries = ids.kvEntryIds.length
    ? await qall(
        db
          .select({ id: kvStore.id, key: kvStore.key, projectId: kvStore.projectId, projectName: kvProjects.name })
          .from(kvStore)
          .innerJoin(kvProjects, eq(kvProjects.id, kvStore.projectId))
          .where(inArray(kvStore.id, ids.kvEntryIds))
          .orderBy(asc(kvProjects.name), asc(kvStore.key)),
      )
    : [];
  const spaces = ids.storageSpaceIds.length ? await qall(db.select({ id: storageSpaces.id, name: storageSpaces.name }).from(storageSpaces).where(inArray(storageSpaces.id, ids.storageSpaceIds)).orderBy(asc(storageSpaces.name))) : [];
  return { ...toMeta(row, ids), datatableProjects: projects, kvEntries: entries, storageSpaces: spaces };
}

async function ownerId(): Promise<string> {
  const owner = await qone(getDb().select({ id: users.id }).from(users).orderBy(asc(users.createdAt)));
  if (!owner) throw new BadRequestException("Finish setup at /setup before creating API keys");
  return owner.id;
}

export async function createApiKey(body: ApiKeyWriteBody & { name: string; createdBy?: string }): Promise<ApiKeyMeta & { key: string }> {
  const name = body.name?.trim() ?? "";
  if (!name) throw new BadRequestException("name is required");
  if (await qone(getDb().select({ id: apiKeys.id }).from(apiKeys).where(eq(apiKeys.name, name)))) throw new BadRequestException(`An API key named "${name}" already exists`);
  const ids = await checkedIds(body);
  const raw = generateRawKey();
  const row: ApiKeyRow = {
    id: crypto.randomUUID(),
    name,
    keyPrefix: raw.slice(0, KEY_PREFIX_LEN),
    keyHash: hashApiKey(raw),
    createdBy: body.createdBy ?? (await ownerId()),
    createdAt: new Date(),
    lastUsedAt: null,
    revokedAt: null,
    datatablesUnrestricted: false,
    kvUnrestricted: false,
    storageUnrestricted: false,
    ...flagPatch(body),
  };
  await qrun(getDb().insert(apiKeys).values(row));
  await writeIds(row.id, ids);
  return { ...toMeta(row, await loadIds(row.id)), key: raw };
}

export async function updateApiKey(id: string, body: ApiKeyWriteBody): Promise<ApiKeyMeta> {
  await findRow(id);
  const name = body.name?.trim();
  if (body.name !== undefined && !name) throw new BadRequestException("name is required");
  const clash = name ? await qone(getDb().select({ id: apiKeys.id }).from(apiKeys).where(eq(apiKeys.name, name))) : undefined;
  if (clash && clash.id !== id) throw new BadRequestException(`An API key named "${name}" already exists`);
  const ids = await checkedIds(body);
  const patch = { ...flagPatch(body), ...(name ? { name } : {}) };
  if (Object.keys(patch).length) await qrun(getDb().update(apiKeys).set(patch).where(eq(apiKeys.id, id)));
  await writeIds(id, ids);
  return toMeta(await findRow(id), await loadIds(id));
}

export async function revokeApiKey(id: string): Promise<ApiKeyMeta> {
  const existing = await findRow(id);
  if (!existing.revokedAt) await qrun(getDb().update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, id)));
  return toMeta(await findRow(id), await loadIds(id));
}

export async function deleteApiKey(id: string) {
  await findRow(id);
  await qrun(getDb().delete(apiKeys).where(eq(apiKeys.id, id)));
}

export async function authenticateApiKey(raw: string): Promise<ApiKeyContext | null> {
  if (!raw) return null;
  const row = await qone(getDb().select().from(apiKeys).where(eq(apiKeys.keyHash, hashApiKey(raw))));
  if (!row || row.revokedAt) return null;
  await qrun(getDb().update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id)));
  return { id: row.id, createdBy: row.createdBy, ...flagsOf(row), ...(await loadIds(row.id)) };
}

export type ScopeRefs = "all" | string[];

async function idsFromRefs(scope: ScopeName, refs: string[]): Promise<{ ids: string[]; missing: string[] }> {
  const ids: string[] = [];
  const missing: string[] = [];
  for (const ref of refs.map((r) => r.trim()).filter(Boolean)) {
    let id: string | undefined;
    if (scope === "datatables") id = (await resolveProject(ref))?.id;
    else if (scope === "storage") id = (await resolveSpace(ref))?.id;
    else {
      const slash = ref.lastIndexOf("/");
      const project = await resolveKvProject(slash > 0 ? ref.slice(0, slash) : "default");
      id = project ? (await getKvByKey((slash > 0 ? ref.slice(slash + 1) : ref).toUpperCase(), project.id))?.id : undefined;
    }
    if (id) ids.push(id);
    else missing.push(ref);
  }
  return { ids: uniqueIds(ids), missing };
}

export async function scopeBodyFromRefs(refs: Partial<Record<ScopeName, ScopeRefs>>): Promise<ApiKeyWriteBody> {
  const body: ApiKeyWriteBody = {};
  const missing: string[] = [];
  for (const name of SCOPE_NAMES) {
    const value = refs[name];
    if (value === undefined) continue;
    const scope = SCOPES[name];
    if (value === "all") {
      body[scope.flag] = true;
      body[scope.ids] = [];
      continue;
    }
    const found = await idsFromRefs(name, value);
    missing.push(...found.missing.map((ref) => `${name}: ${ref}`));
    body[scope.flag] = false;
    body[scope.ids] = found.ids;
  }
  if (missing.length) throw new BadRequestException(`Not found: ${missing.join(", ")}. Nothing was changed.`);
  return body;
}

export function scopeRefsOf(detail: ApiKeyDetail): Record<ScopeName, ScopeRefs> {
  return {
    datatables: detail.datatablesUnrestricted ? "all" : detail.datatableProjects.map((p) => p.name),
    kv: detail.kvUnrestricted ? "all" : detail.kvEntries.map((e) => (e.projectName === "default" ? e.key : `${e.projectName}/${e.key}`)),
    storage: detail.storageUnrestricted ? "all" : detail.storageSpaces.map((s) => s.name),
  };
}
