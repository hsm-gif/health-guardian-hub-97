import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Daily cron — notifies users whose verifications/CPS expire within 30 days
// and marks already-expired records.
export const Route = createFileRoute("/api/public/hooks/verifications-expiry")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("apikey") ?? request.headers.get("authorization");
        if (!authHeader) return new Response("Unauthorized", { status: 401 });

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
          await supabaseAdmin.from("notifications").insert({
            user_id: row.user_id,
            kind: "warning",
            title: "Recertification annuelle requise",
            body: `Votre vérification d'identité expire le ${new Date(row.expires_at!).toLocaleDateString("fr-FR")}. Renouvelez-la pour conserver votre badge.`,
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
          await supabaseAdmin.from("notifications").insert({
            user_id: row.user_id,
            kind: "warning",
            title: "Vérification expirée",
            body: "Votre vérification d'identité annuelle est expirée. Veuillez la refaire.",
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
          await supabaseAdmin.from("notifications").insert({
            user_id: row.user_id,
            kind: "warning",
            title: "CPS à renouveler",
            body: `Votre carte CPS expire le ${new Date(row.expires_at!).toLocaleDateString("fr-FR")}. Mettez-la à jour pour conserver vos droits de signature.`,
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
          await supabaseAdmin.from("notifications").insert({
            user_id: row.user_id,
            kind: "warning",
            title: "CPS expirée",
            body: "Votre carte CPS annuelle est expirée. Veuillez la renouveler.",
            link: "/security",
          });
          expired++;
        }

        return Response.json({ ok: true, notified, expired });
      },
    },
  },
});
