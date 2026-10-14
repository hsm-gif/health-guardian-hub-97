// Guards the cron endpoints (/api/public/hooks/*). pg_cron sends the shared
// secret stored in Supabase Vault (public.cron_hook_headers(), migration
// 20261014190000_cron_hook_secret.sql); the server compares it with CRON_SECRET.
import { createHash, timingSafeEqual } from "crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/**
 * Returns null when the request may run, or the 401 response to send.
 * While CRON_SECRET is not configured (transition), requests are accepted
 * with a warning so the reminders keep running during deployment.
 */
export function checkCronAuth(
  request: Request,
  secret: string | undefined = process.env.CRON_SECRET,
): Response | null {
  if (!secret) {
    console.warn("CRON_SECRET non configuré : endpoint cron accessible sans secret.");
    return null;
  }
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const given = request.headers.get("x-cron-secret") ?? bearer ?? "";
  // Compare fixed-length digests so neither the length nor the content leaks.
  return given && timingSafeEqual(digest(given), digest(secret))
    ? null
    : new Response("Unauthorized", { status: 401 });
}
