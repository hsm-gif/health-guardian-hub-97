import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const registerSchema = z.object({
  rpps: z.string().regex(/^\d{11}$/, "RPPS doit contenir 11 chiffres"),
  cps_serial: z.string().min(4).max(64),
  issuer: z.string().min(1).max(128).optional(),
  valid_from: z.string().optional(),
  valid_to: z.string().optional(),
  certificate_pem: z.string().max(20000).optional(),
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
          status: "pending",
          verified_at: null,
          verified_by: null,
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
