import { createServerFn } from "@tanstack/react-start";
import { generateText, Output } from "ai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway";

const BUCKET = "verification-docs";

const registerSchema = z.object({
  rpps: z.string().regex(/^\d{11}$/, "RPPS doit contenir 11 chiffres"),
  cps_serial: z.string().min(4).max(64),
  issuer: z.string().min(1).max(128).optional(),
  valid_from: z.string().optional(),
  valid_to: z.string().optional(),
  certificate_pem: z.string().max(20000).optional(),
  document_path: z.string().max(500).optional(),
});

export const registerCpsCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => registerSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("cps_credentials")
      .upsert(
        {
          user_id: userId,
          rpps: data.rpps,
          cps_serial: data.cps_serial,
          issuer: data.issuer ?? "ASIP Santé / IN Groupe",
          valid_from: data.valid_from || null,
          valid_to: data.valid_to || null,
          certificate_pem: data.certificate_pem ?? null,
          document_path: data.document_path ?? null,
          status: "pending",
          verified_at: null,
          verified_by: null,
          expires_at: null,
        },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);
    await supabase.rpc("log_audit_event", {
      _action: "cps_register",
      _target_table: "cps_credentials",
      _payload: { rpps: data.rpps },
    });
    return { ok: true };
  });

export const getMyCpsCard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("cps_credentials")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

// ---------------- OCR ----------------
const OcrSchema = z.object({ document_path: z.string().min(1).max(500) });

const CpsOcrSchema = z.object({
  document_readable: z.boolean(),
  document_type_detected: z.string(),
  extracted_rpps: z.string().nullable(),
  extracted_serial: z.string().nullable(),
  extracted_full_name: z.string().nullable(),
  extracted_issuer: z.string().nullable(),
  extracted_valid_from: z.string().nullable(),
  extracted_valid_to: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  notes: z.string(),
});

export const ocrCpsDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => OcrSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    if (!data.document_path.startsWith(`cps/${userId}/`)) {
      throw new Error("forbidden path");
    }
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(data.document_path, 300);
    if (signErr || !signed) throw new Error(signErr?.message ?? "sign failed");

    const r = await fetch(signed.signedUrl);
    const ab = await r.arrayBuffer();
    const b64 = Buffer.from(ab).toString("base64");
    const ct = r.headers.get("content-type") ?? "image/jpeg";

    const gateway = createLovableAiGatewayProvider(apiKey);
    const model = gateway("google/gemini-2.5-flash");

    const { output } = await generateText({
      model,
      system:
        "Tu es un agent d'OCR spécialisé dans les Cartes Professionnelles de Santé (CPS) françaises. Extrais le numéro RPPS (11 chiffres), le numéro de série de la carte, le nom complet du titulaire, l'autorité émettrice et les dates de validité. Renvoie un JSON strict.",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyse cette carte et extrais les informations.",
            },
            { type: "image", image: `data:${ct};base64,${b64}` },
          ],
        },
      ],
      output: Output.object({ schema: CpsOcrSchema }),
    });

    await supabaseAdmin
      .from("cps_credentials")
      .update({ ocr_extracted: output })
      .eq("user_id", userId);

    return output;
  });

// ---------------- Admin ----------------
const verifySchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["verified", "rejected", "revoked"]),
  notes: z.string().max(2000).optional(),
});

export const verifyCpsCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (!roles?.some((r) => r.role === "platform_admin")) {
      throw new Error("forbidden");
    }
    const { error } = await supabase
      .from("cps_credentials")
      .update({
        status: data.status,
        verification_notes: data.notes ?? null,
        verified_at: new Date().toISOString(),
        verified_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    await supabase.rpc("log_audit_event", {
      _action: `cps_${data.status}`,
      _target_table: "cps_credentials",
      _target_id: data.id,
    });
    return { ok: true };
  });

export const listPendingCpsCards = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (!roles?.some((r) => r.role === "platform_admin")) {
      throw new Error("forbidden");
    }
    const { data, error } = await supabase
      .from("cps_credentials")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// Signed URL for admin to view CPS scan
export const adminGetCpsDocUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ path: z.string().min(1).max(500) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (!roles?.some((r) => r.role === "platform_admin")) {
      throw new Error("forbidden");
    }
    const { data: signed, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(data.path, 300);
    if (error || !signed) throw new Error(error?.message ?? "sign failed");
    return { url: signed.signedUrl };
  });
