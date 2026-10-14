import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";
import { openChargilyCheckout } from "@/lib/chargily-checkout.server";

// ---------- Read ----------
export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;

    const { data: sub } = await supabaseAdmin
      .from("user_subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    const planCode = sub?.plan_code ?? "free";
    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("*")
      .eq("code", planCode)
      .maybeSingle();

    // Current calendar-month counter
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const { data: counter } = await supabaseAdmin
      .from("ai_usage_counters")
      .select("*")
      .eq("user_id", userId)
      .eq("period_start", periodStart)
      .maybeSingle();

    return {
      subscription: sub,
      plan,
      usage: counter ?? {
        text_tokens_used: 0,
        image_count_used: 0,
        video_seconds_used: 0,
        period_start: periodStart,
      },
    };
  });

export const listPlans = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await supabaseAdmin
    .from("subscription_plans")
    .select("*")
    .eq("active", true)
    .order("sort_order", { ascending: true });
  return { plans: data ?? [] };
});

export const listMyPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await supabaseAdmin
      .from("subscription_payments")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    return { payments: data ?? [] };
  });

// ---------- Upgrade request ----------
const UpgradeSchema = z.object({
  planCode: z.string().min(1).max(40),
  paymentMethod: z.enum(["bank_transfer", "on_site"]),
  proofUrl: z.string().url().nullable().optional(),
  notes: z.string().max(500).optional(),
});

export const requestPlanUpgrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => UpgradeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("*")
      .eq("code", data.planCode)
      .eq("active", true)
      .maybeSingle();
    if (!plan) throw new Error("Plan introuvable");
    if (plan.code === "free") throw new Error("Le plan Free est gratuit");

    const { data: pay, error } = await supabaseAdmin
      .from("subscription_payments")
      .insert({
        user_id: context.userId,
        plan_code: plan.code,
        amount_cents: plan.price_cents,
        currency: plan.currency,
        payment_method: data.paymentMethod,
        proof_url: data.proofUrl ?? null,
        notes: data.notes ?? null,
        status: "pending",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { payment: pay };
  });

// ---------- Self-service card payment (Chargily) ----------
// The amount always comes from the plan, never from the client. The Chargily
// webhook settles the payment and extends the subscription (subscription-billing.ts).
export const startPlanCardPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        planCode: z.string().min(1).max(40),
        method: z.enum(["edahabia", "cib"]).default("edahabia"),
        returnUrl: z.string().url().optional(),
        locale: z.enum(["ar", "fr", "en"]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("code, name, price_cents, currency")
      .eq("code", data.planCode)
      .eq("active", true)
      .maybeSingle();
    if (!plan) throw new Error("Plan introuvable");
    if (plan.price_cents <= 0) throw new Error("Le plan Free est gratuit");

    const { data: provider } = await supabaseAdmin
      .from("payment_providers")
      .select("enabled, mode")
      .eq("code", "chargily")
      .maybeSingle();
    if (!provider?.enabled) throw new Error("Le paiement par carte n'est pas encore activé.");

    const { data: pay, error: payErr } = await supabaseAdmin
      .from("subscription_payments")
      .insert({
        user_id: context.userId,
        plan_code: plan.code,
        amount_cents: plan.price_cents,
        currency: plan.currency,
        payment_method: "chargily",
        status: "pending",
      })
      .select("id")
      .single();
    if (payErr) throw new Error(payErr.message);

    const { data: txn, error: txnErr } = await supabaseAdmin
      .from("payment_transactions")
      .insert({
        user_id: context.userId,
        provider_code: "chargily",
        amount_cents: plan.price_cents,
        currency: plan.currency,
        status: "pending",
        payment_method: data.method,
        subscription_payment_id: pay.id,
      })
      .select("id")
      .single();
    if (txnErr) throw new Error(txnErr.message);

    return openChargilyCheckout({
      secretKey: await getProviderSecret("chargily", "secret_key"),
      txnId: txn.id,
      amountCents: plan.price_cents,
      currency: plan.currency,
      live: provider.mode === "live",
      method: data.method,
      returnUrl: data.returnUrl,
      locale: data.locale,
      description: `MediLink — ${plan.name}`,
    });
  });

export const cancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await supabaseAdmin
      .from("user_subscriptions")
      .update({ cancel_at_period_end: true })
      .eq("user_id", context.userId);
    return { ok: true };
  });

