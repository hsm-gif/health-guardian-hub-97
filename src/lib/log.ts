// Structured log (docs/PLAN-PERFECTIONNEMENT.md, P5 / Q6): one JSON line per
// event (level, event name, time, fields), text cleaned of personal data by
// the same scrubber as the error reports (src/lib/monitoring/scrub.ts). Never
// log a patient name, a result or a message body in a field: ids and counts.
import { scrubText } from "./monitoring/scrub";

type Level = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;

function describe(error: unknown): string {
  return scrubText(error instanceof Error ? `${error.name}: ${error.message}` : String(error), 500);
}

/** One log line, as written (exported for the tests). */
export function logLine(level: Level, event: string, fields: LogFields = {}, error?: unknown) {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    clean[k] = typeof v === "string" ? scrubText(v, 300) : v;
  }
  return JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    ...clean,
    ...(error === undefined ? {} : { error: describe(error) }),
  });
}

export const log = {
  info: (event: string, fields?: LogFields) => console.info(logLine("info", event, fields)),
  warn: (event: string, fields?: LogFields) => console.warn(logLine("warn", event, fields)),
  error: (event: string, error?: unknown, fields?: LogFields) =>
    console.error(logLine("error", event, fields, error)),
};
