import type { Context } from "hono";
import { HttpException } from "../exceptions/http.exception.js";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export function clientIp(c: Context): string {
  const socket = (c.env as { requestIP?: (req: Request) => { address: string } | null } | undefined)?.requestIP?.(c.req.raw)?.address;
  if (socket && !LOOPBACK.has(socket)) return socket;
  const forwarded = c.req.header("x-forwarded-for")?.split(",").pop()?.trim();
  return forwarded || socket || "local";
}

export function createAttemptLimiter({ max, windowMs, what }: { max: number; windowMs: number; what: string }) {
  const failures = new Map<string, number[]>();

  const recent = (key: string, now: number) => (failures.get(key) ?? []).filter((t) => now - t < windowMs);

  return {
    assertAllowed(key: string, now = Date.now()) {
      const list = recent(key, now);
      if (list.length === 0) failures.delete(key);
      else failures.set(key, list);
      if (list.length >= max) {
        const waitMin = Math.ceil((windowMs - (now - list[0])) / 60_000);
        throw new HttpException(429, `Too many failed ${what} attempts. Try again in ${waitMin} minute${waitMin === 1 ? "" : "s"}.`);
      }
    },
    fail(key: string, now = Date.now()) {
      failures.set(key, [...recent(key, now), now]);
    },
    reset(key: string) {
      failures.delete(key);
    },
  };
}
