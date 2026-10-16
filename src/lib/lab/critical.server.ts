// Critical values (docs/LABORATOIRE-PLAN.md, L7): every result at a critical
// value opens an alert for the lab (to call the prescriber and record the
// call) and notifies the treating doctor at once. The notification kind
// "lab_critical" belongs to the "platform" category, which cannot be muted.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendNotification } from "@/lib/notify.server";
import type { CriticalHit } from "./ingest";

export async function raiseCriticalAlerts(hits: CriticalHit[]): Promise<void> {
  for (const hit of hits) {
    let doctorId: string | null = null;
    let patientName = "";
    if (hit.patientId) {
      const { data: p } = await supabaseAdmin
        .from("patients")
        .select("doctor_id,full_name")
        .eq("id", hit.patientId)
        .maybeSingle();
      patientName = p?.full_name ?? "";
      // Patients registered by the lab itself have the technician as owner:
      // only a doctor is alerted as prescriber.
      if (p?.doctor_id) {
        const { data: role } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", p.doctor_id)
          .eq("role", "doctor")
          .maybeSingle();
        if (role) doctorId = p.doctor_id;
      }
    }
    const now = new Date().toISOString();
    await supabaseAdmin.from("lab_critical_alerts").insert({
      clinic_id: hit.clinicId,
      sample_id: hit.sampleId,
      result_id: hit.resultId,
      patient_id: hit.patientId,
      analyte: hit.analyte,
      value: hit.value,
      unit: hit.unit,
      flag: hit.flag,
      doctor_id: doctorId,
      doctor_notified_at: doctorId ? now : null,
    });
    if (doctorId && hit.patientId) {
      await sendNotification({
        userId: doctorId,
        kind: "lab_critical",
        titleKey: "notif_lab_critical_title",
        bodyKey: "notif_lab_critical_body",
        params: {
          patient: patientName,
          analyte: hit.analyte,
          value: `${hit.value}${hit.unit ? ` ${hit.unit}` : ""}`,
        },
        link: `/patients/${hit.patientId}`,
      });
    }
  }
}
