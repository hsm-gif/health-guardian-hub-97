// Waitlist offers (É5 / 3.2). When an appointment is cancelled, the database
// creates offers for the next patients on the waitlist
// (promote_waitlist_on_cancel). This sends each new offer by SMS with its
// acceptance link (/w/<token>). Takes the database client as a parameter for
// tests/unit/slots.test.mjs.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SmsProvider } from "@/lib/sms/provider";
import { sendSms } from "@/lib/sms/send";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

/** "mardi 20 octobre à 09:30", in Algerian time. */
export function offerSlotLabel(slotAt: string): string {
  return new Date(slotAt).toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Algiers",
  });
}

export async function sendPendingWaitlistOffers(
  db: Db,
  provider: SmsProvider,
  siteUrl: string,
  now: Date = new Date(),
) {
  const { data: offers } = await db
    .from("waitlist_offers")
    .select(
      "id, token, slot_at, doctor_id, expires_at, waitlist_entries(patient_phone, patient_name)",
    )
    .eq("status", "sent")
    .is("sms_message_id", null)
    .limit(50);

  let sent = 0;
  for (const o of offers ?? []) {
    if (Date.parse(o.expires_at) <= now.getTime()) continue;
    const entry = (
      Array.isArray(o.waitlist_entries) ? o.waitlist_entries[0] : o.waitlist_entries
    ) as { patient_phone: string; patient_name: string } | null;
    if (!entry?.patient_phone) continue;
    // Waiting-list entries are a name and a phone number, without an account:
    // French, the SMS default (src/lib/sms/send.ts, recipientLanguage).
    const body = `Un créneau s'est libéré : ${offerSlotLabel(o.slot_at)}. Réservez-le dans les 30 min : ${siteUrl}/w/${o.token}`;
    const { id } = await sendSms(
      db,
      provider,
      {
        clinicId: o.doctor_id,
        createdBy: o.doctor_id,
        toPhone: entry.patient_phone,
        toName: entry.patient_name,
        body,
        kind: "waitlist_offer",
        relatedType: "waitlist_offer",
        relatedId: o.id,
      },
      now,
    );
    await db.from("waitlist_offers").update({ sms_message_id: id }).eq("id", o.id);
    sent++;
  }
  return sent;
}
