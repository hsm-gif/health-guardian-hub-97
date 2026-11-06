import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";
import { verifyStripeSignature } from "@/lib/stripe-signature.server";

export const Route = createFileRoute("/api/public/payments/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const secret = await getProviderSecret("stripe", "webhook_secret");
        if (!secret) {
          await supabaseAdmin.from("payment_webhooks_log").insert({
            provider_code: "stripe",
            payload: {},
            error: "webhook_secret non configuré",
          });
          return new Response("Provider non configuré", { status: 503 });
        }

        const { valid, error } = verifyStripeSignature(
          body,
          request.headers.get("stripe-signature"),
          secret,
        );
        let payload: Record<string, unknown> = {};
        try {
          payload = JSON.parse(body);
        } catch {
          /* noop */
        }
        await supabaseAdmin.from("payment_webhooks_log").insert({
          provider_code: "stripe",
          event_type: (payload.type as string) ?? null,
          signature_valid: valid,
          payload: payload as never,
          error: error ?? null,
        });

        if (!valid) return new Response("Invalid signature", { status: 401 });

        // TODO: mettre à jour payment_transactions selon payload.type
        return new Response("ok", { status: 200 });
      },
    },
  },
});
