import { createHash } from "node:crypto";

export const SETUP_CODE_PREFIX = "ah_setup_";
export const SETUP_CODE_TTL_SECONDS = 600;

const codes = new Map<string, number>();

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function prune(now: number): void {
  for (const [digest, expiresAt] of codes) if (expiresAt <= now) codes.delete(digest);
}

export function createSetupCode(now = Date.now()): { code: string; expiresAt: number; ttlSeconds: number } {
  prune(now);
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const code = `${SETUP_CODE_PREFIX}${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  const expiresAt = now + SETUP_CODE_TTL_SECONDS * 1000;
  codes.set(hash(code), expiresAt);
  return { code, expiresAt: Math.floor(expiresAt / 1000), ttlSeconds: SETUP_CODE_TTL_SECONDS };
}

export function redeemSetupCode(code: string, now = Date.now()): boolean {
  const digest = hash(code);
  const expiresAt = codes.get(digest);
  codes.delete(digest);
  return !!expiresAt && expiresAt > now;
}
