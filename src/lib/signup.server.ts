// Public sign-ups (patients, pharmacists, suppliers), docs/PLAN-PERFECTIONNEMENT.md
// P1 / S3: the address is confirmed by e-mail before the first sign-in, the
// requests are rate-limited, and an address already in use is not revealed.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enforceRateLimits, ipLimit } from "@/lib/rate-limit.server";
import { log } from "@/lib/log";

/**
 * Creates an unconfirmed account and sends the confirmation e-mail. Returns
 * its id, or null when the address is already in use: the caller then does
 * nothing more and answers exactly as for a new account.
 */
export async function createSelfSignupUser(
  email: string,
  password: string,
  metadata: Record<string, unknown>,
): Promise<string | null> {
  const address = email.trim().toLowerCase();
  await enforceRateLimits([
    ...ipLimit("signup", 3_600, 5),
    { bucket: `signup:email:${address}`, windowSeconds: 86_400, max: 3 },
  ]);

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: address,
    password,
    email_confirm: false,
    user_metadata: metadata,
  });
  if (error || !data.user) {
    if (
      error?.code === "email_exists" ||
      /already (been )?registered/i.test(error?.message ?? "")
    ) {
      return null;
    }
    throw new Error(error?.code === "weak_password" ? "password_too_short" : "signup_err_failed");
  }

  const site = (process.env.PUBLIC_SITE_URL ?? "http://localhost:8080").replace(/\/$/, "");
  const { error: mailErr } = await supabaseAdmin.auth.resend({
    type: "signup",
    email: address,
    options: { emailRedirectTo: `${site}/login` },
  });
  if (mailErr) log.warn("signup_confirmation_not_sent", { reason: mailErr.message });
  return data.user.id;
}
