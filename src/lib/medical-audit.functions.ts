import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Enregistre un événement médical sensible (consultation dossier, export FHIR,
 * ouverture viewer DICOM, override d'alerte interaction, ...).
 */
export const logMedicalAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      action: z.string().min(1).max(80),
      patientId: z.string().uuid().optional(),
      clinicId: z.string().uuid().optional(),
      resourceType: z.string().max(80).optional(),
      resourceId: z.string().max(120).optional(),
      reason: z.string().max(500).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.rpc("log_medical_audit", {
      _action: data.action,
      _patient_id: data.patientId ?? null,
      _clinic_id: data.clinicId ?? null,
      _resource_type: data.resourceType ?? null,
      _resource_id: data.resourceId ?? null,
      _before: null,
      _after: null,
      _reason: data.reason ?? null,
      _ip: null,
      _user_agent: null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMedicalAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      patientId: z.string().uuid().optional(),
      actorId: z.string().uuid().optional(),
      action: z.string().max(80).optional(),
      limit: z.number().int().min(1).max(500).default(100),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let q = supabase
      .from("medical_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.patientId) q = q.eq("patient_id", data.patientId);
    if (data.actorId) q = q.eq("actor_id", data.actorId);
    if (data.action) q = q.eq("action", data.action);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });
