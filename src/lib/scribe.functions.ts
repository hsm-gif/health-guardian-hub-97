import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertClinicalAiAllowed, clinicalAiRefusal } from "@/lib/ai-policy.server";

/** Why AI may not process this patient's data (clinic switch, patient consent), or null. */
export const getClinicalAiStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ patientId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => ({
    refusal: await clinicalAiRefusal(context.supabase, context.userId, data.patientId),
  }));

/**
 * Crée une session Scribe (statut "recording"). Le médecin confirme avoir
 * recueilli le consentement du patient : il est horodaté sur la session.
 */
export const createScribeSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        patientId: z.string().uuid(),
        visitId: z.string().uuid().optional(),
        /** The patient agreed to the recording and its AI processing. */
        consent: z.literal(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertClinicalAiAllowed(supabase, userId, data.patientId);
    const { data: row, error } = await supabase
      .from("scribe_sessions")
      .insert({
        patient_id: data.patientId,
        doctor_id: userId,
        visit_id: data.visitId ?? null,
        status: "recording",
        consent_obtained_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

/**
 * Transcrit l'audio via Lovable AI (Gemini 2.5 Pro) et produit
 * une note SOAP structurée + codes CIM-10 suggérés.
 */
export const transcribeAndAnalyze = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        sessionId: z.string().uuid(),
        audioPath: z.string().min(1).max(500),
        mimeType: z.string().min(1).max(100),
        durationSeconds: z.number().int().min(0).max(7200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Vérifier propriété
    const { data: sess, error: fetchErr } = await supabase
      .from("scribe_sessions")
      .select("id, doctor_id, patient_id, consent_obtained_at")
      .eq("id", data.sessionId)
      .single();
    if (fetchErr || !sess) throw new Error("Session introuvable");
    if (sess.doctor_id !== userId) throw new Error("Non autorisé");
    // No audio reaches the AI without the patient's recorded consent.
    if (!sess.consent_obtained_at) throw new Error("Consentement du patient non recueilli");
    await assertClinicalAiAllowed(supabase, userId, sess.patient_id);

    await supabase
      .from("scribe_sessions")
      .update({
        status: "processing",
        audio_path: data.audioPath,
        duration_seconds: data.durationSeconds ?? null,
      })
      .eq("id", data.sessionId);

    try {
      // Télécharger l'audio depuis le bucket privé
      const { data: file, error: dlErr } = await supabase.storage
        .from("medical-files")
        .download(data.audioPath);
      if (dlErr || !file) throw new Error("Audio introuvable");

      const buf = Buffer.from(await file.arrayBuffer());
      const base64 = buf.toString("base64");

      const apiKey = process.env.LOVABLE_API_KEY;
      if (!apiKey) throw new Error("LOVABLE_API_KEY manquant");

      const systemPrompt = `Tu es un scribe médical expert. À partir d'un enregistrement audio d'une consultation médicale (français, arabe ou darija marocaine), tu dois :
1. Transcrire fidèlement la conversation médecin-patient
2. Structurer une note clinique au format SOAP (Subjectif, Objectif, Évaluation, Plan)
3. Suggérer les codes CIM-10 (ICD-10) pertinents

Réponds UNIQUEMENT en JSON valide avec ce schéma exact :
{
  "transcript": "transcription complète",
  "soap": {
    "subjective": "plaintes, antécédents, histoire de la maladie",
    "objective": "examen clinique, signes vitaux, observations",
    "assessment": "diagnostic(s) ou hypothèses diagnostiques",
    "plan": "traitement, examens, suivi"
  },
  "icd10": [
    { "code": "J06.9", "label": "Infection aiguë des voies respiratoires supérieures, sans précision" }
  ]
}`;

      const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-pro",
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Voici l'enregistrement de la consultation. Génère la note SOAP et les codes CIM-10.",
                },
                {
                  type: "input_audio",
                  input_audio: {
                    data: base64,
                    format: data.mimeType.includes("webm")
                      ? "webm"
                      : data.mimeType.includes("mp4") || data.mimeType.includes("m4a")
                        ? "mp4"
                        : data.mimeType.includes("wav")
                          ? "wav"
                          : "webm",
                  },
                },
              ],
            },
          ],
          response_format: { type: "json_object" },
        }),
      });

      if (!resp.ok) {
        const errText = await resp.text();
        if (resp.status === 429) throw new Error("Limite IA atteinte, réessayez plus tard");
        if (resp.status === 402) throw new Error("Crédits IA épuisés, contactez l'admin");
        throw new Error(`Erreur IA (${resp.status}): ${errText.slice(0, 200)}`);
      }

      const result = await resp.json();
      const content = result.choices?.[0]?.message?.content;
      if (!content) throw new Error("Réponse IA vide");

      let parsed: {
        transcript?: string;
        soap?: {
          subjective?: string;
          objective?: string;
          assessment?: string;
          plan?: string;
        };
        icd10?: { code: string; label: string }[];
      };
      try {
        parsed = typeof content === "string" ? JSON.parse(content) : content;
      } catch {
        throw new Error("Réponse IA non-JSON");
      }

      const { error: updErr } = await supabase
        .from("scribe_sessions")
        .update({
          status: "ready",
          transcript: parsed.transcript ?? "",
          soap_subjective: parsed.soap?.subjective ?? "",
          soap_objective: parsed.soap?.objective ?? "",
          soap_assessment: parsed.soap?.assessment ?? "",
          soap_plan: parsed.soap?.plan ?? "",
          icd10_codes: parsed.icd10 ?? [],
        })
        .eq("id", data.sessionId);
      if (updErr) throw new Error(updErr.message);

      return { ok: true as const, sessionId: data.sessionId };
    } catch (e: any) {
      await supabase
        .from("scribe_sessions")
        .update({ status: "error", error_message: e.message ?? "Erreur inconnue" })
        .eq("id", data.sessionId);
      throw e;
    }
  });

