import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkCronAuth } from "@/lib/cron-auth.server";
import { sendNotification } from "@/lib/notify.server";

// Daily cron — notifies users whose verifications/CPS expire within 30 days
// and marks already-expired records.
export const Route = createFileRoute("/api/public/hooks/verifications-expiry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkCronAuth(request);
        if (denied) return denied;

        const now = new Date();
        const in30 = new Date(now.getTime() + 30 * 86400_000).toISOString();
        const nowIso = now.toISOString();

        let notified = 0;
        let expired = 0;

        // -- Identity verifications --
        const { data: idExpiring } = await supabaseAdmin
          .from("identity_verifications")
          .select("id, user_id, expires_at, last_renewal_notified_at, status")
          .eq("status", "approved")
          .lte("expires_at", in30)
          .gt("expires_at", nowIso);

        for (const row of idExpiring ?? []) {
          const lastN = row.last_renewal_notified_at
            ? new Date(row.last_renewal_notified_at)
            : null;
          if (lastN && now.getTime() - lastN.getTime() < 7 * 86400_000) continue;
          await sendNotification({
            userId: row.user_id,
            kind: "warning",
            titleKey: "notif_verif_renewal_title",
            bodyKey: "notif_verif_renewal_body",
            params: { date: new Date(row.expires_at!).toISOString().slice(0, 10) },
            link: "/verification",
          });
          await supabaseAdmin
            .from("identity_verifications")
            .update({ last_renewal_notified_at: nowIso })
            .eq("id", row.id);
          notified++;
        }

        const { data: idExpired } = await supabaseAdmin
          .from("identity_verifications")
          .select("id, user_id")
          .eq("status", "approved")
          .lte("expires_at", nowIso);

        for (const row of idExpired ?? []) {
          await supabaseAdmin
            .from("identity_verifications")
            .update({ status: "needs_more" })
            .eq("id", row.id);
          await supabaseAdmin
            .from("profiles")
            .update({ verification_status: "pending", verified_badge: false })
            .eq("id", row.user_id);
          await sendNotification({
            userId: row.user_id,
            kind: "warning",
            titleKey: "notif_verif_expired_title",
            bodyKey: "notif_verif_expired_body",
            link: "/verification",
          });
          expired++;
        }

        // -- CPS --
        const { data: cpsExpiring } = await supabaseAdmin
          .from("cps_credentials")
          .select("id, user_id, expires_at, last_renewal_notified_at, status")
          .eq("status", "verified")
          .lte("expires_at", in30)
          .gt("expires_at", nowIso);

        for (const row of cpsExpiring ?? []) {
          const lastN = row.last_renewal_notified_at
            ? new Date(row.last_renewal_notified_at)
            : null;
          if (lastN && now.getTime() - lastN.getTime() < 7 * 86400_000) continue;
          await sendNotification({
            userId: row.user_id,
            kind: "warning",
            titleKey: "notif_cps_renewal_title",
            bodyKey: "notif_cps_renewal_body",
            params: { date: new Date(row.expires_at!).toISOString().slice(0, 10) },
            link: "/security",
          });
          await supabaseAdmin
            .from("cps_credentials")
            .update({ last_renewal_notified_at: nowIso })
            .eq("id", row.id);
          notified++;
        }

        const { data: cpsExpired } = await supabaseAdmin
          .from("cps_credentials")
          .select("id, user_id")
          .eq("status", "verified")
          .lte("expires_at", nowIso);

        for (const row of cpsExpired ?? []) {
          await supabaseAdmin
            .from("cps_credentials")
            .update({ status: "pending" })
            .eq("id", row.id);
          await sendNotification({
            userId: row.user_id,
            kind: "warning",
            titleKey: "notif_cps_expired_title",
            bodyKey: "notif_cps_expired_body",
            link: "/security",
          });
          expired++;
        }

        return Response.json({ ok: true, notified, expired });
      },
    },
  },
});
