// Server-only: opens a Chargily checkout. Kept out of payments.functions.ts so
// the browser bundle, which imports that module, never pulls in node:crypto.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createChargilyCheckout } from "@/lib/chargily.server";

/** Absolute base URL of the site, for gateway redirects and webhooks. */
function siteOrigin(returnUrl: string | undefined): string | null {
  const configured = process.env.PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (!returnUrl) return null;
  const u = new URL(returnUrl);
  return u.protocol === "https:" || u.hostname === "localhost" ? u.origin : null;
}

/**
 * Opens a Chargily checkout for a pending payment_transactions row and stores
 * the gateway's checkout id on it. Shared by orders, teleconsultations and
 * subscription plans; the webhook settles the row.
 */
export async function openChargilyCheckout(opts: {
  /** Decrypted Chargily secret key (getProviderSecret), or null when not entered. */
  secretKey: string | null;
  txnId: string;
  amountCents: number;
  currency: string;
  live: boolean;
  method?: "edahabia" | "cib";
  returnUrl?: string;
  locale?: "ar" | "fr" | "en";
  description?: string;
}) {
  const { txnId, secretKey } = opts;
  const origin = siteOrigin(opts.returnUrl);
  if (!secretKey || !origin) {
    return {
      status: "stub" as const,
      transaction_id: txnId,
      message: !secretKey
        ? "Chargily est activé mais la clé secrète n'est pas saisie."
        : "URL du site inconnue : configurer PUBLIC_SITE_URL.",
      message_key: !secretKey ? "pay_msg_chargily_key_missing" : "pay_msg_site_url_missing",
      redirect_url: null as string | null,
    };
  }
  if (opts.currency.toUpperCase() !== "DZD")
    throw new Error("Chargily n'accepte que le dinar (DZD).");
  const back = opts.returnUrl ?? `${origin}/`;
  const sep = back.includes("?") ? "&" : "?";
  try {
    const checkout = await createChargilyCheckout({
      secretKey,
      mode: opts.live ? "live" : "test",
      amountDzd: opts.amountCents / 100,
      paymentMethod: opts.method,
      successUrl: `${back}${sep}payment=success&txn=${txnId}`,
      failureUrl: `${back}${sep}payment=failed&txn=${txnId}`,
      webhookUrl: `${origin}/api/public/payments/chargily/webhook`,
      locale: opts.locale,
      description: opts.description,
      metadata: { transaction_id: txnId },
    });
    await supabaseAdmin
      .from("payment_transactions")
      .update({ provider_txn_id: checkout.id, raw_response: checkout as never })
      .eq("id", txnId);
    return {
      status: "ready" as const,
      transaction_id: txnId,
      message: "Redirection vers Chargily Pay…",
      message_key: "pay_msg_redirecting",
      redirect_url: checkout.checkout_url as string | null,
    };
  } catch (e) {
    await supabaseAdmin
      .from("payment_transactions")
      .update({ status: "failed", raw_response: { error: (e as Error).message } as never })
      .eq("id", txnId);
    throw e;
  }
}
