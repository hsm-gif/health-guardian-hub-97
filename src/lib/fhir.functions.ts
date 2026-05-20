import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildPatientBundle } from "@/lib/fhir-mapping";

// Export a patient as a FHIR Bundle (Patient + Encounter[] + MedicationRequest[])
export const exportPatientFhir = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ patientId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: patient, error: pErr } = await supabase
      .from("patients")
      .select("*")
      .eq("id", data.patientId)
      .single();
    if (pErr || !patient) throw new Error("Patient introuvable");
    if (patient.doctor_id !== userId && patient.user_id !== userId) {
      throw new Error("Accès refusé");
    }

    const { data: visits } = await supabase
      .from("visits")
      .select("*")
      .eq("patient_id", data.patientId)
      .order("visit_date", { ascending: false });

    const { data: prescriptions } = await supabase
      .from("prescriptions")
      .select("*")
      .eq("patient_id", data.patientId)
      .order("created_at", { ascending: false });

    return {
      bundle: buildPatientBundle({
        patient: patient as any,
        visits: (visits as any) ?? [],
        prescriptions: (prescriptions as any) ?? [],
      }),
    };
  });

// ---- FHIR partner management (platform admin) ----

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const listFhirPartners = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("fhir_partners")
      .select("id,name,api_key_prefix,scopes,active,last_used_at,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });

export const createFhirPartner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().min(1).max(120),
      scopes: z.array(z.string().min(1).max(64)).min(1).max(20),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Generate a random API key
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const apiKey = `fhir_${raw}`;
    const hash = await sha256Hex(apiKey);
    const { data: row, error } = await supabase
      .from("fhir_partners")
      .insert({
        name: data.name,
        scopes: data.scopes,
        api_key_hash: hash,
        api_key_prefix: apiKey.slice(0, 12),
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { partner: row, apiKey };
  });

export const setFhirPartnerActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ id: z.string().uuid(), active: z.boolean() }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("fhir_partners")
      .update({ active: data.active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Helper for public routes — verifies a Bearer key against fhir_partners
export async function verifyFhirPartnerKey(
  bearer: string | null,
): Promise<{ id: string; name: string; scopes: string[] } | null> {
  if (!bearer) return null;
  const token = bearer.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const hash = await sha256Hex(token);
  const { data } = await supabaseAdmin
    .from("fhir_partners")
    .select("id,name,scopes,active")
    .eq("api_key_hash", hash)
    .maybeSingle();
  if (!data || !data.active) return null;
  await supabaseAdmin
    .from("fhir_partners")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);
  return { id: data.id, name: data.name, scopes: data.scopes as string[] };
}
