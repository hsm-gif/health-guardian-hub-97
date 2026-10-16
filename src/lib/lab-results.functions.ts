import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { evaluateResult, loadEvalContext } from "./lab/evaluate";
import { raiseCriticalAlerts } from "./lab/critical.server";

// Results of a sample for the lab (docs/LABORATOIRE-PLAN.md, L7). Every read
// and write goes through the caller's own client: row-level security keeps
// the lab to its own samples and patients' identity only.

const RESULT_COLUMNS =
  "id,sample_id,analyzer_id,test_id,loinc_code,analyte,value,unit,ref_low,ref_high,ref_text,flag,analyzer_flag,status,observed_at,created_at,comment,critical,delta_failed,delta_change_percent,hold_reasons,autoverified,technical_validated_at,entered_by,referral_id";

export const listResultsBySample = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ sampleId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: sample } = await supabase
      .from("lab_samples")
      .select("id,patient_id,clinic_id")
      .eq("id", data.sampleId)
      .maybeSingle();
    if (!sample) throw new Error("lab_err_sample_not_found");
    const { data: rows, error } = await supabase
      .from("lab_results")
      .select(RESULT_COLUMNS)
      .eq("sample_id", data.sampleId)
      // Results superseded by a rerun of the analyzer stay out of the list.
      .neq("status", "cancelled")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);

    // Previous validated results of the same patient in this lab (antériorités).
    const history: Record<string, { value: string; at: string }[]> = {};
    if (sample.patient_id && sample.clinic_id) {
      const { data: others } = await supabase
        .from("lab_samples")
        .select("id")
        .eq("patient_id", sample.patient_id)
        .eq("clinic_id", sample.clinic_id)
        .neq("id", sample.id);
      const ids = (others ?? []).map((s) => s.id);
      if (ids.length) {
        const { data: prev } = await supabase
          .from("lab_results")
          .select("test_id,value,observed_at,created_at")
          .in("sample_id", ids)
          .eq("status", "final")
          .not("test_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(300);
        for (const p of prev ?? []) {
          const list = (history[p.test_id!] ??= []);
          if (list.length < 3) list.push({ value: p.value, at: p.observed_at ?? p.created_at });
        }
      }
    }
    const [{ data: alerts }, { data: tests }, { data: requested }, { data: referrals }] =
      await Promise.all([
        supabase
          .from("lab_critical_alerts")
          .select(
            "id,analyte,value,unit,flag,doctor_notified_at,called_at,called_to,call_note,created_at",
          )
          .eq("sample_id", data.sampleId)
          .order("created_at", { ascending: true }),
        sample.clinic_id
          ? supabase
              .from("lab_tests")
              .select("id,code,name_fr,name_ar,name_en,unit,section,position,result_type,choices")
              .eq("clinic_id", sample.clinic_id)
              .eq("active", true)
              .order("code")
          : Promise.resolve({ data: [] }),
        supabase.from("lab_sample_tests").select("test_id").eq("sample_id", data.sampleId),
        supabase
          .from("lab_referrals")
          .select("id,partner_name,status,test_ids")
          .eq("sample_id", data.sampleId)
          .neq("status", "cancelled"),
      ]);
    return {
      results: rows ?? [],
      history,
      alerts: alerts ?? [],
      tests: tests ?? [],
      requested: (requested ?? []).map((r) => r.test_id),
      referrals: referrals ?? [],
    };
  });

const entrySchema = z.object({
  sampleId: z.string().uuid(),
  entries: z
    .array(
      z.object({
        testId: z.string().uuid(),
        // Long enough for a smear or a stool examination written in full.
        value: z.string().trim().min(1).max(2000),
        comment: z.string().trim().max(500).optional().nullable(),
      }),
    )
    .min(1)
    .max(300),
});

/**
 * Manual entry of results (tests without an analyzer, or a subcontracted
 * result). Flags, critical values and delta check are computed like for an
 * analyzer; a manual result always waits for technical validation.
 */
