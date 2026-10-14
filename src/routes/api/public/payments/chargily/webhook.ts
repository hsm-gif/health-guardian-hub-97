import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";
import { chargilyEventToStatus, verifyChargilySignature } from "@/lib/chargily.server";
import { settleSubscriptionPayment } from "@/lib/subscription-billing";

type ChargilyEvent = {
  id?: string;
  type?: string;
  data?: { id?: string; status?: string; metadata?: Record<string, string> | null };
};

export const Route = createFileRoute("/api/public/payments/chargily/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const secret = await getProviderSecret("chargily", "secret_key");
        if (!secret) {
          await supabaseAdmin.from("payment_webhooks_log").insert({
            provider_code: "chargily",
            payload: {},
            error: "secret_key non configurée",
          });
          return new Response("Provider non configuré", { status: 503 });
        }

        const valid = verifyChargilySignature(body, request.headers.get("signature"), secret);
        let event: ChargilyEvent = {};
        try {
          event = JSON.parse(body);
        } catch {
          /* noop */
        }

        await supabaseAdmin.from("payment_webhooks_log").insert({
          provider_code: "chargily",
          event_type: event.type ?? null,
          signature_valid: valid,
          payload: event as never,
          error: valid ? null : "Signature invalide",
        });
        if (!valid) return new Response("Invalid signature", { status: 403 });

        const status = chargilyEventToStatus(event.type);
        const checkoutId = event.data?.id;
        if (!status || !checkoutId) return new Response("ignored", { status: 200 });

        // Match on the checkout id we stored when creating it; metadata is a fallback.
        const txnId = event.data?.metadata?.transaction_id;
        let q = supabaseAdmin
          .from("payment_transactions")
          .select("id, status, teleconsultation_id, subscription_payment_id")
          .eq("provider_code", "chargily");
        q = txnId ? q.eq("id", txnId) : q.eq("provider_txn_id", checkoutId);
        const { data: txn } = await q.maybeSingle();
        if (!txn) return new Response("unknown transaction", { status: 200 });

        // Idempotent: Chargily retries deliveries; only move out of "pending" once.
        // Concurrent deliveries can both read "pending": only the one whose update
        // matched a row applies the side effects.
        if (txn.status === "pending") {
          const { data: moved } = await supabaseAdmin
            .from("payment_transactions")
            .update({ status, provider_txn_id: checkoutId, raw_response: event as never })
            .eq("id", txn.id)
            .eq("status", "pending")
            .select("id");
          if (!moved?.length) return new Response("ok", { status: 200 });

          if (txn.subscription_payment_id) {
            await settleSubscriptionPayment(supabaseAdmin, txn.subscription_payment_id, status);
          }
          if (txn.teleconsultation_id) {
            await supabaseAdmin
              .from("teleconsultations")
              .update({ payment_status: status === "captured" ? "paid" : "failed" })
              .eq("id", txn.teleconsultation_id);
          }
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
