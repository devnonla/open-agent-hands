import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Hono } from "hono";
import { createAttemptLimiter } from "../common/security/attempt-limiter.js";
import { createTestApp } from "./test-helpers.js";

describe("security hardening", () => {
  let app: Hono;
  let cleanup: () => void;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    cleanup = t.cleanup;
    await app.request("/api/auth/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "owner", name: "Owner", password: "correct-horse-1", timezone: "UTC" }) });
  });

  afterAll(() => cleanup());

  test("limiter locks after max failures and resets on success", () => {
    const limiter = createAttemptLimiter({ max: 3, windowMs: 60_000, what: "sign-in" });
    for (let i = 0; i < 3; i++) limiter.fail("ip", 1000);
    expect(() => limiter.assertAllowed("ip", 2000)).toThrow(/Too many failed sign-in attempts/);
    expect(() => limiter.assertAllowed("ip", 62_000)).not.toThrow();
    limiter.fail("other", 1000);
    limiter.reset("other");
    expect(() => limiter.assertAllowed("other", 1000)).not.toThrow();
  });

  test("login answers 429 after 10 wrong passwords from one address", async () => {
    const attempt = (password: string) => app.request("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.9" }, body: JSON.stringify({ username: "owner", password }) });
    for (let i = 0; i < 10; i++) expect((await attempt("wrong-password")).status).not.toBe(200);
    expect((await attempt("correct-horse-1")).status).toBe(429);
    const other = await app.request("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10" }, body: JSON.stringify({ username: "owner", password: "correct-horse-1" }) });
    expect(other.status).toBe(200);
  });

  test("admin pages cannot be framed by other sites, and nosniff is set", async () => {
    const res = await app.request("/api/health");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'self'");
  });

  test("cookies get Secure behind an HTTPS proxy only", async () => {
    const logout = (headers: Record<string, string>) => app.request("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: "{}" });
    expect((await logout({ "X-Forwarded-Proto": "https" })).headers.get("Set-Cookie")).toMatch(/;\s*Secure/i);
    expect((await logout({})).headers.get("Set-Cookie")).not.toMatch(/;\s*Secure/i);
  });
});
