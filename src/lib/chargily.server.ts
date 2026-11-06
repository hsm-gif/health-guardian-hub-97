// Chargily Pay V2 — Algerian gateway for EDAHABIA (Algérie Poste) and CIB cards.
// Docs: https://dev.chargily.com/pay-v2/introduction
//   live: https://pay.chargily.net/api/v2   test: https://pay.chargily.net/test/api/v2
//   auth: Authorization: Bearer <secret key>
//   webhook: header `signature` = hex(HMAC-SHA256(rawBody, secret key))
import { createHmac, timingSafeEqual } from "crypto";

export type ChargilyMode = "test" | "live";
export type ChargilyMethod = "edahabia" | "cib";

export function chargilyBaseUrl(mode: ChargilyMode): string {
  return mode === "live"
    ? "https://pay.chargily.net/api/v2"
    : "https://pay.chargily.net/test/api/v2";
}

export type ChargilyCheckoutInput = {
  secretKey: string;
  mode: ChargilyMode;
  /** Amount in DZD (Chargily works in dinars, not centimes). */
  amountDzd: number;
  paymentMethod?: ChargilyMethod;
  successUrl: string;
  failureUrl?: string;
  webhookUrl?: string;
  locale?: "ar" | "fr" | "en";
  description?: string;
  metadata?: Record<string, string>;
};

export type ChargilyCheckout = { id: string; checkout_url: string; status: string };

export async function createChargilyCheckout(
  input: ChargilyCheckoutInput,
  fetchImpl: typeof fetch = fetch,
): Promise<ChargilyCheckout> {
  const res = await fetchImpl(`${chargilyBaseUrl(input.mode)}/checkouts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.secretKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(input.amountDzd),
      currency: "dzd",
      payment_method: input.paymentMethod ?? "edahabia",
      success_url: input.successUrl,
      failure_url: input.failureUrl,
      webhook_endpoint: input.webhookUrl,
      locale: input.locale,
      description: input.description,
      metadata: input.metadata,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as Partial<ChargilyCheckout> & {
    message?: string;
  };
  if (!res.ok || !json.id || !json.checkout_url) {
    throw new Error(`Chargily: ${json.message ?? `HTTP ${res.status}`}`);
  }
  return { id: json.id, checkout_url: json.checkout_url, status: json.status ?? "pending" };
}

/** Verifies the `signature` header against the raw request body. */
export function verifyChargilySignature(
  rawBody: string,
  signature: string | null,
  secretKey: string,
): boolean {
  if (!signature) return false;
  const expected = Buffer.from(createHmac("sha256", secretKey).update(rawBody).digest("hex"));
  const given = Buffer.from(signature.trim().toLowerCase());
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Maps Chargily event types to payment_transactions.status. */
export function chargilyEventToStatus(
  type: string | undefined,
): "captured" | "failed" | "cancelled" | null {
  switch (type) {
    case "checkout.paid":
      return "captured";
    case "checkout.failed":
      return "failed";
    case "checkout.canceled":
    case "checkout.expired":
      return "cancelled";
    default:
      return null;
  }
}
