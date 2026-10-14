// Clinical AI governance (step É4). Two locks, both checked on the server
// before any patient data is sent to an AI model:
//  - the doctor's clinics: clinics.ai_enabled (SQL clinical_ai_allowed);
//  - the patient: consent "ai_assistance" withdrawn in "Mes données"
//    (SQL patient_ai_allowed, loi 18-07).
import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_DISABLED_BY_CLINIC, AI_REFUSED_BY_PATIENT } from "@/lib/ai-errors";

export { AI_DISABLED_BY_CLINIC, AI_REFUSED_BY_PATIENT };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

export async function clinicalAiAllowed(supabase: Db, userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("clinical_ai_allowed", { _user_id: userId });
  if (error) throw new Error(error.message);
  return data !== false;
}

async function patientAiAllowed(supabase: Db, patientId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("patient_ai_allowed", { _patient_id: patientId });
  if (error) throw new Error(error.message);
  return data !== false;
}

/** Returns the refusal code, or null when AI may process this patient's data. */
export async function clinicalAiRefusal(
  supabase: Db,
  userId: string,
  patientId?: string,
): Promise<string | null> {
  if (!(await clinicalAiAllowed(supabase, userId))) return AI_DISABLED_BY_CLINIC;
  if (patientId && !(await patientAiAllowed(supabase, patientId))) return AI_REFUSED_BY_PATIENT;
  return null;
}

export async function assertClinicalAiAllowed(
  supabase: Db,
  userId: string,
  patientId?: string,
): Promise<void> {
  const refusal = await clinicalAiRefusal(supabase, userId, patientId);
  if (refusal) throw new Error(refusal);
}
