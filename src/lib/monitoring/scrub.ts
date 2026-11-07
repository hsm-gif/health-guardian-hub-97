// Error reports without personal or medical data (docs/PLAN-PERFECTIONNEMENT.md,
// P3 / E1). Reports stay on the platform (table error_events, read by the
// platform admin only), and are cleaned before they are stored: direct
// identifiers removed, record ids hidden, the query string dropped, length
// capped. Pure, shared by the browser and the server, unit-tested.
import { redactPII } from "../pii-redact";

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// Access tokens of shared links (/r/<token>, /dossier/<token>, /g/<token>…).
const TOKEN_SEGMENT = /\/(r|j|g|dossier|rfq|shop|p|u)\/[^/?#]+/g;
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g;

export const MAX_MESSAGE = 500;
export const MAX_STACK = 4_000;

/** Path of a page, without query string, record ids nor link tokens. */
export function scrubRoute(route: string | null | undefined): string {
  if (!route) return "";
  let path = route;
  try {
    path = new URL(route, "http://x").pathname;
  } catch {
    path = route.split(/[?#]/)[0];
  }
  return path.replace(UUID, ":id").replace(TOKEN_SEGMENT, "/$1/:token").slice(0, 200);
}

/** Error text without e-mails, phone numbers, long identifiers, ids or tokens. */
export function scrubText(text: string | null | undefined, max: number): string {
  // Ids and tokens first: their digits would otherwise read as identifiers.
  return redactPII((text ?? "").replace(UUID, ":id").replace(JWT, "[jeton]")).slice(0, max);
}

/** Same error, same fingerprint: first message line, without numbers, and the page. */
export function errorFingerprint(source: string, message: string, route: string): string {
  const firstLine = message.split("\n")[0].replace(/\d+/g, "#").slice(0, 160);
  return `${source}|${route}|${firstLine}`;
}

export type ErrorReport = {
  source: "client" | "server";
  route: string;
  message: string;
  stack: string | null;
  fingerprint: string;
};

export function buildErrorReport(
  source: "client" | "server",
  error: unknown,
  route?: string | null,
): ErrorReport {
  const raw =
    error instanceof Error
      ? { message: `${error.name}: ${error.message}`, stack: error.stack ?? null }
      : { message: String(error), stack: null };
  const cleanRoute = scrubRoute(route);
  const message = scrubText(raw.message, MAX_MESSAGE) || "(sans message)";
  return {
    source,
    route: cleanRoute,
    message,
    stack: raw.stack ? scrubText(raw.stack, MAX_STACK) : null,
    fingerprint: errorFingerprint(source, message, cleanRoute),
  };
}
