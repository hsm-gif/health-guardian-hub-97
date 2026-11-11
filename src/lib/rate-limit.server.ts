// Rate limit shared by the public entry points (docs/PLAN-PERFECTIONNEMENT.md,
// P1 / S4, S5), counted in the database (migration 20261106120000_rate_limits).
import { getRequestHeader } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { log } from "@/lib/log";

/** Client address as seen by Cloudflare or the reverse proxy; null when unknown (local). */
export function requestIp(): string | null {
  const raw =
    getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0];
  return raw?.trim() || null;
}

/** A per-address limit, or none when the address is unknown (never one shared bucket). */
export function ipLimit(prefix: string, windowSeconds: number, max: number) {
  const ip = requestIp();
  return ip ? [{ bucket: `${prefix}:ip:${ip}`, windowSeconds, max }] : [];
}

/**
 * Counts one hit in `bucket` and tells whether it stays within `max` hits per
 * `windowSeconds`. Fails open: if the counter cannot be reached, the request
 * goes through rather than blocking every user.
 */
export async function rateLimit(
  bucket: string,
  windowSeconds: number,
  max: number,
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    _bucket: bucket.slice(0, 200),
    _window_seconds: windowSeconds,
    _max: max,
  });
  if (error) {
    log.warn("rate_limit_unavailable", { bucket, reason: error.message });
    return true;
  }
  return data !== false;
}

/** Message key thrown when a limit is reached; translated by the calling page. */
export const RATE_LIMITED = "err_rate_limited";

/** Throws an Error(RATE_LIMITED) as soon as one of the limits is exceeded. */
export async function enforceRateLimits(
  limits: { bucket: string; windowSeconds: number; max: number }[],
): Promise<void> {
  for (const l of limits) {
    if (!(await rateLimit(l.bucket, l.windowSeconds, l.max))) {
      throw new Error(RATE_LIMITED);
    }
  }
}

/**
 * For the public API routes: a 429 response when the caller's address went
 * over `max` requests per `windowSeconds`, null otherwise.
 */
export async function ipRateLimitResponse(
  prefix: string,
  windowSeconds: number,
  max: number,
  headers: Record<string, string> = {},
): Promise<Response | null> {
  for (const l of ipLimit(prefix, windowSeconds, max)) {
    if (!(await rateLimit(l.bucket, l.windowSeconds, l.max))) {
      return new Response(JSON.stringify({ error: RATE_LIMITED }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(windowSeconds),
          ...headers,
        },
      });
    }
  }
  return null;
}
