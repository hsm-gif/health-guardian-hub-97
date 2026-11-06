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

export const getStorefrontAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        storefrontId: z.string().uuid(),
        days: z.number().int().min(1).max(365).default(30),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(data.storefrontId, context.userId);
    const since = new Date(Date.now() - data.days * 86400_000).toISOString();

    const { data: events } = await supabaseAdmin
      .from("storefront_events")
      .select(
        "event_type, session_id, amount_cents, utm_source, utm_medium, utm_campaign, variant_id, created_at",
      )
      .eq("storefront_id", data.storefrontId)
      .gte("created_at", since)
      .limit(50000);

    const rows = events ?? [];

    const uniqVisitors = new Set<string>();
    const buckets: Record<
      string,
      {
        visitors: Set<string>;
        views: number;
        carts: number;
        checkouts: number;
        purchases: number;
        revenue: number;
      }
    > = {};
    const byUtm: Record<string, number> = {};
    let views = 0,
      productViews = 0,
      carts = 0,
      checkouts = 0,
      purchases = 0,
      revenue = 0;

    for (const e of rows) {
      const day = (e.created_at as string).slice(0, 10);
      buckets[day] ??= {
        visitors: new Set(),
        views: 0,
        carts: 0,
        checkouts: 0,
        purchases: 0,
        revenue: 0,
      };
      if (e.event_type === "view") {
        views++;
        uniqVisitors.add(e.session_id as string);
        buckets[day].visitors.add(e.session_id as string);
        buckets[day].views++;
        const src = (e.utm_source as string | null) || "(direct)";
        byUtm[src] = (byUtm[src] ?? 0) + 1;
      } else if (e.event_type === "product_view") productViews++;
      else if (e.event_type === "add_to_cart") {
        carts++;
        buckets[day].carts++;
      } else if (e.event_type === "checkout_start") {
        checkouts++;
        buckets[day].checkouts++;
      } else if (e.event_type === "purchase") {
        purchases++;
        revenue += (e.amount_cents as number) ?? 0;
        buckets[day].purchases++;
        buckets[day].revenue += (e.amount_cents as number) ?? 0;
      }
    }

    const series = Object.entries(buckets)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, b]) => ({
        day,
        visitors: b.visitors.size,
        views: b.views,
        carts: b.carts,
        checkouts: b.checkouts,
        purchases: b.purchases,
        revenue_cents: b.revenue,
      }));

    const sources = Object.entries(byUtm)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([source, count]) => ({ source, count }));

    return {
      kpi: {
        visitors: uniqVisitors.size,
        views,
        product_views: productViews,
        add_to_carts: carts,
        checkouts,
        purchases,
        revenue_cents: revenue,
        conversion_rate: uniqVisitors.size > 0 ? purchases / uniqVisitors.size : 0,
        avg_order_cents: purchases > 0 ? Math.round(revenue / purchases) : 0,
      },
      series,
      sources,
    };
  });
