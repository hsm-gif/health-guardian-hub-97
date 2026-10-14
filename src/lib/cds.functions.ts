import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { redactPII } from "@/lib/pii-redact";
import { assertClinicalAiAllowed } from "@/lib/ai-policy.server";
const draftSchema = z.object({
  medication: z.string().min(1).max(200),
  dosage: z.string().max(200).optional().default(""),
  frequency: z.string().max(200).optional().default(""),
  duration: z.string().max(200).optional().default(""),
});

/**
 * Décision clinique assistée :
 * Analyse une ordonnance (en cours de rédaction) contre le contexte patient
 * (âge, sexe, allergies, antécédents, traitements en cours) et retourne des
 * alertes structurées : interactions, allergies, posologie, contre-indications.
 */
export const analyzePrescriptionSafety = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        patientId: z.string().uuid(),
        drafts: z.array(draftSchema).min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertClinicalAiAllowed(supabase, userId, data.patientId);

    // Vérifier accès patient
    const { data: patient, error: pErr } = await supabase
      .from("patients")
      .select("id, doctor_id, full_name, date_of_birth, gender, allergies, notes, blood_type")
      .eq("id", data.patientId)
      .single();
    if (pErr || !patient) throw new Error("Patient introuvable");
    if (patient.doctor_id !== userId) throw new Error("Non autorisé");

    // Antécédents
    const { data: history } = await supabase
      .from("medical_history")
      .select("type, description, occurred_at")
      .eq("patient_id", data.patientId)
      .order("created_at", { ascending: false })
      .limit(20);

    // Traitements en cours (90 derniers jours, non révoqués)
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { data: currentMeds } = await supabase
      .from("prescriptions")
      .select("medication, dosage, frequency, duration, created_at, revoked_at")
      .eq("patient_id", data.patientId)
      .gte("created_at", since)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(50);

    const age = patient.date_of_birth
      ? Math.floor(
          (Date.now() - new Date(patient.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000),
        )
      : null;

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY manquant");

    const systemPrompt = `Tu es un assistant pharmacologique clinique francophone. Analyse une prescription proposée par un médecin pour un patient donné et identifie tous les risques cliniques.

Tu dois vérifier :
1. **Interactions médicamenteuses** entre les nouveaux médicaments ET avec les traitements en cours
2. **Allergies** déclarées du patient et réactions croisées probables (ex: pénicilline ↔ céphalosporines)
3. **Posologie** : dose adaptée à l'âge, contre-indications pédiatriques/gériatriques, ajustement rénal/hépatique
4. **Contre-indications** : grossesse possible, pathologies du patient, antécédents
5. **Doublons thérapeutiques** : même classe ou même molécule prescrite plusieurs fois

Réponds UNIQUEMENT en JSON valide :
{
  "overall_risk": "low" | "moderate" | "high" | "critical",
  "summary": "résumé en 1-2 phrases",
  "alerts": [
    {
      "type": "interaction" | "allergy" | "dosage" | "contraindication" | "duplicate",
      "severity": "info" | "warning" | "danger" | "critical",
      "medications": ["medA", "medB"],
      "title": "titre court",
      "explanation": "explication clinique 1-3 phrases",
      "recommendation": "que faire concrètement"
    }
  ]
}

Si aucun risque identifié, retourne overall_risk:"low" et alerts:[].`;

    const userPayload = {
      patient: {
        age,
        gender: patient.gender,
        blood_type: patient.blood_type,
        allergies: redactPII(patient.allergies, [patient.full_name]) || "non déclarées",
        notes: redactPII(patient.notes, [patient.full_name]),
      },
      medical_history: (history ?? []).map((h) => ({
        type: h.type,
        description: redactPII(h.description, [patient.full_name]),
        occurred_at: h.occurred_at,
      })),
      current_medications: (currentMeds ?? []).map((m) => ({
        medication: m.medication,
        dosage: m.dosage,
        frequency: m.frequency,
        prescribed_at: m.created_at,
      })),
      proposed_prescription: data.drafts,
    };

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(userPayload) },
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
      overall_risk: "low" | "moderate" | "high" | "critical";
      summary: string;
      alerts: Array<{
        type: string;
        severity: string;
        medications: string[];
        title: string;
        explanation: string;
        recommendation: string;
      }>;
    };
    try {
      parsed = typeof content === "string" ? JSON.parse(content) : content;
    } catch {
      throw new Error("Réponse IA non-JSON");
    }

    return parsed;
  });
