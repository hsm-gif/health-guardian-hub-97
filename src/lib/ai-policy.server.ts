// Clinical AI governance (step É4): a clinic can turn clinical AI off for its
// doctors (clinics.ai_enabled, SQL function clinical_ai_allowed). Every server
// function that sends patient data to an AI model calls this first.
import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_DISABLED_BY_CLINIC } from "@/lib/ai-errors";

export { AI_DISABLED_BY_CLINIC };

export async function clinicalAiAllowed(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  userId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("clinical_ai_allowed", { _user_id: userId });
  if (error) throw new Error(error.message);
  return data !== false;
}

export async function assertClinicalAiAllowed(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  userId: string,
): Promise<void> {
  if (!(await clinicalAiAllowed(supabase, userId))) throw new Error(AI_DISABLED_BY_CLINIC);
}
