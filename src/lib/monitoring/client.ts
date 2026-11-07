// Browser side of the supervision (docs/PLAN-PERFECTIONNEMENT.md, P3 / E1):
// uncaught errors and the errors shown by the routes' error screen are sent
// to /api/public/client-errors, already cleaned (scrub.ts); at most 10 per
// page load, each message once.
import { buildErrorReport } from "./scrub";

const MAX_PER_PAGE = 10;
const sent = new Set<string>();
let installed = false;

export function reportClientError(error: unknown) {
  if (typeof window === "undefined" || sent.size >= MAX_PER_PAGE) return;
  const report = buildErrorReport("client", error, window.location.pathname);
  if (sent.has(report.fingerprint)) return;
  sent.add(report.fingerprint);
  const body = JSON.stringify({
    message: report.message,
    stack: report.stack ?? undefined,
    route: report.route,
  });
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.("/api/public/client-errors", blob)) return;
    void fetch("/api/public/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* supervision never breaks the page */
  }
}

/** Uncaught errors and rejected promises of the page. Called once by the root route. */
export function installClientErrorReporting() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => reportClientError(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => reportClientError(e.reason));
}
