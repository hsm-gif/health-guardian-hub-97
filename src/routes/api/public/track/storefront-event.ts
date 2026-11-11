import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipRateLimitResponse } from "@/lib/rate-limit.server";

const Schema = z.object({
  storefront_id: z.string().uuid(),
  session_id: z.string().min(8).max(64),
  event_type: z.enum(["view", "product_view", "add_to_cart", "checkout_start"]),
  variant_id: z.string().uuid().nullable().optional(),
  referrer: z.string().max(500).nullable().optional(),
  utm: z
    .object({
      source: z.string().max(80).optional(),
      medium: z.string().max(80).optional(),
      campaign: z.string().max(120).optional(),
      content: z.string().max(120).optional(),
      term: z.string().max(120).optional(),
    })
    .optional(),
});

const BOT_RE = /bot|spider|crawl|preview|facebookexternalhit|slurp|wget|curl|monitor|http/i;

async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const Route = createFileRoute("/api/public/track/storefront-event")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
          },
        }),
      POST: async ({ request }) => {
        const cors = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
        try {
          const ua = request.headers.get("user-agent") ?? "";
          if (BOT_RE.test(ua))
            return new Response(JSON.stringify({ skipped: "bot" }), { headers: cors });
          // A visitor produces a few events per page: 120 per 10 minutes is ample.
          const limited = await ipRateLimitResponse("storefront-event", 600, 120, cors);
          if (limited) return limited;
          const body = Schema.parse(await request.json());
          const ip =
            request.headers.get("cf-connecting-ip") ??
            request.headers.get("x-forwarded-for")?.split(",")[0] ??
            "";
          const visitor_id = await sha256Hex(`${ip}|${ua}`);

          await supabaseAdmin.from("storefront_events").insert({
            storefront_id: body.storefront_id,
            session_id: body.session_id,
            visitor_id,
            event_type: body.event_type,
            variant_id: body.variant_id ?? null,
            referrer: body.referrer ?? null,
            utm_source: body.utm?.source ?? null,
            utm_medium: body.utm?.medium ?? null,
            utm_campaign: body.utm?.campaign ?? null,
            utm_content: body.utm?.content ?? null,
            utm_term: body.utm?.term ?? null,
            user_agent_hash: await sha256Hex(ua),
          });

          // views_count increment best-effort via raw update
          if (body.event_type === "view") {
            const { data: cur } = await supabaseAdmin
              .from("storefronts")
              .select("views_count")
              .eq("id", body.storefront_id)
              .maybeSingle();
            if (cur) {
              await supabaseAdmin
                .from("storefronts")
                .update({ views_count: (cur.views_count ?? 0) + 1 })
                .eq("id", body.storefront_id);
            }
          }

          return new Response(JSON.stringify({ ok: true }), { headers: cors });
        } catch (err) {
          return new Response(JSON.stringify({ ok: false, error: (err as Error).message }), {
            status: 400,
            headers: cors,
          });
        }
      },
    },
  },
});
