import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const MarketingSchema = z.object({
  storefrontId: z.string().uuid(),
  meta_pixel_id: z
    .string()
    .regex(/^\d{15,16}$/)
    .nullable()
    .or(z.literal("")),
  meta_capi_token: z.string().max(400).nullable().or(z.literal("")),
  google_ads_id: z
    .string()
    .regex(/^AW-\d+$/)
    .nullable()
    .or(z.literal("")),
  google_ads_conversion_label: z.string().max(80).nullable().or(z.literal("")),
  ga4_measurement_id: z
    .string()
    .regex(/^G-[A-Z0-9]+$/)
    .nullable()
    .or(z.literal("")),
  tracking_consent_mode: z.enum(["required", "optional", "disabled"]),
});

export const updateMarketingSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => MarketingSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: sf } = await supabaseAdmin
      .from("storefronts")
      .select("owner_id")
      .eq("id", data.storefrontId)
      .maybeSingle();
    if (!sf || sf.owner_id !== context.userId) throw new Error("err_forbidden");

    const nullify = (v: string | null) => (v === "" || v == null ? null : v);
    const { error } = await supabaseAdmin
      .from("storefronts")
      .update({
        meta_pixel_id: nullify(data.meta_pixel_id ?? null),
        meta_capi_token: nullify(data.meta_capi_token ?? null),
        google_ads_id: nullify(data.google_ads_id ?? null),
        google_ads_conversion_label: nullify(data.google_ads_conversion_label ?? null),
        ga4_measurement_id: nullify(data.ga4_measurement_id ?? null),
        tracking_consent_mode: data.tracking_consent_mode,
      } as never)
      .eq("id", data.storefrontId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Server-side Meta Conversions API (called from createStorefrontOrder on purchase). */
export async function sendMetaCapiPurchase(args: {
  pixelId: string;
  token: string;
  email?: string | null;
  phone?: string | null;
  ip?: string | null;
  ua?: string | null;
  amountCents: number;
  currency: string;
  eventId: string;
  sourceUrl?: string;
}) {
  try {
    const enc = new TextEncoder();
    const sha = async (s: string) => {
      const buf = await crypto.subtle.digest("SHA-256", enc.encode(s.trim().toLowerCase()));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    };
    const user_data: Record<string, string | string[]> = {};
    if (args.email) user_data.em = [await sha(args.email)];
    if (args.phone) user_data.ph = [await sha(args.phone.replace(/[^0-9]/g, ""))];
    if (args.ip) user_data.client_ip_address = args.ip;
    if (args.ua) user_data.client_user_agent = args.ua;

    await fetch(`https://graph.facebook.com/v18.0/${args.pixelId}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        access_token: args.token,
        data: [
          {
            event_name: "Purchase",
            event_time: Math.floor(Date.now() / 1000),
            event_id: args.eventId,
            action_source: "website",
            event_source_url: args.sourceUrl,
            user_data,
            custom_data: { currency: args.currency, value: args.amountCents / 100 },
          },
        ],
      }),
    });
  } catch {
    // best-effort
  }
}