/**
 * Applique la note SOAP à une visite : crée une nouvelle visite ou met à jour
 * la visite liée, et marque la session comme appliquée.
 */
export const applyScribeToVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        sessionId: z.string().uuid(),
        createNewVisit: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: sess, error: fetchErr } = await supabase
      .from("scribe_sessions")
      .select("*")
      .eq("id", data.sessionId)
      .single();
    if (fetchErr || !sess) throw new Error("Session introuvable");
    if (sess.doctor_id !== userId) throw new Error("Non autorisé");
    if (sess.status !== "ready") throw new Error("Session non prête");

    const symptoms = sess.soap_subjective ?? "";
    const diagnosis = sess.soap_assessment ?? "";
    const noteParts = [
      sess.soap_objective ? `**Examen objectif**\n${sess.soap_objective}` : "",
      sess.soap_plan ? `**Plan**\n${sess.soap_plan}` : "",
      Array.isArray(sess.icd10_codes) && sess.icd10_codes.length
        ? `**CIM-10**: ${(sess.icd10_codes as any[])
            .map((c) => `${c.code} (${c.label})`)
            .join(", ")}`
        : "",
    ].filter(Boolean);
    const notes = noteParts.join("\n\n");

    let visitId = sess.visit_id as string | null;
    if (data.createNewVisit || !visitId) {
      const { data: v, error: vErr } = await supabase
        .from("visits")
        .insert({
          patient_id: sess.patient_id,
          doctor_id: userId,
          symptoms,
          diagnosis,
          notes,
        })
        .select("id")
        .single();
      if (vErr) throw new Error(vErr.message);
      visitId = v.id as string;
    } else {
      const { error: vErr } = await supabase
        .from("visits")
        .update({ symptoms, diagnosis, notes })
        .eq("id", visitId);
      if (vErr) throw new Error(vErr.message);
    }

    await supabase
      .from("scribe_sessions")
      .update({ status: "applied", applied_to_visit: true, visit_id: visitId })
      .eq("id", data.sessionId);

    return { ok: true as const, visitId };
  });
