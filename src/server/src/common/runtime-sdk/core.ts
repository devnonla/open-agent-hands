export class AgenthandsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgenthandsError";
  }
}

export type Row = Record<string, unknown>;

export interface QueryOptions {
  where?: Record<string, unknown> | Record<string, unknown>[];
  ids?: string[];
  order_by?: { key: string; dir?: "asc" | "desc" }[];
  limit?: number;
  offset?: number;
}

type StorageData = string | Uint8Array | ArrayBuffer | Blob | ReadableStream<Uint8Array>;

function endpoint(): { base: string; token: string } {
  const base = (process.env.AGENTHANDS_URL ?? "").replace(/\/$/, "");
  const token = process.env.AGENTHANDS_TOKEN ?? "";
  if (!base || !token) throw new AgenthandsError("agenthands runtime is not configured");
  return { base, token };
}

export async function rpc<T = unknown>(ns: string, action: string, args: Record<string, unknown> = {}): Promise<T> {
  const { base, token } = endpoint();
  const res = await fetch(`${base}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Agenthands-Token": token },
    body: JSON.stringify({ ns, action, args }),
  });
  let data: { ok?: boolean; result?: unknown; error?: string };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new AgenthandsError(`agenthands RPC failed: HTTP ${res.status}`);
  }
  if (!data.ok) throw new AgenthandsError(data.error || "agenthands call failed");
  return data.result as T;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function tableCall(projectOrBag: unknown, table: unknown): { project: string; table: string; bag: Record<string, unknown> | null } {
  const bag = asRecord(projectOrBag);
  const ref = bag && ("project" in bag || "table" in bag) ? { project: String(bag.project ?? "").trim(), table: String(bag.table ?? "").trim(), bag } : { project: String(projectOrBag ?? "").trim(), table: String(table ?? "").trim(), bag: null };
  if (!ref.project || !ref.table) throw new AgenthandsError("'project' and 'table' are required (id or name)");
  return ref;
}

function storageUrl(space: string, key: string): string {
  return `${endpoint().base}/storage/${encodeURIComponent(space)}/${String(key).replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/")}`;
}

async function storageFailure(res: Response): Promise<never> {
  let message = `storage call failed: HTTP ${res.status}`;
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) message = data.error;
  } catch {}
  throw new AgenthandsError(message);
}

function storageSpace(name: string) {
  if (typeof name !== "string" || !name.trim()) throw new AgenthandsError("storage.space(name) needs a space name");
  const space = name.trim();
  const auth = () => ({ "X-Agenthands-Token": endpoint().token });
  async function get(key: string): Promise<Uint8Array | null> {
    const res = await fetch(storageUrl(space, key), { headers: auth() });
    if (res.status === 404) return null;
    if (!res.ok) await storageFailure(res);
    return new Uint8Array(await res.arrayBuffer());
  }
  async function getText(key: string): Promise<string | null> {
    const bytes = await get(key);
    return bytes ? new TextDecoder().decode(bytes) : null;
  }
  return {
    async put(key: string, data: StorageData, opts: { contentType?: string } = {}) {
      const headers: Record<string, string> = { ...auth() };
      if (opts.contentType) headers["Content-Type"] = opts.contentType;
      const res = await fetch(storageUrl(space, key), { method: "PUT", headers, body: data as BodyInit });
      if (!res.ok) await storageFailure(res);
      return ((await res.json()) as { result: unknown }).result;
    },
    get,
    getText,
    async getJson(key: string): Promise<unknown> {
      const text = await getText(key);
      return text === null ? null : JSON.parse(text);
    },
    async stream(key: string): Promise<ReadableStream<Uint8Array> | null> {
      const res = await fetch(storageUrl(space, key), { headers: auth() });
      if (res.status === 404) return null;
      if (!res.ok) await storageFailure(res);
      return res.body;
    },
    async list(prefix?: string) {
      return rpc("storage", "list", { space, prefix });
    },
    async delete(key: string) {
      return rpc("storage", "delete", { space, key });
    },
  };
}

function kvClient(project?: string) {
  return {
    async get<T = string | null>(key: string, defaultValue: T | null = null): Promise<string | T | null> {
      const result = await rpc<string | null>("kv", "get", { key, project });
      return result ?? defaultValue;
    },
    async set(key: string, value: string) {
      if (typeof value !== "string") throw new AgenthandsError("value must be a string. Use JSON.stringify for objects.");
      return rpc("kv", "set", { key, value, project });
    },
    async list() {
      return rpc<{ key: string; value: string }[]>("kv", "list", { project });
    },
    async delete(key: string) {
      return rpc("kv", "delete", { key, project });
    },
  };
}

export const agenthandsCore = {
  kv: {
    ...kvClient(),
    project(name: string) {
      if (typeof name !== "string" || !name.trim()) throw new AgenthandsError("kv.project(name) needs a project name");
      return kvClient(name.trim());
    },
  },

  storage: {
    space: storageSpace,
    async list_spaces() {
      return rpc("storage", "list_spaces");
    },
  },

  secrets: {
    async get<T = string | null>(key: string, defaultValue: T | null = null): Promise<string | T | null> {
      const result = await rpc<string | null>("secrets", "get", { key });
      return result ?? defaultValue;
    },
    async list() {
      return rpc<string[]>("secrets", "list");
    },
  },

  datatable: {
    async list_projects() {
      return rpc("datatable", "list_projects");
    },
    async get_schema(project: string | { project?: string }) {
      const ref = asRecord(project);
      return rpc("datatable", "get_schema", { project: String(ref ? (ref.project ?? "") : (project ?? "")).trim() });
    },
    async query(project: string | ({ project: string; table: string } & QueryOptions), table?: string, opts: QueryOptions = {}) {
      const ref = tableCall(project, table);
      const o = (ref.bag ?? opts) as QueryOptions;
      const result = await rpc<{ items: unknown[] } & Record<string, unknown>>("datatable", "query", { project: ref.project, table: ref.table, where: o.where, ids: o.ids, order_by: o.order_by, limit: o.limit ?? 50, offset: o.offset ?? 0 });
      return { ...result, rows: result.items };
    },
    async insert(project: string | { project: string; table: string; rows: Row[] }, table?: string, rows: Row[] = []) {
      const ref = tableCall(project, table);
      return rpc("datatable", "insert", { project: ref.project, table: ref.table, rows: ref.bag ? (ref.bag.rows ?? []) : rows });
    },
    async update(project: string | { project: string; table: string; row_id: string; data: Row }, table?: string, rowId?: string, data: Row = {}) {
      const ref = tableCall(project, table);
      const id = String(ref.bag ? (ref.bag.row_id ?? ref.bag.rowId ?? "") : (rowId ?? "")).trim();
      if (!id) throw new AgenthandsError("'row_id' is required");
      return rpc("datatable", "update", { project: ref.project, table: ref.table, row_id: id, data: ref.bag ? (ref.bag.data ?? {}) : data });
    },
    async delete(project: string | { project: string; table: string; row_ids: string[] }, table?: string, rowIds: string[] = []) {
      const ref = tableCall(project, table);
      return rpc("datatable", "delete", { project: ref.project, table: ref.table, row_ids: ref.bag ? (ref.bag.row_ids ?? ref.bag.rowIds ?? []) : rowIds });
    },
  },
};

export default agenthandsCore;