export const enterResults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => entrySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: sample } = await supabase
      .from("lab_samples")
      .select("id,patient_id,clinic_id,status")
      .eq("id", data.sampleId)
      .maybeSingle();
    if (!sample || !sample.clinic_id) throw new Error("lab_err_sample_not_found");
    const ctx = await loadEvalContext(supabase, sample, "lab_patients");
    const { data: tests } = await supabase
      .from("lab_tests")
      .select("id,code,name_fr,loinc_code,unit,ref_low,ref_high,ref_text")
      .eq("clinic_id", sample.clinic_id)
      .in(
        "id",
        data.entries.map((e) => e.testId),
      );
    const byId = new Map((tests ?? []).map((t) => [t.id, t]));
    // A result of a test sent to a partner lab is tied to that referral (L9).
    const { data: referrals } = await supabase
      .from("lab_referrals")
      .select("id,test_ids")
      .eq("sample_id", sample.id)
      .in("status", ["sent", "received"]);
    const referralOf = new Map<string, string>();
    for (const r of referrals ?? []) for (const id of r.test_ids) referralOf.set(id, r.id);
    const now = new Date();
    const rows = data.entries.map((e) => {
      const t = byId.get(e.testId);
      if (!t) throw new Error("lab_err_not_allowed");
      return {
        sample_id: sample.id,
        test_id: t.id,
        loinc_code: t.loinc_code,
        analyte: t.name_fr,
        value: e.value,
        unit: t.unit,
        ref_low: t.ref_low,
        ref_high: t.ref_high,
        ref_text: t.ref_text,
        comment: e.comment || null,
        referral_id: referralOf.get(t.id) ?? null,
        entered_by: userId,
        observed_at: now.toISOString(),
        status: "preliminary",
        ...evaluateResult(
          { testId: t.id, value: e.value, analyzerFlag: null, fromAnalyzer: false },
          ctx,
          now,
        ),
      };
    });
    // A new value replaces the previous unsigned one of the same test.
    for (const r of rows) {
      await supabase
        .from("lab_results")
        .update({ status: "cancelled" })
        .eq("sample_id", sample.id)
        .eq("test_id", r.test_id)
        .eq("status", "preliminary");
    }
    const { data: inserted, error } = await supabase
      .from("lab_results")
      .insert(rows)
      .select("id,analyte,value,unit,flag,critical");
    if (error) throw new Error(/lab_err_\w+/.exec(error.message)?.[0] ?? "lab_err_not_allowed");
    await supabase
      .from("lab_sample_tests")
      .update({ status: "resulted" })
      .eq("sample_id", sample.id)
      .in(
        "test_id",
        rows.map((r) => r.test_id),
      );
    if (["collected", "received", "in_progress"].includes(sample.status)) {
      await supabase.from("lab_samples").update({ status: "analyzed" }).eq("id", sample.id);
    }
    const critical = (inserted ?? []).filter((r) => r.critical);
    await raiseCriticalAlerts(
      critical.map((r) => ({
        sampleId: sample.id,
        clinicId: sample.clinic_id!,
        patientId: sample.patient_id,
        resultId: r.id,
        analyte: r.analyte,
        value: r.value,
        unit: r.unit,
        flag: r.flag ?? "",
      })),
    );
    return { stored: rows.length, critical: critical.length };
  });

export const technicalValidate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        sampleId: z.string().uuid(),
        resultIds: z.array(z.string().uuid()).max(100).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: n, error } = await context.supabase.rpc("technical_validate_results", {
      _sample_id: data.sampleId,
      _result_ids: data.resultIds ?? null,
    });
    if (error) throw new Error(/lab_err_\w+/.exec(error.message)?.[0] ?? "lab_err_not_allowed");
    return { validated: n ?? 0 };
  });

export const correctResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        value: z.string().min(1).max(200),
        flag: z.string().max(10).nullable().optional(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // A signed result is refused by the database (lab_err_result_locked);
    // the previous value is kept in lab_result_history with the reason, and
    // the technical validation starts again.
    const { error } = await supabase
      .from("lab_results")
      .update({
        value: data.value,
        flag: data.flag ?? null,
        status: "corrected",
        correction_reason: data.reason,
      })
      .eq("id", data.id);
    if (error) throw new Error(/lab_err_\w+/.exec(error.message)?.[0] ?? error.message);
    return { ok: true };
  });
