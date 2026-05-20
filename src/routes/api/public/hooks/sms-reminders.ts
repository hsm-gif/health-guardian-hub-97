import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Cron-triggered: dispatch pending reminders whose scheduled_at <= now()
// SIMULATION MODE: we log the SMS into sms_messages but do not actually send.
export const Route = createFileRoute("/api/public/hooks/sms-reminders")({
  server: {
    handlers: {
      POST: async () => {
        const { data: due, error } = await supabaseAdmin
          .from("appointment_reminders")
          .select(
            "id, kind, appointment_id, appointments!inner(id, doctor_id, patient_name, patient_phone, requested_at, service_type)",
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
          const appt = (r as { appointments: { doctor_id: string; patient_name: string; patient_phone: string; requested_at: string; service_type: string } }).appointments;
          const when = new Date(appt.requested_at);
          const dateStr = when.toLocaleString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          });
          const isVisio = appt.service_type === "teleconsultation";
          const body = r.kind === "day_before"
            ? `Rappel: vous avez RDV demain (${dateStr}). ${isVisio ? "Lien visio dans votre espace." : ""} Pour annuler, contactez le cabinet.`
            : `Rappel: votre RDV est dans 2h (${dateStr}). ${isVisio ? "Rejoignez la visio depuis votre espace." : "À tout à l'heure."}`;

          // Insert sms_messages row (simulation: status='simulated')
          const { data: sms, error: smsErr } = await supabaseAdmin
            .from("sms_messages")
            .insert({
              clinic_id: appt.doctor_id, // owner ref
              created_by: appt.doctor_id,
              to_phone: appt.patient_phone,
              to_name: appt.patient_name,
              body,
              kind: `reminder_${r.kind}`,
              related_type: "appointment",
              related_id: r.appointment_id,
              status: "simulated",
              sent_at: new Date().toISOString(),
            })
            .select()
            .single();

          if (smsErr) {
            await supabaseAdmin
              .from("appointment_reminders")
              .update({
                status: "failed",
                attempts: 1,
                last_error: smsErr.message,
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

        return new Response(
          JSON.stringify({ ok: true, processed: due?.length ?? 0, sent }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
