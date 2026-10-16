import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sha256Hex } from "./lab-analyzer-auth.server";

// Every read and write goes through the caller's own client: the row-level
// security of lab_analyzers (migration 20261016160000_lab_security.sql) only
// lets the lab staff of the analyzer's lab see or change it. The key hash is
// written here and never read back by the browser.

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  clinic_id: z.string().uuid(),
  name: z.string().min(1).max(120),
  model: z.string().max(120).optional().nullable(),
  protocol: z.enum(["hl7", "astm"]),
  allowed_ip: z.string().max(64).optional().nullable(),
  active: z.boolean().default(true),
});

/** A new analyzer key: "lab_" and 32 random URL-safe characters. */
function newAnalyzerKey(): string {
  return (
    "lab_" +
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(30))))
      .replace(/[+/=]/g, "")
      .slice(0, 32)
  );
}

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
    const { supabase, userId } = context;
    const allowedIp = data.allowed_ip?.trim() || null;

    // Creation: a fresh key, returned ONCE.
    if (!data.id) {
      const rawKey = newAnalyzerKey();
      const { data: row, error } = await supabase
        .from("lab_analyzers")
        .insert({
          clinic_id: data.clinic_id,
          name: data.name,
          model: data.model ?? null,
          protocol: data.protocol,
          allowed_ip: allowedIp,
          active: data.active,
          api_key_hash: await sha256Hex(rawKey),
          created_by: userId,
        })
        .select("id")
        .single();
      if (error || !row) throw new Error("lab_err_not_allowed");
      return { id: row.id, apiKey: rawKey };
    }

    const { data: rows, error } = await supabase
      .from("lab_analyzers")
      .update({
        name: data.name,
        model: data.model ?? null,
        protocol: data.protocol,
        allowed_ip: allowedIp,
        active: data.active,
      })
      .eq("id", data.id)
      .select("id");
    if (error || !rows?.length) throw new Error("lab_err_not_allowed");
    return { id: data.id, apiKey: null };
  });

export const rotateAnalyzerKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const rawKey = newAnalyzerKey();
    const { data: rows, error } = await context.supabase
      .from("lab_analyzers")
      .update({ api_key_hash: await sha256Hex(rawKey) })
      .eq("id", data.id)
      .select("id");
    if (error || !rows?.length) throw new Error("lab_err_not_allowed");
    return { apiKey: rawKey };
  });
