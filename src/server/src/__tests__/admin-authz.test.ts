import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Hono } from "hono";
import { createTestApp } from "./test-helpers.js";

const ADMIN_REQUESTS: [string, string][] = [
  ["GET", "/api/tools"],
  ["POST", "/api/tools"],
  ["GET", "/api/tools/any-id"],
  ["PUT", "/api/tools/any-id"],
  ["DELETE", "/api/tools/any-id"],
  ["POST", "/api/tools/any-id/run"],
  ["PUT", "/api/tools/reorder"],
  ["GET", "/api/tool-folders"],
  ["POST", "/api/tool-folders"],
  ["GET", "/api/my-mcp-servers"],
  ["POST", "/api/my-mcp-servers"],
  ["GET", "/api/my-mcp-servers/any-id"],
  ["POST", "/api/my-mcp-servers/any-id/rotate-key"],
  ["GET", "/api/kvstore"],
  ["GET", "/api/datatables"],
  ["GET", "/api/secrets"],
  ["GET", "/api/sites"],
  ["GET", "/api/storage/spaces"],
  ["GET", "/api/jobs"],
  ["GET", "/api/settings/values?keys=timezone"],
  ["PATCH", "/api/settings"],
  ["GET", "/api/settings/sandbox"],
  ["GET", "/api/settings/public-url"],
  ["GET", "/api/api-keys"],
  ["GET", "/api/core-mcp/connections"],
];

describe("admin API needs a signed-in user", () => {
  let app: Hono;
  let cleanup: () => void;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    cleanup = t.cleanup;
  });

  afterAll(() => cleanup());

  for (const [method, path] of ADMIN_REQUESTS) {
    test(`${method} ${path} without a session → 401`, async () => {
      const res = await app.request(path, { method, headers: { "Content-Type": "application/json" }, body: method === "GET" || method === "DELETE" ? undefined : "{}" });
      expect(res.status).toBe(401);
    });
  }

  test("GET /api/settings/timezones stays open for the setup page", async () => {
    const res = await app.request("/api/settings/timezones");
    expect(res.status).toBe(200);
  });
});
