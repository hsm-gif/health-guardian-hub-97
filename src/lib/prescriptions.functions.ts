import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createHash, randomBytes } from "crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Signe une ordonnance : génère un qr_token unique, un hash SHA-256
 * du contenu signé et horodate la signature. Seul le médecin auteur peut signer.
 */
export const signPrescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ prescriptionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: presc, error: fetchErr } = await supabase
      .from("prescriptions")
      .select("*")
      .eq("id", data.prescriptionId)
      .single();

    if (fetchErr || !presc) throw new Error("Ordonnance introuvable");
    if (presc.doctor_id !== userId) throw new Error("Non autorisé");
    if (presc.signed_at) {
      return {
        qr_token: presc.qr_token as string,
        signed_at: presc.signed_at as string,
        already_signed: true,
      };
    }

    const token = randomBytes(24).toString("base64url");
    const signedAt = new Date().toISOString();

    const payload = JSON.stringify({
      id: presc.id,
      patient_id: presc.patient_id,
      doctor_id: presc.doctor_id,
      medication: presc.medication,
      dosage: presc.dosage,
      frequency: presc.frequency,
      duration: presc.duration,
      notes: presc.notes,
      signed_at: signedAt,
    });
    const hash = createHash("sha256").update(payload).digest("hex");

    const { error: updErr } = await supabase
      .from("prescriptions")
      .update({
        qr_token: token,
        signed_at: signedAt,
        signature_hash: hash,
      })
      .eq("id", data.prescriptionId);

    if (updErr) throw new Error(updErr.message);

    return { qr_token: token, signed_at: signedAt, already_signed: false };
  });

/**
 * Révoque une ordonnance signée (perte, erreur médicale, etc.).
 */
export const revokePrescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        prescriptionId: z.string().uuid(),
        reason: z.string().min(3).max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: presc, error: fetchErr } = await supabase
      .from("prescriptions")
      .select("doctor_id, signed_at, revoked_at")
      .eq("id", data.prescriptionId)
      .single();

    if (fetchErr || !presc) throw new Error("Ordonnance introuvable");
    if (presc.doctor_id !== userId) throw new Error("Non autorisé");
    if (!presc.signed_at) throw new Error("Ordonnance non signée");
    if (presc.revoked_at) throw new Error("Déjà révoquée");

    const { error: updErr } = await supabase
      .from("prescriptions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: data.reason,
      })
      .eq("id", data.prescriptionId);

    if (updErr) throw new Error(updErr.message);
    return { ok: true };
  });
