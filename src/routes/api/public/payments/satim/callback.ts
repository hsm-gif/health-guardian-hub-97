import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProviderSecret } from "@/lib/payments.functions";

async function handle(providerCode: string, request: Request) {
  const body = await request.text();
  const signature = request.headers.get("x-satim-signature") ?? request.headers.get("x-signature");

  const secret = await getProviderSecret(providerCode, "webhook_secret");
  if (!secret) {
    await supabaseAdmin.from("payment_webhooks_log").insert({
      provider_code: providerCode,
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
    provider_code: providerCode,
    event_type: (payload.event as string) ?? null,
    signature_valid: valid,
    payload: payload as never,
    error: valid ? null : "Signature invalide",
  });

  if (!valid) return new Response("Invalid signature", { status: 401 });

  // TODO: mettre à jour payment_transactions selon le statut renvoyé
  return new Response("ok", { status: 200 });
}

export const Route = createFileRoute("/api/public/payments/satim/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => handle("satim_cib", request),
    },
  },
});
