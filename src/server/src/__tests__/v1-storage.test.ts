import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Hono } from "hono";
import { createSpace, ensureSpace, putFile } from "../modules/storage/storage.service.js";
import { authRequest, createTestApp, setupAdmin } from "./test-helpers.js";

describe("V1 storage API", () => {
  let app: Hono;
  let cleanup: () => void;
  let adminToken = "";
  let scoped = "";
  let open = "";
  let none = "";
  let scopedId = "";
  let reportsId = "";

  const call = (key: string, method: string, path: string, body?: BodyInit, type = "text/plain") => app.request(`/api/v1/storage${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...(body !== undefined ? { "Content-Type": type } : {}) }, body });

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    cleanup = t.cleanup;
    adminToken = (await setupAdmin(app)).token;
    reportsId = (await createSpace({ name: "reports" })).id;
    await createSpace({ name: "private" });
    await putFile(await ensureSpace("reports"), { key: "2026/nov.csv", data: new TextEncoder().encode("a,b\n1,2\n") });
    await putFile(await ensureSpace("private"), { key: "secret.txt", data: new TextEncoder().encode("nope") });
    const mk = async (body: Record<string, unknown>) => (await (await authRequest(app, adminToken, "POST", "/api/api-keys", body)).json()) as { id: string; key: string; storageSpaceIds: string[] };
    const s = await mk({ name: "Reports only", storageSpaceIds: [reportsId] });
    scoped = s.key;
    scopedId = s.id;
    expect(s.storageSpaceIds).toEqual([reportsId]);
    open = (await mk({ name: "All storage", storageUnrestricted: true })).key;
    none = (await mk({ name: "Nothing" })).key;
  });

  afterAll(() => cleanup());

  test("lists only the spaces a key can reach", async () => {
    const names = async (key: string) => ((await (await call(key, "GET", "")).json()) as { items: { name: string }[] }).items.map((s) => s.name).sort();
    expect(await names(scoped)).toEqual(["reports"]);
    expect(await names(open)).toEqual(["private", "reports"]);
    expect(await names(none)).toEqual([]);
  });

  test("reads, writes and deletes files in an allowed space", async () => {
    const list = (await (await call(scoped, "GET", "/reports?prefix=2026/")).json()) as { total: number; items: { key: string; size: number }[] };
    expect(list).toMatchObject({ total: 1, items: [{ key: "2026/nov.csv", size: 8 }] });
    const got = await call(scoped, "GET", "/reports/2026/nov.csv");
    expect(got.status).toBe(200);
    expect(await got.text()).toBe("a,b\n1,2\n");
    const put = await call(scoped, "PUT", "/reports/notes/today.txt", "hello");
    expect(put.status).toBe(201);
    expect(await put.json()).toMatchObject({ key: "notes/today.txt", size: 5, contentType: "text/plain" });
    expect((await call(scoped, "DELETE", "/reports/notes/today.txt")).status).toBe(200);
    expect((await call(scoped, "GET", "/reports/notes/today.txt")).status).toBe(404);
  });

  test("blocks other spaces and new spaces for a scoped key", async () => {
    expect((await call(scoped, "GET", "/private")).status).toBe(403);
    expect((await call(scoped, "GET", "/private/secret.txt")).status).toBe(403);
    expect((await call(scoped, "PUT", "/private/x.txt", "x")).status).toBe(403);
    expect((await call(scoped, "PUT", "/brand-new/x.txt", "x")).status).toBe(403);
    expect((await call(none, "GET", "/reports/2026/nov.csv")).status).toBe(403);
  });

  test("an unrestricted key reaches every space and can create one", async () => {
    expect(await (await call(open, "GET", "/private/secret.txt")).text()).toBe("nope");
    expect((await call(open, "PUT", "/exports/a.json", '{"a":1}', "application/json")).status).toBe(201);
    expect((await (await call(open, "GET", "")).json()) as { items: unknown[] }).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ name: "exports", fileCount: 1 })]) });
  });

  test("scope changes and revocation apply at once", async () => {
    await authRequest(app, adminToken, "PUT", `/api/api-keys/${scopedId}`, { storageSpaceIds: [] });
    expect((await call(scoped, "GET", "/reports")).status).toBe(403);
    const detail = (await (await authRequest(app, adminToken, "GET", `/api/api-keys/${scopedId}`)).json()) as { storageSpaces: unknown[]; storageUnrestricted: boolean };
    expect(detail).toMatchObject({ storageSpaces: [], storageUnrestricted: false });
    await authRequest(app, adminToken, "POST", `/api/api-keys/${scopedId}/revoke`);
    expect((await call(scoped, "GET", "")).status).toBe(401);
  });
});
