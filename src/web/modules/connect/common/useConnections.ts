import { useEffect, useState } from "react";
import { apiClient } from "src/common/api";
import { wsClient } from "src/common/api/wsClient";

export type Connection = { id: string; name: string; client: "cli" | "mcp" | "other"; keyPrefix: string; createdAt: string; lastUsedAt: string | null };

export type ConnectionsState = { items: Connection[]; loading: boolean; error: string | null; remove: (id: string) => Promise<void> };

export function useConnections(): ConnectionsState {
  const [items, setItems] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    apiClient
      .get<{ items: Connection[] }>("/api/core-mcp/connections")
      .then((res) => alive && setItems(res.items))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Failed to load connections"))
      .finally(() => alive && setLoading(false));
    const upsert = (next: Connection) => setItems((prev) => (prev.some((c) => c.id === next.id) ? prev.map((c) => (c.id === next.id ? next : c)) : [next, ...prev]));
    const unsubs = [
      wsClient.on<Connection>("core-mcp:connection-created", upsert),
      wsClient.on<Connection>("core-mcp:connection-updated", upsert),
      wsClient.on<{ id: string }>("core-mcp:connection-deleted", ({ id }) => setItems((prev) => prev.filter((c) => c.id !== id))),
    ];
    return () => {
      alive = false;
      for (const unsub of unsubs) unsub();
    };
  }, []);

  const remove = async (id: string) => {
    await apiClient.delete(`/api/core-mcp/connections/${id}`);
    setItems((prev) => prev.filter((c) => c.id !== id));
  };

  return { items, loading, error, remove };
}
