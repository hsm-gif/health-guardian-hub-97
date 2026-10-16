import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { recordQc, type QcMaterial } from "./lab/qc";

// Manual entry of a control value (docs/LABORATOIRE-PLAN.md, L8). The
// material is read with the caller's own rights (only their lab's), then the
// result and its Westgard verdict are written by the server, never by the
// browser.
export const recordQcResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        materialId: z.string().uuid(),
        value: z.number().finite(),
        measuredAt: z.string().datetime({ offset: true }).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: material } = await context.supabase
      .from("lab_qc_materials")
      .select("id,clinic_id,test_id,target_mean,target_sd,active")
      .eq("id", data.materialId)
      .maybeSingle();
    if (!material || !material.active) throw new Error("lab_err_not_allowed");
    const verdict = await recordQc(supabaseAdmin, material as QcMaterial, data.value, {
      measuredAt: data.measuredAt,
      source: "manual",
      enteredBy: context.userId,
    });
    return { status: verdict.status, rules: verdict.rules, z: verdict.z };
  });
