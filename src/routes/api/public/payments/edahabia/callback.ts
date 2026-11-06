import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";

export const Route = createFileRoute("/api/public/payments/edahabia/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const signature = request.headers.get("x-signature");
        const secret = await getProviderSecret("edahabia", "webhook_secret");
        if (!secret) {
          await supabaseAdmin.from("payment_webhooks_log").insert({
            provider_code: "edahabia",
            payload: {},
            error: "webhook_secret non configuré",
          });
          return new Response("Provider non configuré", { status: 503 });
        }
        let valid = false;
        try {
          const expected = createHmac("sha256", secret).update(body).digest("hex");
          if (signature && signature.length === expected.length) {
            valid = timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
          }
        } catch {
          /* noop */
        }
        let payload: Record<string, unknown> = {};
        try {
          payload = JSON.parse(body);
        } catch {
          /* noop */
        }
        await supabaseAdmin.from("payment_webhooks_log").insert({
          provider_code: "edahabia",
          event_type: (payload.event as string) ?? null,
          signature_valid: valid,
          payload: payload as never,
          error: valid ? null : "Signature invalide",
        });
        if (!valid) return new Response("Invalid signature", { status: 401 });
        return new Response("ok", { status: 200 });
      },
    },
  },
});
