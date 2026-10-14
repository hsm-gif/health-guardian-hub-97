// Self-service subscriptions (step É4): turns a confirmed card payment into a
// subscription period. Takes the database client as a parameter so the unit
// tests can run it against an in-memory fake (tests/unit/security.test.mjs).
import type { SupabaseClient } from "@supabase/supabase-js";

const DAY_MS = 86_400_000;
/** One billed month, as in adminDecidePayment. */
export const MONTH_DAYS = 30;

type CurrentSub = {
  plan_code: string;
  status: string;
  current_period_end: string | null;
} | null;

/**
 * Period granted by a payment. Renewing the same, still-running plan extends
 * it from its current end so no paid day is lost; anything else starts now.
 */
export function nextSubscriptionPeriod(
  current: CurrentSub,
  planCode: string,
  months: number,
  now: Date,
): { start: Date; end: Date; renews: boolean } {
  const currentEnd = current?.current_period_end ? new Date(current.current_period_end) : null;
  const renews =
    current?.plan_code === planCode &&
    current.status === "active" &&
    currentEnd !== null &&
    currentEnd.getTime() > now.getTime();
  const start = renews && currentEnd ? currentEnd : now;
  return { start, end: new Date(start.getTime() + months * MONTH_DAYS * DAY_MS), renews };
}

export type SettleResult = "approved" | "rejected" | "already_settled" | "not_found";

/**
 * Settles a subscription payment after the gateway's final answer. Safe to call
 * again for the same payment (gateways retry webhooks): only the call that moves
 * it out of "pending" changes the subscription.
 */
export async function settleSubscriptionPayment(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any>,
  paymentId: string,
  outcome: "captured" | "failed" | "cancelled",
  now: Date = new Date(),
): Promise<SettleResult> {
  const { data: pay } = await db
    .from("subscription_payments")
    .select("id, user_id, plan_code, payment_method, status")
    .eq("id", paymentId)
    .maybeSingle();
  if (!pay) return "not_found";
  if (pay.status !== "pending") return "already_settled";

  if (outcome !== "captured") {
    const { data: rows } = await db
      .from("subscription_payments")
      .update({
        status: "rejected",
        reviewed_at: now.toISOString(),
        notes: `Chargily : ${outcome}`,
      })
      .eq("id", paymentId)
      .eq("status", "pending")
      .select("id");
    return rows?.length ? "rejected" : "already_settled";
  }

  const { data: current } = await db
    .from("user_subscriptions")
    .select("plan_code, status, current_period_end")
    .eq("user_id", pay.user_id)
    .maybeSingle();
  const { start, end, renews } = nextSubscriptionPeriod(current, pay.plan_code, 1, now);

  // Claim the payment first: a concurrent delivery that loses this race stops here.
  const { data: claimed } = await db
    .from("subscription_payments")
    .update({
      status: "approved",
      reviewed_at: now.toISOString(),
      period_granted_start: start.toISOString(),
      period_granted_end: end.toISOString(),
    })
    .eq("id", paymentId)
    .eq("status", "pending")
    .select("id");
  if (!claimed?.length) return "already_settled";

  const { error } = await db.from("user_subscriptions").upsert(
    {
      user_id: pay.user_id,
      plan_code: pay.plan_code,
      status: "active",
      // A renewal keeps the running period start; the granted slice is on the payment.
      ...(renews ? {} : { current_period_start: start.toISOString() }),
      current_period_end: end.toISOString(),
      cancel_at_period_end: false,
      payment_method: pay.payment_method,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(error.message);
  return "approved";
}
