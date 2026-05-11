import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertClinicAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "clinic_admin")
    .maybeSingle();
  if (error || !data) {
    throw new Response("Forbidden: clinic_admin required", { status: 403 });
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
      throw new Response(error?.message ?? "Failed to create doctor", {
        status: 400,
      });
    }
    const newId = created.user.id;

    // Profile row (handle_new_user trigger may have created it; upsert specific fields)
    const { error: profileErr } = await supabaseAdmin
      .from("profiles")
      .upsert({
        id: newId,
        full_name: data.fullName,
        specialty: data.specialty || null,
        phone: data.phone || null,
        must_change_password: true,
      });
    if (profileErr) {
      console.error("profile upsert", profileErr);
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

    const { error } = await supabaseAdmin.auth.admin.updateUserById(
      data.doctorId,
      { password: data.newPassword },
    );
    if (error) throw new Response(error.message, { status: 400 });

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

export const listDoctors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertClinicAdmin(context.userId);

    const { data: roleRows } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "doctor");

    const ids = (roleRows ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { doctors: [] };

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, specialty, phone, must_change_password, created_at")
      .in("id", ids);

    return { doctors: profiles ?? [] };
  });
