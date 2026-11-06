import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertOwner(storefrontId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("storefronts")
    .select("id")
    .eq("id", storefrontId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (!data) throw new Error("err_forbidden");
}

export const listStorefrontEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        storefrontId: z.string().uuid(),
        eventType: z.string().max(40).optional(),
        utmSource: z.string().max(80).optional(),
        sinceDays: z.number().int().min(1).max(365).default(30),
        limit: z.number().int().min(1).max(500).default(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(data.storefrontId, context.userId);
    const since = new Date(Date.now() - data.sinceDays * 86400_000).toISOString();
    let q = supabaseAdmin
      .from("storefront_events")
      .select(
        "id, event_type, session_id, order_id, amount_cents, utm_source, utm_medium, utm_campaign, variant_id, referrer, created_at",
      )
      .eq("storefront_id", data.storefrontId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.eventType)
      q = q.eq(
        "event_type",
        data.eventType as "view" | "product_view" | "add_to_cart" | "checkout_start" | "purchase",
      );
    if (data.utmSource) q = q.eq("utm_source", data.utmSource);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { events: rows ?? [] };
  });
