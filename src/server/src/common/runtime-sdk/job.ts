import { readFileSync } from "node:fs";
import { AgenthandsError, agenthandsCore } from "./core.js";

export type { QueryOptions, Row } from "./core.js";

const EVENT_PREFIX = "__RA_EVENT__";
const MAX_OUTPUT_BYTES = 256_000;
const MAX_STEP_RETRIES = 10;
const DEFAULT_STEP_BACKOFF_MS = 1_000;
const MAX_STEP_BACKOFF_MS = 60_000;

export type RunTrigger = "cron" | "manual";

export interface RunContext {
  id: string;
  jobId: string;
  jobName: string;
  trigger: RunTrigger;
  attempt: number;
  maxAttempts: number;
  scheduledFor: string | null;
  lastSuccessAt: string | null;
  input: unknown;
}

export interface StepOptions {
  retries?: number;
  backoffMs?: number;
}

function loadRun(): RunContext {
  const fallback: RunContext = { id: "", jobId: "", jobName: "", trigger: "manual", attempt: 1, maxAttempts: 1, scheduledFor: null, lastSuccessAt: null, input: null };
  const file = process.env.AGENTHANDS_RUN_FILE;
  if (!file) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(readFileSync(file, "utf8")) as Partial<RunContext>) };
  } catch {
    return fallback;
  }
}

function emit(event: Record<string, unknown>) {
  process.stdout.write(`${EVENT_PREFIX}${JSON.stringify({ v: 2, ts: Date.now(), ...event })}\n`);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function toJson(value: unknown): unknown {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value));
}

function log(level: "info" | "warn" | "error", message: string, data?: unknown) {
  emit({ kind: "log", level, message: String(message ?? ""), ...(data === undefined ? {} : { data: toJson(data) }) });
}

let outputWritten = false;

const agenthands = {
  ...agenthandsCore,
  run: loadRun(),

  output(value: unknown) {
    const json = JSON.stringify(value === undefined ? null : value);
    if (json.length > MAX_OUTPUT_BYTES) throw new AgenthandsError(`output is ${json.length} bytes; the limit is ${MAX_OUTPUT_BYTES}. Store large data in a datatable and output a summary.`);
    outputWritten = true;
    emit({ kind: "output", value: JSON.parse(json) });
  },

  get hasOutput() {
    return outputWritten;
  },

  log: {
    info(message: string, data?: unknown) {
      log("info", message, data);
    },
    warn(message: string, data?: unknown) {
      log("warn", message, data);
    },
    error(message: string, data?: unknown) {
      log("error", message, data);
    },
  },

  async step<T>(name: string, fn: () => T | Promise<T>, opts: StepOptions = {}): Promise<T> {
    const label = String(name ?? "step").trim() || "step";
    const retries = Math.min(MAX_STEP_RETRIES, Math.max(0, Math.floor(opts.retries ?? 0)));
    const baseBackoff = Math.max(0, opts.backoffMs ?? DEFAULT_STEP_BACKOFF_MS);
    const startedAt = Date.now();
    emit({ kind: "step", name: label, phase: "start", ts: startedAt });
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await fn();
        emit({ kind: "step", name: label, phase: "end", ok: true, startTs: startedAt, duration: Date.now() - startedAt, attempts: attempt });
        return result;
      } catch (err) {
        if (attempt > retries) {
          emit({ kind: "step", name: label, phase: "end", ok: false, startTs: startedAt, duration: Date.now() - startedAt, attempts: attempt, error: errorMessage(err) });
          throw err;
        }
        const wait = Math.min(MAX_STEP_BACKOFF_MS, baseBackoff * 2 ** (attempt - 1));
        log("warn", `${label} failed (try ${attempt} of ${retries + 1}): ${errorMessage(err)}. Retrying in ${wait}ms`);
        await Bun.sleep(wait);
      }
    }
  },
};

export default agenthands;
