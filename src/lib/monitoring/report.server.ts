// Stores an error report (src/lib/monitoring/scrub.ts) in error_events, with
// the service key. Never throws: supervision must not break a request.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildErrorReport, scrubRoute, type ErrorReport } from "./scrub";
import { log } from "../log";

export async function storeErrorReport(report: ErrorReport, userId?: string | null) {
  try {
    await supabaseAdmin.from("error_events").insert({
      source: report.source,
      route: report.route,
      message: report.message,
      stack: report.stack,
      fingerprint: report.fingerprint,
      user_id: userId ?? null,
    });
  } catch (e) {
    log.error("error_report_not_stored", e);
  }
}

/** A server error, cleaned and stored (also printed to the server log). */
export async function recordServerError(error: unknown, route?: string | null) {
  log.error("server_error", error, { route: scrubRoute(route) });
  await storeErrorReport(buildErrorReport("server", error, route));
}
