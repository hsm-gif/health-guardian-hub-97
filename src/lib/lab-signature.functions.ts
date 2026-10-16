import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { smsText } from "@/lib/sms/messages.server";
import { recipientLanguage } from "@/lib/sms/send";
import {
  canonicalHash,
  generateAccessToken,
  generatePin,
  hashPin,
} from "./lab-analyzer-auth.server";
import { loadMicroReport } from "./lab/micro";

const signSchema = z.object({
  sampleId: z.string().uuid(),
  password: z.string().min(6).max(200),
  cpsCardSerial: z.string().max(64).optional().nullable(),
});

const revokeSchema = z.object({
  sampleId: z.string().uuid(),
  reason: z.string().min(3).max(500),
});

export const signSampleResults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => signSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId, claims, supabase } = context;

    // Verify lab_biologist role
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "lab_biologist")
      .maybeSingle();
    if (!roleRow) throw new Error("lab_err_biologist_only");

    // Re-auth with password
    const email = (claims as { email?: string }).email;
    if (!email) throw new Error("lab_err_reauth_unavailable");
    const reauth = createClient<Database>(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error: reauthErr } = await reauth.auth.signInWithPassword({
      email,
      password: data.password,
    });
    if (reauthErr) throw new Error("lab_err_wrong_password");

    // Load the sample with the biologist's own rights: only a sample of their
    // lab is visible (row-level security), never one of another lab.
    const { data: sample } = await supabase
      .from("lab_samples")
      .select("id,patient_id,patient_name,test_type,collected_at,clinic_id")
      .eq("id", data.sampleId)
      .maybeSingle();
    if (!sample) throw new Error("lab_err_sample_not_found");

    const { data: results } = await supabaseAdmin
      .from("lab_results")
      .select("loinc_code,analyte,value,unit,flag,technical_validated_at")
      .eq("sample_id", data.sampleId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: true });
    // Microbiology report (L9): signed with the results, once the culture is read.
    const micro = await loadMicroReport(supabaseAdmin, data.sampleId);
    if (micro && micro.report.culture_status === "pending")
      throw new Error("lab_err_micro_pending");
    // Biological validation comes after the technical one (L7).
    if (!results?.length && !micro) throw new Error("lab_err_nothing_to_sign");
    if ((results ?? []).some((r) => !r.technical_validated_at))
      throw new Error("lab_err_not_validated");

    const signedAt = new Date().toISOString();
    const hash = await canonicalHash({
      sample_id: sample.id,
      biologist_id: userId,
      signed_at: signedAt,
      results: (results ?? []).map(({ technical_validated_at: _v, ...r }) => r),
      ...(micro ? { micro } : {}),
    });

    const { error: sigErr } = await supabaseAdmin.from("lab_signatures").insert({
      sample_id: sample.id,
      biologist_id: userId,
      signed_at: signedAt,
      signature_hash: hash,
      cps_card_serial: data.cpsCardSerial ?? null,
    });
    if (sigErr) throw new Error(sigErr.message);

    // Promote results to "final" (corrections keep their history).
    await supabaseAdmin
      .from("lab_results")
      .update({ status: "final" })
      .eq("sample_id", sample.id)
      .in("status", ["preliminary", "corrected"]);

    // Update sample
    await supabaseAdmin
      .from("lab_samples")
      .update({
        status: "validated",
        validated_by: userId,
        validated_at: signedAt,
      })
      .eq("id", sample.id);

    // Generate PIN + access token
    const pin = generatePin();
    const token = generateAccessToken();
    const pinHash = await hashPin(pin, token);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await supabaseAdmin.from("lab_result_access").insert({
      sample_id: sample.id,
      access_token: token,
      pin_hash: pinHash,
      expires_at: expiresAt,
    });

    // Queue SMS to the patient
    let phone: string | null = null;
    if (sample.patient_id) {
      const { data: pat } = await supabaseAdmin
        .from("patients")
        .select("phone")
        .eq("id", sample.patient_id)
        .maybeSingle();
      phone = pat?.phone ?? null;
    }

    if (phone && sample.clinic_id) {
      const baseUrl = (
        process.env.PUBLIC_SITE_URL ??
        process.env.PUBLIC_APP_URL ??
        "https://app.lovable.app"
      ).replace(/\/$/, "");
      // In the patient's language (profiles.ui_language), French by default.
      const lang = await recipientLanguage(supabaseAdmin, { patientId: sample.patient_id });
      const body = smsText(lang, "sms_lab_results", { url: `${baseUrl}/r/${token}`, pin });
      await supabaseAdmin.from("sms_messages").insert({
        clinic_id: sample.clinic_id,
        to_phone: phone,
        to_name: sample.patient_name,
        body,
        kind: "lab_result",
        related_type: "lab_sample",
        related_id: sample.id,
        status: "queued",
        created_by: userId,
      });
    }

    return {
      ok: true,
      hash,
      token,
      // PIN is returned ONCE so staff can communicate it manually if SMS fails
      pin,
      smsQueued: Boolean(phone),
    };
  });

export const revokeSignature = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => revokeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;
    const { data: sig } = await supabase
      .from("lab_signatures")
      .select("id")
      .eq("sample_id", data.sampleId)
      .is("revoked_at", null)
      .maybeSingle();
    if (!sig) throw new Error("lab_err_no_active_signature");
    const { error } = await supabase
      .from("lab_signatures")
      .update({
        revoked_at: new Date().toISOString(),
        revoke_reason: data.reason,
      })
      .eq("id", sig.id);
    if (error) throw new Error(error.message);

    await supabaseAdmin
      .from("lab_samples")
      .update({
        status: "analyzed",
        validated_by: null,
        validated_at: null,
      })
      .eq("id", data.sampleId);

    // Revoke PIN access too
    await supabaseAdmin
      .from("lab_result_access")
      .update({ revoked_at: new Date().toISOString() })
      .eq("sample_id", data.sampleId)
      .is("revoked_at", null);

    return { ok: true, by: userId };
  });

export const getSignature = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ sampleId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: sig } = await supabase
      .from("lab_signatures")
      .select("id,biologist_id,signed_at,signature_hash,revoked_at,revoke_reason")
      .eq("sample_id", data.sampleId)
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return { signature: sig };
  });
