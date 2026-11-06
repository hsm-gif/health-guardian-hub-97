// sms: text messages sent to patients (É10), in the recipient's language
// (src/lib/sms/messages.server.ts). Keep them short: Arabic SMS hold 70
// characters per part.
import type { DictModule } from "./types";

export const sms: DictModule = {
  fr: {
    sms_tc_reminder: "Rappel : téléconsultation le {date}.",
    sms_tc_imminent: "Votre téléconsultation commence dans 15 minutes environ.",
    sms_appt_day_before:
      "Rappel : rendez-vous demain ({date}). Pour annuler, contactez le cabinet.",
    sms_appt_day_before_visio:
      "Rappel : téléconsultation demain ({date}). Le lien est dans votre espace. Pour annuler, contactez le cabinet.",
    sms_appt_2h: "Rappel : votre rendez-vous est dans 2 heures ({date}). À tout à l'heure.",
    sms_appt_2h_visio:
      "Rappel : votre téléconsultation est dans 2 heures ({date}). Rejoignez-la depuis votre espace.",
    sms_waitlist_offer: "Un créneau s'est libéré : {date}. Réservez-le dans les 30 minutes : {url}",
    sms_lab_results: "Vos résultats sont disponibles : {url} - code : {pin} (valable 30 jours).",
    sms_phone_code:
      "MediLink : votre code de vérification est {code}. Il expire dans {minutes} minutes. Ne le communiquez à personne.",
  },
  ar: {
    sms_tc_reminder: "تذكير: استشارة عن بُعد يوم {date}.",
    sms_tc_imminent: "تبدأ استشارتك عن بُعد بعد 15 دقيقة تقريبًا.",
    sms_appt_day_before: "تذكير: موعدك غدًا ({date}). للإلغاء، اتصل بالعيادة.",
    sms_appt_day_before_visio:
      "تذكير: استشارة عن بُعد غدًا ({date}). الرابط في فضائك. للإلغاء، اتصل بالعيادة.",
    sms_appt_2h: "تذكير: موعدك بعد ساعتين ({date}). إلى اللقاء.",
    sms_appt_2h_visio: "تذكير: استشارتك عن بُعد بعد ساعتين ({date}). انضم إليها من فضائك.",
    sms_waitlist_offer: "شغر موعد: {date}. احجزه خلال 30 دقيقة: {url}",
    sms_lab_results: "نتائجك متاحة: {url} - الرمز: {pin} (صالح 30 يومًا).",
    sms_phone_code:
      "MediLink: رمز التحقق الخاص بك هو {code}. ينتهي بعد {minutes} دقائق. لا تشاركه مع أحد.",
  },
  en: {
    sms_tc_reminder: "Reminder: teleconsultation on {date}.",
    sms_tc_imminent: "Your teleconsultation starts in about 15 minutes.",
    sms_appt_day_before: "Reminder: appointment tomorrow ({date}). To cancel, call the practice.",
    sms_appt_day_before_visio:
      "Reminder: teleconsultation tomorrow ({date}). The link is in your space. To cancel, call the practice.",
    sms_appt_2h: "Reminder: your appointment is in 2 hours ({date}). See you soon.",
    sms_appt_2h_visio:
      "Reminder: your teleconsultation is in 2 hours ({date}). Join it from your space.",
    sms_waitlist_offer: "A slot opened up: {date}. Book it within 30 minutes: {url}",
    sms_lab_results: "Your results are available: {url} - code: {pin} (valid 30 days).",
    sms_phone_code:
      "MediLink: your verification code is {code}. It expires in {minutes} minutes. Do not share it.",
  },
};
