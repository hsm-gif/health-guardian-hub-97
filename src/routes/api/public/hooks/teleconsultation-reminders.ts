import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getSmsProvider } from "@/lib/sms/provider";
import { recipientLanguage, sendSms, smsRemindersAllowed, type SmsLang } from "@/lib/sms/send";
import { checkCronAuth } from "@/lib/cron-auth.server";
import { sendNotification } from "@/lib/notify.server";
import { smsDate, smsText } from "@/lib/sms/messages.server";
import { log } from "@/lib/log";

type TC = {
  id: string;
  title: string | null;
  scheduled_at: string | null;
  doctor_id: string;
  patient_id: string | null;
  patient_name: string | null;
  patient_email: string | null;
  share_token: string | null;
};

async function sendSmsToPatient(
  origin: string,
  tc: TC,
  key: string,
  params: (lang: SmsLang) => Record<string, string> = () => ({}),
) {
  if (!tc.patient_id) return;
  // Consent withdrawn in "Mes données" (loi 18-07): e-mail only, no SMS.
  if (!(await smsRemindersAllowed(supabaseAdmin, { userId: tc.patient_id }))) return;
  // Resolve patient phone from profiles
  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select("phone")
    .eq("id", tc.patient_id)
    .maybeSingle();
  const phone = prof?.phone as string | null | undefined;
  if (!phone) return;

  const joinUrl = tc.share_token
    ? `${origin}/j/${tc.share_token}`
    : `${origin}/teleconsultation/${tc.id}`;
  // In the patient's language (profiles.ui_language), French by default.
  const lang = await recipientLanguage(supabaseAdmin, { userId: tc.patient_id });
  const body = `${smsText(lang, key, params(lang))} ${joinUrl}`.slice(0, 320);

  await sendSms(supabaseAdmin, getSmsProvider(), {
    clinicId: tc.doctor_id,
    createdBy: tc.doctor_id,
    toPhone: phone,
    toName: tc.patient_name,
    body,
    kind: "teleconsultation_reminder",
    relatedType: "teleconsultation",
    relatedId: tc.id,
  });
}

export const Route = createFileRoute("/api/public/hooks/teleconsultation-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkCronAuth(request);
        if (denied) return denied;
        const origin = new URL(request.url).origin;
        const now = Date.now();
        const in24hStart = new Date(now + 23 * 60 * 60 * 1000).toISOString();
        const in24hEnd = new Date(now + 25 * 60 * 60 * 1000).toISOString();
        const in15mStart = new Date(now + 10 * 60 * 1000).toISOString();
        const in15mEnd = new Date(now + 20 * 60 * 1000).toISOString();

        const results = { sent24h: 0, sent15m: 0, sms: 0 };

        const cols =
          "id,title,scheduled_at,doctor_id,patient_id,patient_name,patient_email,share_token";

        // 24h reminders
        const { data: r24 } = await supabaseAdmin
          .from("teleconsultations")
          .select(cols)
          .eq("status", "scheduled")
          .eq("reminder_sent_24h", false)
          .gte("scheduled_at", in24hStart)
          .lte("scheduled_at", in24hEnd);

        for (const tc of (r24 ?? []) as TC[]) {
          const icsUrl = tc.share_token
            ? `${origin}/api/public/teleconsultations/${tc.id}/ics?token=${tc.share_token}`
            : null;
          const params = {
            subject: tc.title ?? { $t: "notif_subject_tc" },
            patient: tc.patient_name ?? { $t: "notif_patient_generic" },
            date: new Date(tc.scheduled_at!).toISOString(),
            calendar: icsUrl ? { $t: "notif_calendar_line", params: { url: icsUrl } } : "",
          };
          const link = `/teleconsultation/${tc.id}`;
          await sendNotification({
            userId: tc.doctor_id,
            kind: "teleconsultation",
            titleKey: "notif_tc_reminder_title",
            bodyKey: "notif_tc_reminder_doctor_body",
            params,
            link,
          });
          if (tc.patient_id) {
            await sendNotification({
              userId: tc.patient_id,
              kind: "teleconsultation",
              titleKey: "notif_tc_reminder_title",
              bodyKey: "notif_tc_reminder_patient_body",
              params,
              link,
            });
          }
          try {
            await sendSmsToPatient(origin, tc, "sms_tc_reminder", (lang) => ({
              date: smsDate(tc.scheduled_at!, lang),
            }));
            results.sms++;
          } catch (e) {
            log.error("teleconsultation_reminder_sms_failed", e);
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
          .select(cols)
          .eq("status", "scheduled")
          .eq("reminder_sent_15m", false)
          .gte("scheduled_at", in15mStart)
          .lte("scheduled_at", in15mEnd);

        for (const tc of (r15 ?? []) as TC[]) {
          const params = {
            subject: tc.title ?? { $t: "notif_subject_tc" },
            patient: tc.patient_name ?? { $t: "notif_patient_generic" },
          };
          const link = `/teleconsultation/${tc.id}`;
          await sendNotification({
            userId: tc.doctor_id,
            kind: "teleconsultation",
            titleKey: "notif_tc_imminent_title",
            bodyKey: "notif_tc_imminent_doctor_body",
            params,
            link,
          });
          if (tc.patient_id) {
            await sendNotification({
              userId: tc.patient_id,
              kind: "teleconsultation",
              titleKey: "notif_tc_imminent_title",
              bodyKey: "notif_tc_imminent_patient_body",
              params,
              link,
            });
          }
          try {
            await sendSmsToPatient(origin, tc, "sms_tc_imminent");
            results.sms++;
          } catch (e) {
            log.error("teleconsultation_reminder_sms_failed", e);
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
