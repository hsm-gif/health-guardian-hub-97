import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const searchMedicalCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      system: z.enum(["icd10", "ccam"]),
      query: z.string().min(1).max(80),
      limit: z.number().int().min(1).max(50).default(20),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // Characters of the PostgREST filter syntax would break (or change) the
    // .or() filter below: searched text only.
    const q = data.query.replace(/[,()*%\\]/g, " ").trim();
    if (!q) return { items: [] };
    const { data: rows, error } = await supabase
      .from("medical_codes")
      .select("id,system,code,label_fr,label_ar,chapter")
      .eq("system", data.system)
      .eq("active", true)
      .or(`code.ilike.${q}%,label_fr.ilike.%${q}%,label_ar.ilike.%${q}%`)
      .order("code")
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

export const listVisitCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ visitId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("visit_codes")
      .select("*")
      .eq("visit_id", data.visitId)
      .order("kind");
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

export const addVisitCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      visitId: z.string().uuid(),
      codeSystem: z.enum(["icd10", "ccam"]),
      code: z.string().min(1).max(20),
      label: z.string().max(255).optional(),
      kind: z.enum(["diagnosis_primary", "diagnosis_secondary", "procedure"]),
      notes: z.string().max(500).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("visit_codes")
      .insert({
        visit_id: data.visitId,
        code_system: data.codeSystem,
        code: data.code,
        label: data.label,
        kind: data.kind,
        notes: data.notes,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { item: row };
  });

export const removeVisitCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("visit_codes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
