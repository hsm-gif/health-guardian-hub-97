import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function notify(userId: string, title: string, body: string, link: string) {
  await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    kind: "teleconsultation",
    title,
    body,
    link,
  });
}

export const Route = createFileRoute("/api/public/hooks/teleconsultation-reminders")({
  server: {
    handlers: {
      POST: async () => {
        const now = Date.now();
        const in24hStart = new Date(now + 23 * 60 * 60 * 1000).toISOString();
        const in24hEnd = new Date(now + 25 * 60 * 60 * 1000).toISOString();
        const in15mStart = new Date(now + 10 * 60 * 1000).toISOString();
        const in15mEnd = new Date(now + 20 * 60 * 1000).toISOString();

        const results = { sent24h: 0, sent15m: 0 };

        // 24h reminders
        const { data: r24 } = await supabaseAdmin
          .from("teleconsultations")
          .select("id,title,scheduled_at,doctor_id,patient_id,patient_name")
          .eq("status", "scheduled")
          .eq("reminder_sent_24h", false)
          .gte("scheduled_at", in24hStart)
          .lte("scheduled_at", in24hEnd);

        for (const tc of r24 ?? []) {
          const when = new Date(tc.scheduled_at!).toLocaleString("fr-FR");
          const subject = tc.title ?? "Téléconsultation";
          await notify(
            tc.doctor_id,
            "Rappel : téléconsultation demain",
            `${subject} avec ${tc.patient_name ?? "patient"} — ${when}`,
            `/teleconsultation/${tc.id}`,
          );
          if (tc.patient_id) {
            await notify(
              tc.patient_id,
              "Rappel : téléconsultation demain",
              `${subject} — ${when}`,
              `/teleconsultation/${tc.id}`,
            );
          }
          await supabaseAdmin
            .from("teleconsultations")
            .update({ reminder_sent_24h: true })
            .eq("id", tc.id);
          results.sent24h++;
        }

        // 15 min reminders
        const { data: r15 } = await supabaseAdmin
          .from("teleconsultations")
          .select("id,title,scheduled_at,doctor_id,patient_id,patient_name")
          .eq("status", "scheduled")
          .eq("reminder_sent_15m", false)
          .gte("scheduled_at", in15mStart)
          .lte("scheduled_at", in15mEnd);

        for (const tc of r15 ?? []) {
          const subject = tc.title ?? "Téléconsultation";
          await notify(
            tc.doctor_id,
            "Téléconsultation imminente",
            `${subject} avec ${tc.patient_name ?? "patient"} dans ~15 min`,
            `/teleconsultation/${tc.id}`,
          );
          if (tc.patient_id) {
            await notify(
              tc.patient_id,
              "Téléconsultation imminente",
              `${subject} dans ~15 min — préparez-vous`,
              `/teleconsultation/${tc.id}`,
            );
          }
          await supabaseAdmin
            .from("teleconsultations")
            .update({ reminder_sent_15m: true })
            .eq("id", tc.id);
          results.sent15m++;
        }

        return Response.json({ ok: true, ...results });
      },
    },
  },
});
