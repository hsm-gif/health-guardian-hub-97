// Links patient records to an account by its VERIFIED phone only
// (docs/PLAN-PERFECTIONNEMENT.md, P1 / S10). Server only: uses the service role.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeDzPhone } from "@/lib/sms/provider";
import { phoneVariants } from "@/lib/phone-verification";

/**
 * Links the unlinked records and appointments carrying the account's phone,
 * only when that phone is the verified one. Safe to call on every visit.
 */
export async function linkRecordsToVerifiedPhone(uid: string) {
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("phone,phone_verified")
    .eq("id", uid)
    .maybeSingle();
  const phone = normalizeDzPhone(profile?.phone ?? "");
  const phoneVerified = !!phone && phone === profile?.phone_verified;
  if (!phoneVerified) {
    return { phoneVerified: false, hasPhone: !!phone, linkedPatients: 0, linkedAppointments: 0 };
  }

  const variants = phoneVariants(phone, profile?.phone);
  const { data: linkedPatients } = await supabaseAdmin
    .from("patients")
    .update({ user_id: uid })
    .in("phone", variants)
    .is("user_id", null)
    .select("id");

  const { data: myPatients } = await supabaseAdmin.from("patients").select("id").eq("user_id", uid);
  let linkedAppointments = 0;
  for (const p of myPatients ?? []) {
    const { data: updated } = await supabaseAdmin
      .from("appointments")
      .update({ patient_id: p.id })
      .in("patient_phone", variants)
      .is("patient_id", null)
      .select("id");
    linkedAppointments += updated?.length ?? 0;
  }
  return {
    phoneVerified: true,
    hasPhone: true,
    linkedPatients: linkedPatients?.length ?? 0,
    linkedAppointments,
  };
}
