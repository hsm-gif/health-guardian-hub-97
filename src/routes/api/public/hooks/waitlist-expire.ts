import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkCronAuth } from "@/lib/cron-auth.server";

// Expire waitlist offers whose 30-min window passed without acceptance.
export const Route = createFileRoute("/api/public/hooks/waitlist-expire")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkCronAuth(request);
        if (denied) return denied;
        const now = new Date().toISOString();

        // Expire offers
        const { data: expiredOffers, error: offerErr } = await supabaseAdmin
          .from("waitlist_offers")
          .update({ status: "expired" })
          .eq("status", "sent")
          .lt("expires_at", now)
          .select("waitlist_entry_id");
        if (offerErr)
          return new Response(JSON.stringify({ error: offerErr.message }), {
            status: 500,
          });

        // For each entry whose offer expired and no other live offer exists, put back to 'waiting'
        const entryIds = Array.from(new Set((expiredOffers ?? []).map((o) => o.waitlist_entry_id)));
        let restored = 0;
        for (const eid of entryIds) {
          const { data: stillLive } = await supabaseAdmin
            .from("waitlist_offers")
            .select("id")
            .eq("waitlist_entry_id", eid)
            .eq("status", "sent")
            .limit(1);
          if (!stillLive || stillLive.length === 0) {
            await supabaseAdmin
              .from("waitlist_entries")
              .update({ status: "waiting", expires_at: null })
              .eq("id", eid)
              .eq("status", "notified");
            restored++;
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            expired: expiredOffers?.length ?? 0,
            restored,
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
