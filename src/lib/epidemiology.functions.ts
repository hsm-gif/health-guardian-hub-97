import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertPlatformAdmin } from "@/lib/authz.server";

// Epidemiology (/admin/epidemiology): aggregates of every diagnosis, alert
// rules and reports to the authorities, for the platform admin only. The
// reference lists (diseases, medications) stay open to signed-in accounts.

const rangeSchema = z.object({
  from: z.string(),
  to: z.string(),
});

export const getEpiKpis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { from: string; to: string }) => rangeSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const from = new Date(data.from);
    const to = new Date(data.to);
    const periodMs = to.getTime() - from.getTime();
    const prevFrom = new Date(from.getTime() - periodMs);

    const [{ count: current }, { count: previous }, top, alerts] = await Promise.all([
      supabaseAdmin
        .from("diagnoses")
        .select("id", { count: "exact", head: true })
        .gte("created_at", from.toISOString())
        .lt("created_at", to.toISOString()),
      supabaseAdmin
        .from("diagnoses")
        .select("id", { count: "exact", head: true })
        .gte("created_at", prevFrom.toISOString())
        .lt("created_at", from.toISOString()),
      supabaseAdmin.rpc("epi_top_medications", {
        _from: from.toISOString(),
        _to: to.toISOString(),
        _limit: 1,
      }),
      supabaseAdmin
        .from("epi_alerts")
        .select("id", { count: "exact", head: true })
        .eq("status", "open"),
    ]);

    const topMed = (top.data?.[0] as any) ?? null;
    return {
      totalDiagnoses: current ?? 0,
      previousDiagnoses: previous ?? 0,
      topMedication: topMed
        ? { name: topMed.brand_name || topMed.generic_name, count: Number(topMed.case_count) }
        : null,
      openAlerts: alerts.count ?? 0,
    };
  });

export const getDemographicBreakdown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { from: string; to: string }) => rangeSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: rows, error } = await supabaseAdmin.rpc("epi_diagnoses_by_demographic", {
      _from: data.from,
      _to: data.to,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getTopMedications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { from: string; to: string }) => rangeSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: rows, error } = await supabaseAdmin.rpc("epi_top_medications", {
      _from: data.from,
      _to: data.to,
      _limit: 5,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getSeasonalTrend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { diseaseId: string; weeks?: number }) =>
    z
      .object({ diseaseId: z.string().uuid(), weeks: z.number().int().min(4).max(52).optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: rows, error } = await supabaseAdmin.rpc("epi_seasonal_trend", {
      _disease_id: data.diseaseId,
      _weeks: data.weeks ?? 12,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getTreatmentFailures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { windowDays?: number }) =>
    z.object({ windowDays: z.number().int().min(1).max(90).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: rows, error } = await supabaseAdmin.rpc("epi_treatment_failure", {
      _window_days: data.windowDays ?? 14,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listStandardDiseases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { data, error } = await supabaseAdmin
      .from("standard_diseases")
      .select("id, icd10_code, name_fr, name_ar, category, is_notifiable")
      .eq("active", true)
      .order("name_fr");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listStandardMedications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { data, error } = await supabaseAdmin
      .from("standard_medications")
      .select("id, code, generic_name, brand_name, atc_class, form, strength")
      .eq("active", true)
      .order("generic_name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("epi_alerts")
      .select("*, disease:standard_diseases(name_fr, icd10_code)")
      .order("detected_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const acknowledgeAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("epi_alerts")
      .update({ status: "acknowledged" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const generateAuthorityReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: alert, error } = await supabaseAdmin
      .from("epi_alerts")
      .select("*, disease:standard_diseases(name_fr, icd10_code, is_notifiable)")
      .eq("id", data.id)
      .single();
    if (error || !alert) throw new Error(error?.message ?? "Alert not found");

    const payload = {
      report_id: alert.id,
      generated_at: new Date().toISOString(),
      disease: (alert as any).disease,
      detected_at: alert.detected_at,
      case_count: alert.case_count,
      baseline: alert.baseline,
      pct_change: alert.pct_change,
      demographic: alert.demographic,
    };
    const { error: updErr } = await supabaseAdmin
      .from("epi_alerts")
      .update({
        status: "reported",
        reported_at: new Date().toISOString(),
        report_payload: payload,
      })
      .eq("id", data.id);
    if (updErr) throw new Error(updErr.message);
    return payload;
  });

export const listAlertRules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("epi_alert_rules")
      .select("*, disease:standard_diseases(name_fr, icd10_code)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const ruleSchema = z.object({
  id: z.string().uuid().optional(),
  disease_id: z.string().uuid(),
  window_days: z.number().int().min(1).max(365),
  min_cases: z.number().int().min(1),
  pct_spike: z.number().min(0).max(1000),
  scope: z.enum(["clinic", "region", "national"]),
  notify_authority: z.boolean(),
  active: z.boolean(),
});

export const upsertAlertRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ruleSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const row = { ...data, created_by: context.userId };
    const { error } = await supabaseAdmin.from("epi_alert_rules").upsert(row);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAlertRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { error } = await supabaseAdmin.from("epi_alert_rules").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const runAnomalyScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context.userId);
    const { data, error } = await supabaseAdmin.rpc("epi_detect_anomalies");
    if (error) throw new Error(error.message);
    return { newAlerts: (data as unknown as number) ?? 0 };
  });
