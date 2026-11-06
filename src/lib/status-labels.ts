// Human labels for the status codes stored in the database (appointments,
// payments, lab samples, queue tickets, orders…), translated through the
// `st_<code>` keys of src/i18n/status.ts. Unknown codes are shown as they are.

export const STATUS_CODES = [
  "pending",
  "approved",
  "accepted",
  "confirmed",
  "rejected",
  "declined",
  "cancelled",
  "completed",
  "done",
  "ended",
  "scheduled",
  "live",
  "in_progress",
  "processing",
  "running",
  "paused",
  "waiting",
  "called",
  "serving",
  "skipped",
  "collected",
  "received",
  "validated",
  "signed",
  "verified",
  "needs_info",
  "ai_review",
  "paid",
  "unpaid",
  "partially_paid",
  "overdue",
  "succeeded",
  "captured",
  "failed",
  "refunded",
  "draft",
  "published",
  "archived",
  "suspended",
  "active",
  "inactive",
  "expired",
  "revoked",
  "frozen",
  "banned",
  "trialing",
  "shipped",
  "delivered",
  "fulfilled",
  "ready",
  "preparing",
  "new",
  "open",
  "closed",
  "sent",
  "quoted",
  "awarded",
  "no_show",
  "pending_deletion",
  "sick",
  "vacation",
  "submitted",
  "invited",
  "viewed",
  "pending_review",
] as const;

export type StatusCode = (typeof STATUS_CODES)[number];

const KNOWN = new Set<string>(STATUS_CODES);
const ALIASES: Record<string, StatusCode> = {
  canceled: "cancelled",
  success: "succeeded",
  error: "failed",
};

/** i18n key for a status code, or null when the code is not known. */
export function statusKey(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = ALIASES[code] ?? code;
  return KNOWN.has(c) ? `st_${c}` : null;
}

/** Translated label of a status code: statusLabel(t, row.status). */
export function statusLabel(t: (key: string) => string, code: string | null | undefined): string {
  const key = statusKey(code);
  return key ? t(key) : (code ?? "—");
}

export const PAYMENT_METHODS = [
  "on_site",
  "bank_transfer",
  "chargily",
  "stripe",
  "satim_cib",
  "edahabia",
  "baridimob",
] as const;

/** Translated label of a payment method code (pm_<code> keys). */
export function paymentMethodLabel(
  t: (key: string) => string,
  code: string | null | undefined,
): string {
  if (!code) return "—";
  return (PAYMENT_METHODS as readonly string[]).includes(code) ? t(`pm_${code}`) : code;
}

/** Translated label of any stored code through `<prefix><code>` keys, or the code itself. */
export function codeLabel(
  t: (key: string) => string,
  prefix: string,
  code: string | null | undefined,
): string {
  if (!code) return "—";
  const key = `${prefix}${code}`;
  const label = t(key);
  return label === key ? code : label;
}
