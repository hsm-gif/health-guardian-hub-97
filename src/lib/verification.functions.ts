import { createServerFn } from "@tanstack/react-start";
import { generateText, Output } from "ai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway";
import { sendNotification } from "@/lib/notify.server";

const BUCKET = "verification-docs";

// ---------------- Submission ----------------
const SubmitSchema = z.object({
  id_document_type: z.enum(["cni", "passport", "medical_license", "business_license"]),
  id_document_front_path: z.string().min(1).max(500),
  id_document_back_path: z.string().max(500).optional().nullable(),
  selfie_path: z.string().min(1).max(500),
  liveness_video_path: z.string().max(500).optional().nullable(),
});

export const submitVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SubmitSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Resolve primary role at submission time
    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roles = (roleRows ?? []).map((r) => r.role as string);
    const role =
      roles.find((r) => r === "doctor") ??
      roles.find((r) => r === "clinic_admin") ??
      roles.find((r) => r === "lab_technician") ??
      roles.find((r) => r === "supplier") ??
      roles.find((r) => r === "pharmacist") ??
      roles.find((r) => r === "patient") ??
      "user";

    // Insert verification record
    const { data: inserted, error } = await supabase
      .from("identity_verifications")
      .insert({
        user_id: userId,
        role_at_submission: role,
        status: "pending",
        id_document_type: data.id_document_type,
        id_document_front_path: data.id_document_front_path,
        id_document_back_path: data.id_document_back_path ?? null,
        selfie_path: data.selfie_path,
        liveness_video_path: data.liveness_video_path ?? null,
      })
      .select("id")
      .single();
    if (error || !inserted) {
      throw new Response(error?.message ?? "Insert failed", { status: 400 });
    }

    await supabase.from("profiles").update({ verification_status: "pending" }).eq("id", userId);

    await supabase.from("verification_audit_log").insert({
      verification_id: inserted.id,
      actor_id: userId,
      action: "submitted",
      details: { role },
    });

    // Fire and forget AI analysis
    runAiAnalysis(inserted.id).catch((e) => console.error("[verif AI]", e));

    return { ok: true, id: inserted.id };
  });

// ---------------- AI Analysis ----------------
const AiSchema = z.object({
  document_type_detected: z.string(),
  document_readable: z.boolean(),
  extracted_full_name: z.string().nullable(),
  extracted_dob: z.string().nullable(),
  extracted_document_number: z.string().nullable(),
  face_match_score: z.number().min(0).max(1),
  liveness_passed: z.boolean(),
  name_matches_profile: z.boolean(),
  recommendation: z.enum(["approve", "review", "reject"]),
  reasoning: z.string(),
});

async function runAiAnalysis(verificationId: string) {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return;

  const { data: v } = await supabaseAdmin
    .from("identity_verifications")
    .select(
      "id, user_id, id_document_type, id_document_front_path, id_document_back_path, selfie_path",
    )
    .eq("id", verificationId)
    .single();
  if (!v) return;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", v.user_id)
    .single();

  // Generate signed URLs for the AI to fetch images
  const toSigned = async (path: string | null) => {
    if (!path) return null;
    const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 60 * 5);
    return data?.signedUrl ?? null;
  };

  const frontUrl = await toSigned(v.id_document_front_path);
  const selfieUrl = await toSigned(v.selfie_path);
  const backUrl = await toSigned(v.id_document_back_path);

  if (!frontUrl || !selfieUrl) return;

  // Fetch images and convert to base64 for the model
  const fetchAsBase64 = async (url: string) => {
    const r = await fetch(url);
    const ab = await r.arrayBuffer();
    const b64 = Buffer.from(ab).toString("base64");
    const ct = r.headers.get("content-type") ?? "image/jpeg";
    return { b64, ct };
  };

  const front = await fetchAsBase64(frontUrl);
  const selfie = await fetchAsBase64(selfieUrl);
  const back = backUrl ? await fetchAsBase64(backUrl) : null;

  const gateway = createLovableAiGatewayProvider(apiKey);
  const model = gateway("google/gemini-2.5-pro");

  try {
    const { output } = await generateText({
      model,
      system:
        "Tu es un agent de vérification d'identité. Analyse les images fournies (pièce d'identité + selfie). Extrais les informations OCR, juge la lisibilité, estime un score de correspondance faciale (0-1) entre la photo du document et le selfie, vérifie si le nom correspond au profil. Renvoie un JSON strict.",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                `Type de document attendu: ${v.id_document_type}\n` +
                `Nom complet du profil: ${profile?.full_name ?? "(inconnu)"}\n` +
                `Évalue: lisibilité, OCR (nom, date naissance, numéro), correspondance visage document↔selfie, cohérence du nom.`,
            },
            {
              type: "image",
              image: `data:${front.ct};base64,${front.b64}`,
            },
            ...(back
              ? [
                  {
                    type: "image" as const,
                    image: `data:${back.ct};base64,${back.b64}`,
                  },
                ]
              : []),
            {
              type: "image",
              image: `data:${selfie.ct};base64,${selfie.b64}`,
            },
          ],
        },
      ],
      output: Output.object({ schema: AiSchema }),
    });

    await supabaseAdmin
      .from("identity_verifications")
      .update({
        ocr_extracted: {
          full_name: output.extracted_full_name,
          dob: output.extracted_dob,
          document_number: output.extracted_document_number,
          document_type_detected: output.document_type_detected,
          document_readable: output.document_readable,
          liveness_passed: output.liveness_passed,
          name_matches_profile: output.name_matches_profile,
        },
        face_match_score: output.face_match_score,
        ai_recommendation: output.recommendation,
        ai_reasoning: output.reasoning,
        status: "in_review",
      })
      .eq("id", verificationId);

    await supabaseAdmin.from("verification_audit_log").insert({
      verification_id: verificationId,
      actor_id: v.user_id,
      action: "ai_analyzed",
      details: {
        recommendation: output.recommendation,
        face_match_score: output.face_match_score,
      },
    });
  } catch (e) {
    console.error("[verif AI generate]", e);
    await supabaseAdmin
      .from("identity_verifications")
      .update({
        ai_recommendation: "review",
        ai_reasoning:
          "Analyse IA indisponible — revue manuelle requise: " +
          (e instanceof Error ? e.message : String(e)),
        status: "in_review",
      })
      .eq("id", verificationId);
  }
}

