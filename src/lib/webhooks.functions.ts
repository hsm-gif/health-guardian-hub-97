import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const SUPPORTED_EVENTS = [
  "appointment.created",
  "appointment.updated",
  "appointment.cancelled",
  "order.created",
  "order.paid",
  "invoice.issued",
  "patient.created",
] as const;

function randomSecret(): string {
  const random = crypto.getRandomValues(new Uint8Array(32));
  return (
    "whsec_" +
    Array.from(random)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

// ---- CRUD endpoints ----
export const createWebhookEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      url: z.string().url(),
      events: z.array(z.enum(SUPPORTED_EVENTS)).min(1),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await supabaseAdmin
      .from("webhook_endpoints")
      .insert({
        owner_user_id: context.userId,
        url: data.url,
        events: data.events,
        secret: randomSecret(),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { endpoint: row };
  });

export const listWebhookEndpoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("webhook_endpoints")
      .select("*")
      .eq("owner_user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { endpoints: data ?? [] };
  });

export const updateWebhookEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      active: z.boolean().optional(),
      events: z.array(z.enum(SUPPORTED_EVENTS)).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const patch: { active?: boolean; events?: string[] } = {};
    if (data.active !== undefined) patch.active = data.active;
    if (data.events) patch.events = [...data.events];
    const { error } = await supabaseAdmin
      .from("webhook_endpoints")
      .update(patch)
      .eq("id", data.id)
      .eq("owner_user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteWebhookEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("webhook_endpoints")
      .delete()
      .eq("id", data.id)
      .eq("owner_user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- Deliveries ----
export const listWebhookDeliveries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpointId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    // Verify ownership
    const { data: ep } = await supabaseAdmin
      .from("webhook_endpoints")
      .select("id")
      .eq("id", data.endpointId)
      .eq("owner_user_id", context.userId)
      .maybeSingle();
    if (!ep) throw new Error("Endpoint introuvable");
    const { data: rows, error } = await supabaseAdmin
      .from("webhook_deliveries")
      .select("*")
      .eq("endpoint_id", data.endpointId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { deliveries: rows ?? [] };
  });

// ---- Test fire ----
export const testWebhookEndpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: ep } = await supabaseAdmin
      .from("webhook_endpoints")
      .select("*")
      .eq("id", data.id)
      .eq("owner_user_id", context.userId)
      .maybeSingle();
    if (!ep) throw new Error("Endpoint introuvable");
    // Enqueue a delivery row marked for immediate retry; dispatcher cron will pick it up.
    await supabaseAdmin.from("webhook_deliveries").insert({
      endpoint_id: ep.id,
      event_type: "test.ping",
      payload: { hello: "world", at: new Date().toISOString() },
      next_retry_at: new Date().toISOString(),
    });
    return { ok: true };
  });
