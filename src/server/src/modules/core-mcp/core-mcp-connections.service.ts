import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { type CoreMcpConnection, coreMcpConnections, getDb } from "../../common/db/client.js";
import { qall, qone, qrun } from "../../common/db/query.js";
import { NotFoundException } from "../../common/exceptions/http.exception.js";
import { wsHub } from "../../common/ws/wsHub.js";

export const CONNECTION_CLIENTS = ["cli", "mcp", "other"] as const;
export type ConnectionClient = (typeof CONNECTION_CLIENTS)[number];

export type ConnectionMeta = { id: string; name: string; client: ConnectionClient; keyPrefix: string; createdAt: Date; lastUsedAt: Date | null };

const KEY_PREFIX_LEN = 16;
const TOUCH_EVERY_MS = 60_000;
const MAX_NAME = 80;

function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function generateKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `ah_core_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

function toMeta(row: CoreMcpConnection): ConnectionMeta {
  const client = (CONNECTION_CLIENTS as readonly string[]).includes(row.client) ? (row.client as ConnectionClient) : "other";
  return { id: row.id, name: row.name, client, keyPrefix: row.keyPrefix, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt ?? null };
}

function cleanName(name: string | undefined, client: ConnectionClient): string {
  const trimmed = (name ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  if (trimmed) return trimmed;
  return client === "cli" ? "oahctl" : client === "mcp" ? "MCP client" : "Agent";
}

export function parseClient(value: string | undefined): ConnectionClient {
  return (CONNECTION_CLIENTS as readonly string[]).includes(value ?? "") ? (value as ConnectionClient) : "other";
}

export async function createConnection(input: { name?: string; client?: string }): Promise<{ key: string; connection: ConnectionMeta }> {
  const client = parseClient(input.client);
  const key = generateKey();
  const row = await qone(
    getDb()
      .insert(coreMcpConnections)
      .values({ name: cleanName(input.name, client), client, keyPrefix: key.slice(0, KEY_PREFIX_LEN), keyHash: hashKey(key), createdAt: new Date() })
      .returning(),
  );
  if (!row) throw new Error("Failed to create the connection");
  const connection = toMeta(row);
  wsHub.emit("core-mcp:connection-created", connection);
  return { key, connection };
}

export async function listConnections(): Promise<{ items: ConnectionMeta[]; total: number }> {
  const rows = await qall(getDb().select().from(coreMcpConnections).orderBy(desc(coreMcpConnections.createdAt)));
  return { items: rows.map(toMeta), total: rows.length };
}

export async function deleteConnection(id: string): Promise<void> {
  const row = await qone(getDb().select().from(coreMcpConnections).where(eq(coreMcpConnections.id, id)));
  if (!row) throw new NotFoundException("Connection not found");
  await qrun(getDb().delete(coreMcpConnections).where(eq(coreMcpConnections.id, id)));
  wsHub.emit("core-mcp:connection-deleted", { id });
}

export async function verifyConnectionKey(candidate: string): Promise<boolean> {
  const row = await qone(getDb().select().from(coreMcpConnections).where(eq(coreMcpConnections.keyHash, hashKey(candidate))));
  if (!row) return false;
  const now = new Date();
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > TOUCH_EVERY_MS) {
    await qrun(getDb().update(coreMcpConnections).set({ lastUsedAt: now }).where(eq(coreMcpConnections.id, row.id)));
    wsHub.emit("core-mcp:connection-updated", toMeta({ ...row, lastUsedAt: now }));
  }
  return true;
}