// ---------- Admin ----------
async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "platform_admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden");
}

export const adminListPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ status: z.enum(["pending", "approved", "rejected", "all"]).default("pending") })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    let q = supabaseAdmin
      .from("subscription_payments")
      .select("*, profiles!subscription_payments_user_id_fkey(full_name)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows } = await q;
    return { payments: rows ?? [] };
  });

export const adminDecidePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        paymentId: z.string().uuid(),
        decision: z.enum(["approved", "rejected"]),
        months: z.number().int().min(1).max(24).default(1),
        notes: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: pay } = await supabaseAdmin
      .from("subscription_payments")
      .select("*")
      .eq("id", data.paymentId)
      .maybeSingle();
    if (!pay) throw new Error("Paiement introuvable");

    if (data.decision === "rejected") {
      await supabaseAdmin
        .from("subscription_payments")
        .update({
          status: "rejected",
          reviewed_by: context.userId,
          reviewed_at: new Date().toISOString(),
          notes: data.notes ?? null,
        })
        .eq("id", data.paymentId);
      return { ok: true };
    }

    // Approved: extend or set subscription
    const start = new Date();
    const end = new Date(start.getTime() + data.months * 30 * 86400000);

    await supabaseAdmin.from("user_subscriptions").upsert(
      {
        user_id: pay.user_id,
        plan_code: pay.plan_code,
        status: "active",
        current_period_start: start.toISOString(),
        current_period_end: end.toISOString(),
        cancel_at_period_end: false,
        payment_method: pay.payment_method,
        last_payment_proof_url: pay.proof_url,
      },
      { onConflict: "user_id" },
    );

    await supabaseAdmin
      .from("subscription_payments")
      .update({
        status: "approved",
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
        period_granted_start: start.toISOString(),
        period_granted_end: end.toISOString(),
        notes: data.notes ?? null,
      })
      .eq("id", data.paymentId);

    return { ok: true };
  });

export const adminListPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data } = await supabaseAdmin
      .from("subscription_plans")
      .select("*")
      .order("sort_order", { ascending: true });
    return { plans: data ?? [] };
  });

const PlanUpsertSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(1).max(80),
  name_ar: z.string().max(80).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  description_ar: z.string().max(500).nullable().optional(),
  price_cents: z.number().int().min(0),
  currency: z.string().length(3).default("DZD"),
  text_tokens_monthly: z.number().int().min(0).nullable(),
  image_count_monthly: z.number().int().min(0).nullable(),
  video_seconds_monthly: z.number().int().min(0).nullable(),
  max_storefronts: z.number().int().min(0).nullable(),
  allowed_models: z.array(z.string()),
  active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
});

export const adminUpsertPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => PlanUpsertSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("subscription_plans")
      .upsert(data, { onConflict: "code" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListAiSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data } = await supabaseAdmin
      .from("platform_ai_settings")
      .select("*")
      .order("sort_order", { ascending: true });
    return { settings: data ?? [] };
  });

const AiSettingUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  provider: z.string().min(1).max(40),
  model_code: z.string().min(1).max(120),
  kind: z.enum(["text", "image", "video"]),
  display_name: z.string().max(120).nullable().optional(),
  input_cost_per_1k_cents: z.number().min(0),
  output_cost_per_1k_cents: z.number().min(0),
  image_cost_cents: z.number().int().min(0),
  video_cost_per_sec_cents: z.number().int().min(0),
  default_for_plan: z.string().nullable().optional(),
  active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
});

export const adminUpsertAiSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AiSettingUpsertSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("platform_ai_settings")
      .upsert(data, { onConflict: "model_code" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Upload signed URL for proof ----------
export const createProofUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ext: z.string().max(6).default("jpg") }).parse(d))
  .handler(async ({ data, context }) => {
    const path = `${context.userId}/${Date.now()}.${data.ext}`;
    const { data: signed, error } = await supabaseAdmin.storage
      .from("subscription-proofs")
      .createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return { path, token: signed.token, url: signed.signedUrl };
  });

export const getProofSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ path: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: signed, error } = await supabaseAdmin.storage
      .from("subscription-proofs")
      .createSignedUrl(data.path, 600);
    if (error) throw new Error(error.message);
    return { url: signed.signedUrl };
  });
