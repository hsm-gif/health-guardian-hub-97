import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";

export const Route = createFileRoute("/api/public/payments/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const sig = request.headers.get("stripe-signature");
        const secret = await getProviderSecret("stripe", "webhook_secret");
        if (!secret) {
          await supabaseAdmin.from("payment_webhooks_log").insert({
            provider_code: "stripe",
            payload: {},
            error: "webhook_secret non configuré",
          });
          return new Response("Provider non configuré", { status: 503 });
        }
        // La vérification complète de signature Stripe nécessite le SDK officiel.
        // Pour l'instant on log brut, validation détaillée à brancher avec `stripe` lors de l'activation.
        let payload: Record<string, unknown> = {};
        try { payload = JSON.parse(body); } catch { /* noop */ }
        await supabaseAdmin.from("payment_webhooks_log").insert({
          provider_code: "stripe",
          event_type: (payload.type as string) ?? null,
          signature_valid: !!sig,
          payload: payload as never,
          error: sig ? null : "stripe-signature manquante",
        });
        return new Response("ok", { status: 200 });
      },
    },
  },
});
