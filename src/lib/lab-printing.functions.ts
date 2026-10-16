import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sha256Hex } from "./lab-analyzer-auth.server";

// Print agents of a lab (docs/LABORATOIRE-PLAN.md, L5). Their key is created
// here, shown once, and only its hash is stored; the caller's own client
// writes, so row-level security keeps each lab to its own agents.

function newAgentKey(): string {
  return (
    "lpa_" +
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(30))))
      .replace(/[+/=]/g, "")
      .slice(0, 32)
  );
}

export const createPrintAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        name: z.string().trim().min(1).max(120),
        allowed_ip: z.string().trim().max(64).nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const key = newAgentKey();
    const { data: row, error } = await context.supabase
      .from("lab_print_agents")
      .insert({
        clinic_id: data.clinic_id,
        name: data.name,
        allowed_ip: data.allowed_ip || null,
        key_hash: await sha256Hex(key),
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error || !row) throw new Error("lab_err_not_allowed");
    return { id: row.id, key };
  });

export const rotatePrintAgentKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const key = newAgentKey();
    const { data: rows, error } = await context.supabase
      .from("lab_print_agents")
      .update({ key_hash: await sha256Hex(key) })
      .eq("id", data.id)
      .select("id");
    if (error || !rows?.length) throw new Error("lab_err_not_allowed");
    return { key };
  });
