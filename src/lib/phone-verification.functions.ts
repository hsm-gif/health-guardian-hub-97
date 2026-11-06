// Phone verification by SMS code before any patient record is linked to an
// account (docs/PLAN-PERFECTIONNEMENT.md, P1 / S10; migration
// 20261106130000_phone_verification.sql). Records created by a doctor carry
// the patient's phone; only the account that proves it owns that number by
// entering the code sent to it receives them.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getSmsProvider, normalizeDzPhone } from "@/lib/sms/provider";
import { recipientLanguage } from "@/lib/sms/send";
import { smsText } from "@/lib/sms/messages.server";
import { enforceRateLimits, ipLimit } from "@/lib/rate-limit.server";
import {
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  hashPhoneCode,
  newPhoneCode,
} from "@/lib/phone-verification";
import { linkRecordsToVerifiedPhone } from "@/lib/phone-link.server";

// A thrown Error reaches the browser as a rejected call with this message key
// (a thrown Response is returned as a normal result).
const fail = (key: string) => new Error(key);

/** Sends a 6-digit code to the phone of the profile. */
export const requestPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const uid = context.userId;
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("phone")
      .eq("id", uid)
      .maybeSingle();
    const phone = normalizeDzPhone(profile?.phone ?? "");
    if (!phone) throw fail("phone_err_invalid");

    await enforceRateLimits([
      { bucket: `phone-code:user:${uid}`, windowSeconds: 600, max: 3 },
      { bucket: `phone-code:phone:${phone}`, windowSeconds: 86_400, max: 5 },
      ...ipLimit("phone-code", 3_600, 10),
    ]);

    const provider = getSmsProvider();
    const simulated = provider.name === "log";
    // Without an SMS gateway in production nobody could prove a number: refuse
    // rather than verify blindly.
    if (simulated && process.env.NODE_ENV === "production") throw fail("phone_err_sms_unavailable");

    const code = newPhoneCode();
    const { error } = await supabaseAdmin.from("phone_verification_codes").upsert({
      user_id: uid,
      phone,
      code_hash: await hashPhoneCode(uid, phone, code),
      attempts: 0,
      expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString(),
      created_at: new Date().toISOString(),
    });
    if (error) throw fail(error.message);

    // The code is never written to sms_messages: it is a secret.
    const lang = await recipientLanguage(supabaseAdmin, { userId: uid });
    const result = await provider.send({
      to: phone,
      body: smsText(lang, "sms_phone_code", { code, minutes: CODE_TTL_MINUTES }),
    });
    if (result.status === "failed") throw fail("phone_err_sms_failed");

    // Local development only (no gateway): the code is shown on screen.
    return {
      sentTo: `${phone.slice(0, 6)}••••${phone.slice(-2)}`,
      devCode: simulated ? code : null,
    };
  });

/** Checks the code; on success the number is verified and the records are linked. */
export const verifyPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const uid = context.userId;
    await enforceRateLimits([
      { bucket: `phone-verify:user:${uid}`, windowSeconds: 3_600, max: 10 },
    ]);

    const { data: row } = await supabaseAdmin
      .from("phone_verification_codes")
      .select("phone,code_hash,attempts,expires_at")
      .eq("user_id", uid)
      .maybeSingle();
    if (!row || new Date(row.expires_at).getTime() < Date.now()) throw fail("phone_err_expired");
    if (row.attempts >= MAX_CODE_ATTEMPTS) throw fail("phone_err_too_many");

    if ((await hashPhoneCode(uid, row.phone, data.code)) !== row.code_hash) {
      await supabaseAdmin
        .from("phone_verification_codes")
        .update({ attempts: row.attempts + 1 })
        .eq("user_id", uid);
      throw fail("phone_err_code");
    }

    await supabaseAdmin
      .from("profiles")
      .update({ phone_verified: row.phone, phone_verified_at: new Date().toISOString() })
      .eq("id", uid);
    await supabaseAdmin.from("phone_verification_codes").delete().eq("user_id", uid);
    return linkRecordsToVerifiedPhone(uid);
  });
