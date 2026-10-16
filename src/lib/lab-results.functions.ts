import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listResultsBySample = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ sampleId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("lab_results")
      .select(
        "id,sample_id,analyzer_id,loinc_code,analyte,value,unit,ref_low,ref_high,ref_text,flag,status,observed_at,created_at",
      )
      .eq("sample_id", data.sampleId)
      // Results superseded by a rerun of the analyzer stay out of the list.
      .neq("status", "cancelled")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return { results: rows ?? [] };
  });

export const correctResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        value: z.string().min(1).max(200),
        flag: z.string().max(10).nullable().optional(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // A signed result is refused by the database (lab_err_result_locked);
    // the previous value is kept in lab_result_history with the reason.
    const { error } = await supabase
      .from("lab_results")
      .update({
        value: data.value,
        flag: data.flag ?? null,
        status: "corrected",
        correction_reason: data.reason,
      })
      .eq("id", data.id);
    if (error) throw new Error(/lab_err_\w+/.exec(error.message)?.[0] ?? error.message);
    return { ok: true };
  });