// ---------------- Queries ----------------
export const getMyVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("identity_verifications")
      .select("*")
      .eq("user_id", userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: profile } = await supabase
      .from("profiles")
      .select("verification_status, verified_badge, verified_at, full_name")
      .eq("id", userId)
      .maybeSingle();
    return { verification: data, profile };
  });

// ---------------- Admin ----------------
async function assertPlatformAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "platform_admin")
    .maybeSingle();
  if (!data) throw new Response("Forbidden", { status: 403 });
}

const ListSchema = z.object({
  status: z
    .enum(["pending", "in_review", "approved", "rejected", "needs_more", "all"])
    .default("in_review"),
});

export const adminListVerifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ListSchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);

    let q = supabaseAdmin
      .from("identity_verifications")
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(100);
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });

    // Hydrate profile names
    const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id)));
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
    return {
      items: (rows ?? []).map((r) => ({
        ...r,
        user_full_name: profileMap.get(r.user_id) ?? null,
      })),
    };
  });

const SignedUrlSchema = z.object({ path: z.string().min(1).max(500) });

export const adminGetSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SignedUrlSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);
    const { data: signed, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(data.path, 60 * 5);
    if (error || !signed) throw new Response(error?.message ?? "Failed", { status: 400 });
    return { url: signed.signedUrl };
  });

const DecisionSchema = z.object({
  verification_id: z.string().uuid(),
  decision: z.enum(["approve", "reject", "needs_more"]),
  reviewer_notes: z.string().max(2000).optional().default(""),
  rejection_reason: z.string().max(500).optional().default(""),
});

export const adminDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => DecisionSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertPlatformAdmin(context.userId);

    const { data: v, error: fetchErr } = await supabaseAdmin
      .from("identity_verifications")
      .select("id, user_id, status")
      .eq("id", data.verification_id)
      .single();
    if (fetchErr || !v) throw new Response("Not found", { status: 404 });

    const newStatus =
      data.decision === "approve"
        ? "approved"
        : data.decision === "reject"
          ? "rejected"
          : "needs_more";

    await supabaseAdmin
      .from("identity_verifications")
      .update({
        status: newStatus,
        reviewer_id: context.userId,
        reviewer_notes: data.reviewer_notes,
        rejection_reason: data.decision === "reject" ? data.rejection_reason : null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", v.id);

    if (data.decision === "approve") {
      await supabaseAdmin
        .from("profiles")
        .update({
          verification_status: "verified",
          verified_badge: true,
          verified_at: new Date().toISOString(),
        })
        .eq("id", v.user_id);
    } else if (data.decision === "reject") {
      await supabaseAdmin
        .from("profiles")
        .update({ verification_status: "rejected", verified_badge: false })
        .eq("id", v.user_id);
    } else {
      await supabaseAdmin
        .from("profiles")
        .update({ verification_status: "pending" })
        .eq("id", v.user_id);
    }

    const decision =
      data.decision === "approve"
        ? { key: "approved", note: null }
        : data.decision === "reject"
          ? { key: "rejected", note: data.rejection_reason }
          : { key: "more_info", note: data.reviewer_notes };
    await sendNotification({
      userId: v.user_id,
      kind: data.decision === "approve" ? "success" : "info",
      titleKey: `notif_verif_${decision.key}_title`,
      // The reviewer's own words when given, otherwise the standard text.
      ...(decision.note
        ? { body: decision.note }
        : { bodyKey: `notif_verif_${decision.key}_body` }),
      link: "/verification",
    });

    await supabaseAdmin.from("verification_audit_log").insert({
      verification_id: v.id,
      actor_id: context.userId,
      action: `decision_${data.decision}`,
      details: {
        reviewer_notes: data.reviewer_notes,
        rejection_reason: data.rejection_reason,
      },
    });

    return { ok: true };
  });

export const adminPendingCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPlatformAdmin(context.userId);
    const { count } = await supabaseAdmin
      .from("identity_verifications")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "in_review"]);
    return { count: count ?? 0 };
  });
