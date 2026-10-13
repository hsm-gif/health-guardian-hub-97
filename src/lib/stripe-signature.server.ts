import { createHmac, timingSafeEqual } from "crypto";

// Stripe signs `${timestamp}.${rawBody}` with HMAC-SHA256 and sends
// `Stripe-Signature: t=<ts>,v1=<hex>[,v1=<hex>...]`. Reject events older
// than 5 minutes to block replays (same tolerance as the official SDK).
const TOLERANCE_SECONDS = 300;

export function verifyStripeSignature(
  body: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): { valid: boolean; error?: string } {
  if (!header) return { valid: false, error: "stripe-signature manquante" };
  const parts = header.split(",").map((p) => p.trim().split("="));
  const timestamp = Number(parts.find(([k]) => k === "t")?.[1]);
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "");
  if (!Number.isFinite(timestamp) || signatures.length === 0) {
    return { valid: false, error: "stripe-signature mal formée" };
  }
  if (Math.abs(nowSeconds - timestamp) > TOLERANCE_SECONDS) {
    return { valid: false, error: "Horodatage hors tolérance" };
  }
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  const expectedBuf = Buffer.from(expected);
  const match = signatures.some((sig) => {
    const sigBuf = Buffer.from(sig);
    return sigBuf.length === expectedBuf.length && timingSafeEqual(sigBuf, expectedBuf);
  });
  return match ? { valid: true } : { valid: false, error: "Signature invalide" };
}
