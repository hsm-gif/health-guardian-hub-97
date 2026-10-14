import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getSmsProvider } from "@/lib/sms/provider";
import { dispatchQueuedSms, sendSms, smsRemindersAllowed } from "@/lib/sms/send";
import { sendPendingWaitlistOffers } from "@/lib/waitlist-offers";
import { checkCronAuth } from "@/lib/cron-auth.server";

// Cron-triggered (every 5 min): sends appointment reminders whose scheduled_at
// <= now(), then the SMS queued by clinics (campaigns, lab result PINs). Goes
// through the SmsProvider of SMS_PROVIDER: "log" (default) only records them.
// Also sends the new waitlist offers (slot freed by a cancellation).
export const Route = createFileRoute("/api/public/hooks/sms-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkCronAuth(request);
        if (denied) return denied;
        const provider = getSmsProvider();
        const { data: due, error } = await supabaseAdmin
          .from("appointment_reminders")
          .select(
            "id, kind, appointment_id, appointments!inner(id, doctor_id, patient_id, patient_name, patient_phone, requested_at, service_type)",
          )
          .eq("status", "pending")
          .lte("scheduled_at", new Date().toISOString())
          .limit(50);
        if (error)
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
          });

        let sent = 0;
        for (const r of due ?? []) {
          const appt = (
            r as {
              appointments: {
                doctor_id: string;
                patient_id: string | null;
                patient_name: string;
                patient_phone: string;
                requested_at: string;
                service_type: string;
              };
            }
          ).appointments;
          // Consent withdrawn in "Mes données" (loi 18-07): no reminder SMS.
          if (!(await smsRemindersAllowed(supabaseAdmin, { patientId: appt.patient_id }))) {
            await supabaseAdmin
              .from("appointment_reminders")
              .update({ status: "cancelled", last_error: "Consentement SMS retiré" })
              .eq("id", r.id);
            continue;
          }
          const when = new Date(appt.requested_at);
          const dateStr = when.toLocaleString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          });
          const isVisio = appt.service_type === "teleconsultation";
          const body =
            r.kind === "day_before"
              ? `Rappel: vous avez RDV demain (${dateStr}). ${isVisio ? "Lien visio dans votre espace." : ""} Pour annuler, contactez le cabinet.`
              : `Rappel: votre RDV est dans 2h (${dateStr}). ${isVisio ? "Rejoignez la visio depuis votre espace." : "À tout à l'heure."}`;

          let sms: Awaited<ReturnType<typeof sendSms>>;
          try {
            sms = await sendSms(supabaseAdmin, provider, {
              clinicId: appt.doctor_id, // owner ref
              createdBy: appt.doctor_id,
              toPhone: appt.patient_phone,
              toName: appt.patient_name,
              body,
              kind: `reminder_${r.kind}`,
              relatedType: "appointment",
              relatedId: r.appointment_id,
            });
          } catch (e) {
            sms = { id: "", result: { status: "failed", error: (e as Error).message } };
          }

          if (sms.result.status === "failed") {
            await supabaseAdmin
              .from("appointment_reminders")
              .update({
                status: "failed",
                attempts: 1,
                last_error: sms.result.error,
                sms_message_id: sms.id || null,
              })
              .eq("id", r.id);
            continue;
          }

          await supabaseAdmin
            .from("appointment_reminders")
            .update({
              status: "sent",
              attempts: 1,
              sms_message_id: sms.id,
            })
            .eq("id", r.id);
          sent++;
        }

        const queued = await dispatchQueuedSms(supabaseAdmin, provider);
        const siteUrl = (process.env.PUBLIC_SITE_URL ?? new URL(request.url).origin).replace(
          /\/$/,
          "",
        );
        const waitlistOffers = await sendPendingWaitlistOffers(supabaseAdmin, provider, siteUrl);

        return new Response(
          JSON.stringify({ ok: true, processed: due?.length ?? 0, sent, queued, waitlistOffers }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
