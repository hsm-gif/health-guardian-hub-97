import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  findInteractions,
  type InteractionRule,
  type MedicationRef,
} from "@/lib/medications/interactions";

/**
 * Interactions of the prescriptions of a visit (docs/PLAN-PERFECTIONNEMENT.md,
 * P4 / M2): between themselves and with the patient's other current
 * prescriptions, by DCI and ATC class of the reference
 * (src/lib/medications/interactions.ts, rules of drug_interaction_rules).
 * New alerts are stored in prescription_alerts, shown in the prescriptions
 * tab. Runs with the doctor's session: RLS applies.
 */
export const checkVisitInteractions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ visitId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: visit } = await supabase
      .from("visits")
      .select("id, patient_id")
      .eq("id", data.visitId)
      .maybeSingle();
    if (!visit) throw new Error("err_not_found");

    const { data: prescriptions } = await supabase
      .from("prescriptions")
      .select("id, visit_id, medication")
      .eq("patient_id", visit.patient_id)
      .is("revoked_at", null);
    const all = prescriptions ?? [];
    const fresh = all.filter((p) => p.visit_id === visit.id);
    if (!fresh.length) return { alerts: [] };

    // DCI and ATC of the lines linked to the reference.
    const { data: items } = await supabase
      .from("prescription_items")
      .select("prescription_id, medication:standard_medications(generic_name, atc_class)")
      .in(
        "prescription_id",
        all.map((p) => p.id),
      );
    const refOf = new Map<string, { dci: string | null; atc: string | null }>();
    for (const it of items ?? []) {
      const m = it.medication as { generic_name: string; atc_class: string | null } | null;
      if (it.prescription_id && m)
        refOf.set(it.prescription_id, { dci: m.generic_name, atc: m.atc_class });
    }
    const toRef = (p: { id: string; medication: string }): MedicationRef & { id: string } => ({
      id: p.id,
      label: p.medication,
      dci: refOf.get(p.id)?.dci ?? null,
      atc: refOf.get(p.id)?.atc ?? null,
    });
    const prescribed = fresh.map(toRef);
    const current = all.filter((p) => p.visit_id !== visit.id).map(toRef);

    const { data: rules } = await supabase
      .from("drug_interaction_rules")
      .select("drug_a, drug_b, atc_a, atc_b, severity, level, mechanism, advice, source")
      .eq("active", true);
    const found = findInteractions(prescribed, current, (rules ?? []) as InteractionRule[]);
    if (!found.length) return { alerts: [] };

    // One alert per pair and prescription, even when the check runs twice.
    const { data: existing } = await supabase
      .from("prescription_alerts")
      .select("prescription_id, drug_a, drug_b")
      .in(
        "prescription_id",
        prescribed.map((p) => p.id),
      );
    const known = new Set(
      (existing ?? []).map((e) => `${e.prescription_id}|${e.drug_a}|${e.drug_b}`),
    );
    const rows = found
      .map((a) => {
        const prescriptionId = prescribed.find((p) => p.label === a.a)?.id ?? prescribed[0].id;
        const message = [a.rule.mechanism, a.rule.advice, a.rule.source && `(${a.rule.source})`]
          .filter(Boolean)
          .join(" — ");
        return {
          prescription_id: prescriptionId,
          patient_id: visit.patient_id,
          doctor_id: userId,
          severity: a.severity,
          drug_a: a.a,
          drug_b: a.b,
          message: message || "—",
        };
      })
      .filter((r) => !known.has(`${r.prescription_id}|${r.drug_a}|${r.drug_b}`));
    if (!rows.length) return { alerts: [] };
    const { data: inserted, error } = await supabase
      .from("prescription_alerts")
      .insert(rows)
      .select();
    if (error) throw new Error(error.message);
    return { alerts: inserted ?? [] };
  });

export const acknowledgePrescriptionAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      reason: z.string().min(3).max(500),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("prescription_alerts")
      .update({
        acknowledged_by: userId,
        acknowledged_at: new Date().toISOString(),
        override_reason: data.reason,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listPatientAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ patientId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("prescription_alerts")
      .select("*")
      .eq("patient_id", data.patientId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });
