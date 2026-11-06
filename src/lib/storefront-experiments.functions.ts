import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertOwner(storefrontId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("storefronts")
    .select("id")
    .eq("id", storefrontId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (!data) throw new Error("err_forbidden");
}

export const listExperiments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ storefrontId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(data.storefrontId, context.userId);
    const { data: exps } = await supabaseAdmin
      .from("storefront_experiments")
      .select("*, variants:storefront_experiment_variants(*)")
      .eq("storefront_id", data.storefrontId)
      .order("created_at", { ascending: false });
    return { experiments: exps ?? [] };
  });

const VariantSchema = z.object({
  key: z.string().min(1).max(8),
  is_control: z.boolean().default(false),
  overrides: z.record(z.string(), z.unknown()).default({}),
  traffic_weight: z.number().int().min(1).max(100).default(50),
});

export const createExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        storefrontId: z.string().uuid(),
        name: z.string().min(2).max(120),
        hypothesis: z.string().max(500).optional(),
        variants: z.array(VariantSchema).min(2).max(4),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(data.storefrontId, context.userId);
    const { data: exp, error } = await supabaseAdmin
      .from("storefront_experiments")
      .insert({
        storefront_id: data.storefrontId,
        name: data.name,
        hypothesis: data.hypothesis ?? null,
        status: "draft",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const { error: vErr } = await supabaseAdmin
      .from("storefront_experiment_variants")
      .insert(data.variants.map((v) => ({ ...v, experiment_id: exp.id })) as never);
    if (vErr) throw new Error(vErr.message);
    return { experiment: exp };
  });

export const setExperimentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        experimentId: z.string().uuid(),
        status: z.enum(["draft", "running", "paused", "ended"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: exp } = await supabaseAdmin
      .from("storefront_experiments")
      .select("storefront_id")
      .eq("id", data.experimentId)
      .maybeSingle();
    if (!exp) throw new Error("err_not_found");
    await assertOwner(exp.storefront_id as string, context.userId);

    const patch: Record<string, unknown> = { status: data.status };
    if (data.status === "running") patch.started_at = new Date().toISOString();
    if (data.status === "ended") patch.ended_at = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from("storefront_experiments")
      .update(patch as never)
      .eq("id", data.experimentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ experimentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: exp } = await supabaseAdmin
      .from("storefront_experiments")
      .select("storefront_id")
      .eq("id", data.experimentId)
      .maybeSingle();
    if (!exp) return { ok: true };
    await assertOwner(exp.storefront_id as string, context.userId);
    await supabaseAdmin.from("storefront_experiments").delete().eq("id", data.experimentId);
    return { ok: true };
  });

// Z-test for conversion-rate difference
function zTest(cA: number, nA: number, cB: number, nB: number) {
  if (nA < 30 || nB < 30) return { p: null as number | null };
  const pA = cA / nA;
  const pB = cB / nB;
  const p = (cA + cB) / (nA + nB);
  const se = Math.sqrt(p * (1 - p) * (1 / nA + 1 / nB));
  if (se === 0) return { p: null };
  const z = (pB - pA) / se;
  // Two-tailed p-value approximation
  const pv = 2 * (1 - normalCdf(Math.abs(z)));
  return { p: pv };
}
function normalCdf(z: number) {
  // Abramowitz & Stegun 7.1.26
  const t = 1 / (1 + 0.2316419 * z);
  const d = 0.3989422804 * Math.exp((-z * z) / 2);
  const prob =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return 1 - prob;
}

export const getExperimentResults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ experimentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: exp } = await supabaseAdmin
      .from("storefront_experiments")
      .select("*, variants:storefront_experiment_variants(*)")
      .eq("id", data.experimentId)
      .maybeSingle();
    if (!exp) throw new Error("err_not_found");
    await assertOwner(exp.storefront_id as string, context.userId);

    type Variant = { id: string; key: string; is_control: boolean };
    const variants = (exp.variants ?? []) as Variant[];

    const since = exp.started_at as string | null;
    if (!since) {
      return {
        experiment: exp,
        results: variants.map((v) => ({
          ...v,
          visitors: 0,
          purchases: 0,
          rate: 0,
          uplift: 0,
          p_value: null as number | null,
        })),
      };
    }

    const { data: events } = await supabaseAdmin
      .from("storefront_events")
      .select("variant_id, event_type, session_id")
      .eq("storefront_id", exp.storefront_id as string)
      .gte("created_at", since)
      .in(
        "variant_id",
        variants.map((v) => v.id),
      )
      .limit(50000);

    const byVar: Record<string, { visitors: Set<string>; purchases: number }> = {};
    for (const v of variants) byVar[v.id] = { visitors: new Set(), purchases: 0 };
    for (const e of events ?? []) {
      const b = byVar[e.variant_id as string];
      if (!b) continue;
      if (e.event_type === "view") b.visitors.add(e.session_id as string);
      else if (e.event_type === "purchase") b.purchases++;
    }

    const control = variants.find((v) => v.is_control) ?? variants[0];
    const cb = byVar[control.id];
    const cN = cb.visitors.size;
    const cC = cb.purchases;
    const cRate = cN > 0 ? cC / cN : 0;

    const results = variants.map((v) => {
      const b = byVar[v.id];
      const n = b.visitors.size;
      const c = b.purchases;
      const rate = n > 0 ? c / n : 0;
      const uplift = cRate > 0 ? (rate - cRate) / cRate : 0;
      const { p } = v.id === control.id ? { p: null } : zTest(cC, cN, c, n);
      return { ...v, visitors: n, purchases: c, rate, uplift, p_value: p };
    });

    return { experiment: exp, results };
  });

export const declareWinner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ experimentId: z.string().uuid(), variantId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: exp } = await supabaseAdmin
      .from("storefront_experiments")
      .select("storefront_id")
      .eq("id", data.experimentId)
      .maybeSingle();
    if (!exp) throw new Error("err_not_found");
    await assertOwner(exp.storefront_id as string, context.userId);
    await supabaseAdmin
      .from("storefront_experiments")
      .update({
        winner_variant_id: data.variantId,
        status: "ended",
        ended_at: new Date().toISOString(),
      } as never)
      .eq("id", data.experimentId);
    return { ok: true };
  });
