import { createServerFn } from "@tanstack/react-start";
import { generateText, Output } from "ai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway";

import { redactPII } from "@/lib/pii-redact";
import { AI_DISABLED_BY_CLINIC, clinicalAiAllowed } from "@/lib/ai-policy.server";
const InputSchema = z.object({
  patient_id: z.string().uuid(),
  medication: z.string().max(300).optional(),
  dosage: z.string().max(200).optional(),
  frequency: z.string().max(200).optional(),
  duration: z.string().max(200).optional(),
  symptoms: z.string().max(2000).optional(),
  language: z.enum(["ar", "fr"]).default("ar"),
});

const ResultSchema = z.object({
  severity: z.enum(["safe", "warning", "danger"]),
  summary: z.string(),
  interactions: z.array(
    z.object({
      drug: z.string(),
      risk: z.enum(["low", "moderate", "high"]),
      explanation: z.string(),
    }),
  ),
  allergy_alerts: z.array(z.string()),
  dosage_advice: z.string(),
  recommendations: z.string(),
  suggested_diagnoses: z.array(z.string()).optional(),
  suggested_medications: z
    .array(
      z.object({
        name: z.string(),
        dosage: z.string().optional(),
        frequency: z.string().optional(),
        duration: z.string().optional(),
        rationale: z.string().optional(),
      }),
    )
    .optional(),
});

function ageFromDob(dob?: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
}

export const analyzePrescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) {
      return {
        ok: false as const,
        error: "LOVABLE_API_KEY missing",
      };
    }
    if (!(await clinicalAiAllowed(supabase, userId))) {
      return { ok: false as const, error: AI_DISABLED_BY_CLINIC };
    }

    // Load patient
    const { data: patient, error: pErr } = await supabase
      .from("patients")
      .select("full_name, date_of_birth, gender, allergies, blood_type, notes")
      .eq("id", data.patient_id)
      .single();
    if (pErr || !patient) {
      return { ok: false as const, error: "Patient not found" };
    }

    // Active prescriptions (last 90 days)
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { data: previous } = await supabase
      .from("prescriptions")
      .select("medication, dosage, frequency, duration, created_at")
      .eq("patient_id", data.patient_id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(30);

    const { data: history } = await supabase
      .from("medical_history")
      .select("type, description, occurred_at")
      .eq("patient_id", data.patient_id)
      .limit(30);

    const age = ageFromDob(patient.date_of_birth);
    const lang = data.language;

    const sys =
      lang === "ar"
        ? `أنت مساعد طبي وصيدلاني سريري. إذا تم إعطاؤك وصفة مقترحة فحلّل سلامتها (تضارب، حساسية، جرعات). إذا لم تُعطَ وصفة بل أعراض فقط، اقترح تشخيصات محتملة وأدوية مناسبة في حقل suggested_medications. كن دقيقاً ومحافظاً. أعد JSON فقط مطابقاً للمخطط. اللغة: العربية. أداة دعم قرار وليست بديلاً عن الحكم الطبي.`
        : `Tu es un assistant médical et pharmacien clinique. Si une prescription est fournie, analyse sa sécurité (interactions, allergies, posologies). Si seuls des symptômes sont fournis, propose des diagnostics probables et des médicaments adaptés dans suggested_medications. Sois précis et prudent. Retourne uniquement du JSON conforme au schéma. Langue: français. Outil d'aide à la décision, pas un substitut au jugement médical.`;

    const userPrompt = JSON.stringify(
      {
        new_prescription: {
          medication: data.medication,
          dosage: data.dosage,
          frequency: data.frequency,
          duration: data.duration,
        },
        symptoms: data.symptoms,
        patient: {
          age,
          gender: patient.gender,
          allergies: redactPII(patient.allergies, [patient.full_name]),
          blood_type: patient.blood_type,
          notes: redactPII(patient.notes, [patient.full_name]),
        },
        active_or_recent_medications: previous ?? [],
        medical_history: (history ?? []).map((h) => ({
          ...h,
          description: redactPII(h.description, [patient.full_name]),
        })),
      },
      null,
      2,
    );

    try {
      const gateway = createLovableAiGatewayProvider(apiKey);
      const model = gateway("google/gemini-3-flash-preview");

      const { output } = await generateText({
        model,
        system: sys,
        prompt: userPrompt,
        output: Output.object({ schema: ResultSchema }),
      });

      // Persist
      await supabase.from("ai_prescription_checks").insert({
        doctor_id: userId,
        patient_id: data.patient_id,
        medication: data.medication || "(symptom-based)",
        severity: output.severity,
        warnings: JSON.parse(
          JSON.stringify({
            interactions: output.interactions,
            allergy_alerts: output.allergy_alerts,
          }),
        ),
        recommendations: output.recommendations,
        raw_response: JSON.parse(JSON.stringify(output)),
      });

      return { ok: true as const, result: output };
    } catch (e) {
      const message = e instanceof Error ? e.message : "AI analysis failed";
      console.error("[analyzePrescription] error:", message);
      return { ok: false as const, error: message };
    }
  });
