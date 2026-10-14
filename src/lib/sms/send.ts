// Sends SMS through the configured SmsProvider and records each one in
// sms_messages. Takes the database client as a parameter so the unit tests can
// use an in-memory fake (tests/unit/sms.test.mjs).
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeDzPhone, type SmsProvider, type SmsSendResult } from "./provider";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

export type OutgoingSms = {
  clinicId: string;
  createdBy: string;
  toPhone: string;
  toName?: string | null;
  body: string;
  kind: string;
  relatedType?: string | null;
  relatedId?: string | null;
};

/** SMS segments are 160 GSM characters; the platform caps a message at two. */
export const SMS_MAX_LENGTH = 320;

async function deliver(
  provider: SmsProvider,
  toPhone: string,
  body: string,
): Promise<SmsSendResult> {
  const to = normalizeDzPhone(toPhone);
  if (!to) return { status: "failed", error: "Numéro invalide" };
  try {
    return await provider.send({ to, body: body.slice(0, SMS_MAX_LENGTH) });
  } catch (e) {
    return { status: "failed", error: (e as Error).message };
  }
}

function rowFields(result: SmsSendResult, now: Date) {
  return {
    status: result.status,
    error: result.status === "failed" ? result.error : null,
    sent_at: result.status === "failed" ? null : now.toISOString(),
  };
}

/** Sends one message now and logs it. Returns the sms_messages id and outcome. */
export async function sendSms(
  db: Db,
  provider: SmsProvider,
  sms: OutgoingSms,
  now: Date = new Date(),
) {
  const result = await deliver(provider, sms.toPhone, sms.body);
  const { data, error } = await db
    .from("sms_messages")
    .insert({
      clinic_id: sms.clinicId,
      created_by: sms.createdBy,
      to_phone: sms.toPhone,
      to_name: sms.toName ?? null,
      body: sms.body.slice(0, SMS_MAX_LENGTH),
      kind: sms.kind,
      related_type: sms.relatedType ?? null,
      related_id: sms.relatedId ?? null,
      ...rowFields(result, now),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id as string, result };
}

/**
 * Sends the messages queued by clinics (SMS campaigns, lab result PINs). Each row
 * is claimed ("queued" -> "sending") before sending, so two overlapping cron runs
 * never send the same SMS twice.
 */
export async function dispatchQueuedSms(
  db: Db,
  provider: SmsProvider,
  limit = 100,
  now: Date = new Date(),
) {
  const { data: queued } = await db
    .from("sms_messages")
    .select("id, to_phone, body")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(limit);

  const counts = { sent: 0, simulated: 0, failed: 0 };
  for (const row of queued ?? []) {
    const { data: claimed } = await db
      .from("sms_messages")
      .update({ status: "sending" })
      .eq("id", row.id)
      .eq("status", "queued")
      .select("id");
    if (!claimed?.length) continue;

    const result = await deliver(provider, row.to_phone, row.body);
    await db.from("sms_messages").update(rowFields(result, now)).eq("id", row.id);
    counts[result.status]++;
  }
  return counts;
}
