import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { log } from "@/lib/log";

async function assertClinicAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "clinic_admin")
    .maybeSingle();
  if (error || !data) {
    throw new Error("err_forbidden");
  }
}

const CreateDoctorSchema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(1).max(120),
  specialty: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  tempPassword: z.string().min(8).max(72),
});

export const createDoctor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => CreateDoctorSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertClinicAdmin(context.userId);

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.tempPassword,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error || !created.user) {
      throw new Error(error?.message ?? "err_action_failed");
    }
    const newId = created.user.id;

    // Profile row (handle_new_user trigger may have created it; upsert specific fields)
    const { error: profileErr } = await supabaseAdmin.from("profiles").upsert({
      id: newId,
      full_name: data.fullName,
      specialty: data.specialty || null,
      phone: data.phone || null,
      must_change_password: true,
    });
    if (profileErr) {
      log.error("doctor_profile_upsert_failed", profileErr);
    }

    // Doctor role only
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: newId, role: "doctor" })
      .then(() => {});

    await supabaseAdmin.from("admin_actions").insert({
      actor_id: context.userId,
      target_user_id: newId,
      action: "create_doctor",
      details: { email: data.email, full_name: data.fullName, specialty: data.specialty },
    });

    return { ok: true, doctorId: newId };
  });

const ResetSchema = z.object({
  doctorId: z.string().uuid(),
  newPassword: z.string().min(8).max(72),
});

export const resetDoctorPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ResetSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertClinicAdmin(context.userId);

    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.doctorId, {
      password: data.newPassword,
    });
    if (error) throw new Error(error.message);

    await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", data.doctorId);

    await supabaseAdmin.from("admin_actions").insert({
      actor_id: context.userId,
      target_user_id: data.doctorId,
      action: "reset_doctor_password",
      details: {},
    });

    return { ok: true };
  });

// A page of doctors at a time (P5 / A3): every doctor id went into one
// request, which stopped at 1,000 rows and grew past the URL limit.
const DOCTORS_PAGE = 60;

export const listDoctors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    const page = Number((d as { page?: unknown } | undefined)?.page ?? 0);
    if (!Number.isInteger(page) || page < 0 || page > 100_000)
      throw new Error("err_invalid_request");
    return { page };
  })
  .handler(async ({ data: input, context }) => {
    await assertClinicAdmin(context.userId);

    const from = input.page * DOCTORS_PAGE;
    const { data: roleRows, count } = await supabaseAdmin
      .from("user_roles")
      .select("user_id", { count: "exact" })
      .eq("role", "doctor")
      .order("user_id")
      .range(from, from + DOCTORS_PAGE - 1);

    const ids = (roleRows ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { doctors: [], total: count ?? 0, page: input.page };

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, specialty, phone, must_change_password, created_at")
      .in("id", ids)
      .order("full_name");

    return { doctors: profiles ?? [], total: count ?? ids.length, page: input.page };
  });
