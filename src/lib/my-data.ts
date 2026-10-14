// "Mes données" (loi 18-07, step É4): consent purposes and the personal data
// export (portability). collectMyData takes the database client as a parameter
// so tests/unit/my-data.test.mjs can run it against an in-memory fake.
import type { SupabaseClient } from "@supabase/supabase-js";

/** Purposes a user can grant or withdraw. Enforced: ai_assistance, sms_reminders. */
export const CONSENT_PURPOSES = [
  "ai_assistance",
  "sms_reminders",
  "marketing",
  "research",
] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Columns never exported: credentials, access tokens, PIN hashes. */
const SECRET_COLUMN = /token|secret|password|pin_hash|api_key|private_key/i;

export function redactSecrets<T extends Record<string, unknown>>(row: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(row).filter(([k]) => !SECRET_COLUMN.test(k)),
  ) as Partial<T>;
}

/** Tables keyed by the account itself, and the column holding the user id. */
export const ACCOUNT_SOURCES: ReadonlyArray<[table: string, column: string]> = [
  ["user_roles", "user_id"],
  ["user_subscriptions", "user_id"],
  ["subscription_payments", "user_id"],
  ["payment_transactions", "user_id"],
  ["user_consents", "user_id"],
  ["consent_events", "user_id"],
  ["notifications", "user_id"],
  ["user_devices", "user_id"],
  ["identity_verifications", "user_id"],
  ["teleconsultations", "patient_id"],
  ["service_requests", "patient_user_id"],
  ["social_posts", "author_id"],
  ["blog_comments", "author_id"],
  ["messages", "sender_id"],
  ["support_tickets", "user_id"],
  ["wishlist_items", "user_id"],
  ["cart_items", "user_id"],
];

/** Medical tables keyed by patients.id, for the patient records linked to the account. */
export const PATIENT_SOURCES: readonly string[] = [
  "appointments",
  "visits",
  "medical_history",
  "diagnoses",
  "prescriptions",
  "prescription_items",
  "lab_samples",
  "medical_files",
  "invoices",
  "scribe_sessions",
  "waitlist_entries",
];

/** Rows per table: enough for a person's history, bounded for the response size. */
const MAX_ROWS = 5000;

export async function collectMyData(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any>,
  userId: string,
  now: Date = new Date(),
) {
  const clean = (rows: Record<string, unknown>[] | null) => (rows ?? []).map(redactSecrets);

  const { data: profile } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  const { data: patients } = await db
    .from("patients")
    .select("*")
    .eq("user_id", userId)
    .limit(MAX_ROWS);
  const patientIds = (patients ?? []).map((p: { id: string }) => p.id);

  const account: Record<string, unknown[]> = {};
  for (const [table, column] of ACCOUNT_SOURCES) {
    const { data, error } = await db.from(table).select("*").eq(column, userId).limit(MAX_ROWS);
    // A table missing on an older database must not block the whole export.
    account[table] = error ? [] : clean(data);
  }

  const medical: Record<string, unknown[]> = { patients: clean(patients) };
  for (const table of PATIENT_SOURCES) {
    if (!patientIds.length) {
      medical[table] = [];
      continue;
    }
    const { data, error } = await db
      .from(table)
      .select("*")
      .in("patient_id", patientIds)
      .limit(MAX_ROWS);
    medical[table] = error ? [] : clean(data);
  }

  return {
    format: "medilink-personal-data/1",
    generated_at: now.toISOString(),
    user_id: userId,
    profile: profile ? redactSecrets(profile) : null,
    account,
    medical,
    note: "Fichiers médicaux : seules leurs métadonnées figurent ici ; téléchargez-les depuis votre dossier.",
  };
}
