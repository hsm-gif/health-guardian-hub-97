/**
 * Server-only helper for AI quotas + model selection.
 * Do NOT import from client code (uses supabaseAdmin).
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type AiKind = "text" | "image" | "video";

export class QuotaExceededError extends Error {
  code = "QUOTA_EXCEEDED";
  constructor(
    public quota: string,
    public limit: number,
    public used: number,
  ) {
    super(`Quota dépassé (${quota}): ${used}/${limit}`);
  }
}

type Plan = {
  code: string;
  text_tokens_monthly: number | null;
  image_count_monthly: number | null;
  video_seconds_monthly: number | null;
  allowed_models: string[];
};

async function getUserPlan(userId: string): Promise<Plan> {
  const { data: sub } = await supabaseAdmin
    .from("user_subscriptions")
    .select("plan_code, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();

  let code = sub?.plan_code ?? "free";
  // Auto-downgrade if expired and not free
  if (
    sub &&
    sub.current_period_end &&
    new Date(sub.current_period_end) < new Date() &&
    code !== "free"
  ) {
    await supabaseAdmin
      .from("user_subscriptions")
      .update({
        plan_code: "free",
        status: "active",
        current_period_start: new Date().toISOString(),
        current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
      })
      .eq("user_id", userId);
    code = "free";
  }

  const { data: plan } = await supabaseAdmin
    .from("subscription_plans")
    .select("code, text_tokens_monthly, image_count_monthly, video_seconds_monthly, allowed_models")
    .eq("code", code)
    .maybeSingle();

  if (!plan) {
    return {
      code: "free",
      text_tokens_monthly: 20000,
      image_count_monthly: 10,
      video_seconds_monthly: 0,
      allowed_models: [],
    };
  }
  return plan as Plan;
}

async function getOrCreateCounter(userId: string) {
  // Period = calendar month
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

  const { data: existing } = await supabaseAdmin
    .from("ai_usage_counters")
    .select("*")
    .eq("user_id", userId)
    .eq("period_start", periodStart)
    .maybeSingle();

  if (existing) return existing;

  const { data: created } = await supabaseAdmin
    .from("ai_usage_counters")
    .insert({ user_id: userId, period_start: periodStart, period_end: periodEnd })
    .select("*")
    .single();
  return created!;
}

export async function assertQuota(
  userId: string,
  need: { tokens?: number; images?: number; videoSec?: number },
) {
  const plan = await getUserPlan(userId);
  const counter = await getOrCreateCounter(userId);

  if (need.tokens && plan.text_tokens_monthly !== null) {
    const after = Number(counter.text_tokens_used ?? 0) + need.tokens;
    if (after > plan.text_tokens_monthly) {
      throw new QuotaExceededError(
        "text_tokens",
        plan.text_tokens_monthly,
        Number(counter.text_tokens_used ?? 0),
      );
    }
  }
  if (need.images && plan.image_count_monthly !== null) {
    const after = (counter.image_count_used ?? 0) + need.images;
    if (after > plan.image_count_monthly) {
      throw new QuotaExceededError(
        "image_count",
        plan.image_count_monthly,
        counter.image_count_used ?? 0,
      );
    }
  }
  if (need.videoSec && plan.video_seconds_monthly !== null) {
    const after = (counter.video_seconds_used ?? 0) + need.videoSec;
    if (after > plan.video_seconds_monthly) {
      throw new QuotaExceededError(
        "video_seconds",
        plan.video_seconds_monthly,
        counter.video_seconds_used ?? 0,
      );
    }
  }
  return plan;
}

export async function recordUsage(
  userId: string,
  payload: {
    feature: string;
    model?: string;
    tokens_in?: number;
    tokens_out?: number;
    image_count?: number;
    video_seconds?: number;
    cost_estimate_cents?: number;
    metadata?: Record<string, unknown>;
  },
) {
  const counter = await getOrCreateCounter(userId);
  const tokensTotal = (payload.tokens_in ?? 0) + (payload.tokens_out ?? 0);

  await supabaseAdmin.from("ai_usage_logs").insert({
    user_id: userId,
    feature: payload.feature,
    model: payload.model,
    tokens_in: payload.tokens_in ?? 0,
    tokens_out: payload.tokens_out ?? 0,
    image_count: payload.image_count ?? 0,
    video_seconds: payload.video_seconds ?? 0,
    cost_estimate_cents: payload.cost_estimate_cents ?? 0,
    metadata: (payload.metadata ?? {}) as never,
  });

  await supabaseAdmin
    .from("ai_usage_counters")
    .update({
      text_tokens_used: Number(counter.text_tokens_used ?? 0) + tokensTotal,
      image_count_used: (counter.image_count_used ?? 0) + (payload.image_count ?? 0),
      video_seconds_used: (counter.video_seconds_used ?? 0) + (payload.video_seconds ?? 0),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("period_start", counter.period_start);
}

/** Pick best allowed model for a kind based on admin settings + plan. */
export async function pickModel(userId: string, kind: AiKind, fallback: string): Promise<string> {
  const plan = await getUserPlan(userId);
  const { data: settings } = await supabaseAdmin
    .from("platform_ai_settings")
    .select("model_code, default_for_plan, sort_order, kind")
    .eq("active", true)
    .eq("kind", kind)
    .order("sort_order", { ascending: false });

  const list = (settings ?? []).filter((s) => plan.allowed_models.includes(s.model_code));
  if (list.length === 0) return fallback;

  // Prefer model whose default_for_plan matches current plan
  const preferred = list.find((s) => s.default_for_plan === plan.code);
  return (preferred ?? list[0]).model_code;
}
