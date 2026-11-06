// OCR + Ordre des Médecins matching for identity verifications.
// Uses Lovable AI Gateway (Gemini vision) — no per-user API key needed.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertPlatformAdmin } from "@/lib/authz.server";

// Admin tools: they read and write the identity documents of any account
// with the service key, so only the platform admin may call them.
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const VISION_MODEL = "google/gemini-2.5-flash";

// Run OCR on identity verification documents via Lovable AI Gateway.
export const processIdentityDocOcr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ verificationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY manquante.");

    const { data: verif, error } = await supabaseAdmin
      .from("identity_verifications")
      .select("id, id_document_front_path, id_document_back_path, role_at_submission")
      .eq("id", data.verificationId)
      .maybeSingle();
    if (error || !verif) throw new Error(error?.message ?? "Vérification introuvable.");

    // Build signed URLs for images (verification-docs bucket assumed).
    const paths = [verif.id_document_front_path, verif.id_document_back_path].filter(
      Boolean,
    ) as string[];
    if (paths.length === 0) throw new Error("Aucune image à analyser.");
    const images: string[] = [];
    for (const p of paths) {
      const { data: signed } = await supabaseAdmin.storage
        .from("verification-docs")
        .createSignedUrl(p, 300);
      if (signed?.signedUrl) images.push(signed.signedUrl);
    }

    const systemPrompt = `Tu es un extracteur OCR pour pièces d'identité algériennes et cartes professionnelles médicales.
Réponds STRICTEMENT en JSON avec ce schéma:
{
  "first_name": string|null,
  "last_name": string|null,
  "birth_date": "YYYY-MM-DD"|null,
  "id_number": string|null,
  "ordre_number": string|null,
  "specialty": string|null,
  "confidence": number  // 0..1
}`;

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: VISION_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: "Extrais les champs depuis ces documents." },
              ...images.map((url) => ({ type: "image_url", image_url: { url } })),
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gateway OCR error: ${res.status} ${txt.slice(0, 200)}`);
    }
    const payload = await res.json();
    const text: string = payload?.choices?.[0]?.message?.content ?? "{}";
    let extracted: Record<string, string | number | null> = {};
    try {
      const cleaned = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      extracted = parsed as Record<string, string | number | null>;
    } catch {
      extracted = { raw: text };
    }
    const confidence = typeof extracted.confidence === "number" ? extracted.confidence : 0;

    await supabaseAdmin
      .from("identity_verifications")
      .update({
        ocr_extracted: extracted as never,
        ocr_confidence: confidence,
      })
      .eq("id", data.verificationId);

    return { extracted, confidence };
  });

// Match against local Ordre des Médecins directory (stub for now).
export const matchOrdreMedecins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ verificationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: verif } = await supabaseAdmin
      .from("identity_verifications")
      .select("ocr_extracted")
      .eq("id", data.verificationId)
      .maybeSingle();
    const extracted = (verif?.ocr_extracted ?? {}) as Record<string, string | null>;
    const ordreNumber = extracted.ordre_number ?? null;
    let status: "matched" | "not_found" | "skipped" = "skipped";
    let score = 0;
    if (ordreNumber) {
      const { data: hit } = await supabaseAdmin
        .from("ordre_medecins_directory")
        .select("id, last_name, first_name, speciality")
        .eq("ordinal_number", ordreNumber)
        .maybeSingle();
      if (hit) {
        status = "matched";
        const last = (extracted.last_name ?? "").toLowerCase();
        const first = (extracted.first_name ?? "").toLowerCase();
        score =
          (last && hit.last_name?.toLowerCase() === last ? 0.5 : 0) +
          (first && hit.first_name?.toLowerCase() === first ? 0.5 : 0);
      } else {
        status = "not_found";
      }
    }
    await supabaseAdmin
      .from("identity_verifications")
      .update({ ordre_match_status: status, ordre_match_score: score })
      .eq("id", data.verificationId);
    return { status, score };
  });
