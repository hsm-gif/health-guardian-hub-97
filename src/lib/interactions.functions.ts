import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Normalise un nom de molécule pour comparaison (minuscule + sans accents).
 */
function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Vérifie les interactions entre la nouvelle prescription et les prescriptions
 * actives du patient à partir de la table locale `drug_interaction_rules`.
 * Insère les alertes détectées dans `prescription_alerts`.
 */
export const checkPrescriptionInteractions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      prescriptionId: z.string().uuid(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: rx, error: rxErr } = await supabase
      .from("prescriptions")
      .select("id,patient_id,doctor_id,medication,revoked_at")
      .eq("id", data.prescriptionId)
      .single();
    if (rxErr || !rx) throw new Error("Prescription introuvable");

    const { data: actives } = await supabase
      .from("prescriptions")
      .select("medication")
      .eq("patient_id", rx.patient_id)
      .is("revoked_at", null)
      .neq("id", rx.id);

    const target = norm(rx.medication);
    const others = (actives ?? []).map((r: any) => norm(r.medication)).filter(Boolean);
    if (!others.length) return { alerts: [] };

    const { data: rules } = await supabase
      .from("drug_interaction_rules")
      .select("drug_a,drug_b,severity,mechanism,advice")
      .eq("active", true);

    const matches: any[] = [];
    for (const r of rules ?? []) {
      const a = norm(r.drug_a);
      const b = norm(r.drug_b);
      const hit =
        (target.includes(a) && others.some((o) => o.includes(b))) ||
        (target.includes(b) && others.some((o) => o.includes(a)));
      if (hit) {
        matches.push({
          prescription_id: rx.id,
          patient_id: rx.patient_id,
          doctor_id: userId,
          severity: r.severity,
          drug_a: r.drug_a,
          drug_b: r.drug_b,
          message: `${r.mechanism ?? "Interaction"} — ${r.advice ?? ""}`.trim(),
        });
      }
    }

    if (!matches.length) return { alerts: [] };
    const { data: inserted, error: insErr } = await supabase
      .from("prescription_alerts")
      .insert(matches)
      .select();
    if (insErr) throw new Error(insErr.message);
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
