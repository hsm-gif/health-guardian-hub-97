import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "./lab-analyzer-auth.server";

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  clinic_id: z.string().uuid(),
  name: z.string().min(1).max(120),
  model: z.string().max(120).optional().nullable(),
  protocol: z.enum(["hl7", "astm"]),
  allowed_ip: z.string().max(64).optional().nullable(),
  active: z.boolean().default(true),
});

export const listAnalyzers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("lab_analyzers")
      .select("id,clinic_id,name,model,protocol,allowed_ip,active,last_seen_at,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return {
      analyzers: (data ?? []).map((a) => ({
        ...a,
        allowed_ip: (a.allowed_ip as string | null) ?? null,
      })),
    };
  });

export const upsertAnalyzer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => upsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // If creating, generate a fresh API key and return it ONCE.
    if (!data.id) {
      const rawKey =
        "lab_" +
        btoa(
          String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))),
        )
          .replace(/[+/=]/g, "")
          .slice(0, 32);
      const hash = await sha256Hex(rawKey);

      const { data: row, error } = await supabaseAdmin
        .from("lab_analyzers")
        .insert({
          clinic_id: data.clinic_id,
          name: data.name,
          model: data.model ?? null,
          protocol: data.protocol,
          allowed_ip: data.allowed_ip ?? null,
          active: data.active,
          api_key_hash: hash,
          created_by: userId,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { id: row.id, apiKey: rawKey };
    }

    const { error } = await supabaseAdmin
      .from("lab_analyzers")
      .update({
        name: data.name,
        model: data.model ?? null,
        protocol: data.protocol,
        allowed_ip: data.allowed_ip ?? null,
        active: data.active,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { id: data.id, apiKey: null };
  });

export const rotateAnalyzerKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const rawKey =
      "lab_" +
      btoa(
        String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))),
      )
        .replace(/[+/=]/g, "")
        .slice(0, 32);
    const hash = await sha256Hex(rawKey);
    const { error } = await supabaseAdmin
      .from("lab_analyzers")
      .update({ api_key_hash: hash })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { apiKey: rawKey };
  });
