import { apiClient } from "src/common/api";
import type { DatatableProject, KvProject, KvStoreEntry, StorageSpace } from "src/common/types";

export type ApiKeyScopeOptions = {
  datatableProjects: DatatableProject[];
  kvEntries: KvStoreEntry[];
  kvProjectNames: Record<string, string>;
  storageSpaces: StorageSpace[];
};

export const EMPTY_SCOPE_OPTIONS: ApiKeyScopeOptions = { datatableProjects: [], kvEntries: [], kvProjectNames: {}, storageSpaces: [] };

export async function loadApiKeyScopeOptions(): Promise<ApiKeyScopeOptions> {
  const [datatableProjects, kv, kvProjects, spaces] = await Promise.all([
    apiClient.get<DatatableProject[]>("/api/datatables/projects"),
    apiClient.get<{ items: KvStoreEntry[] }>("/api/kvstore", { sorts: "key" }),
    apiClient.get<{ items: KvProject[] }>("/api/kvstore/projects"),
    apiClient.get<{ items: StorageSpace[] }>("/api/storage/spaces"),
  ]);
  return {
    datatableProjects,
    kvEntries: kv.items,
    kvProjectNames: Object.fromEntries(kvProjects.items.map((p) => [p.id, p.name === "default" ? "Default" : p.name])),
    storageSpaces: spaces.items,
  };
}
