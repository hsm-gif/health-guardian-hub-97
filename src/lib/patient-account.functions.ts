import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const SignupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(4).max(40),
  dateOfBirth: z.string().optional().nullable(),
});

/**
 * Public sign-up for patients. Creates an auth user, assigns the `patient` role,
 * sets up a profile, and links any existing patient records that share the same phone.
 * Service-role only — no auth required to call.
 */
export const signupPatient = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SignupSchema.parse(d))
  .handler(async ({ data }) => {
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.fullName,
        phone: data.phone,
        role_intent: "patient",
      },
    });
    if (error || !created.user) {
      throw new Response(error?.message ?? "Signup failed", { status: 400 });
    }
    const uid = created.user.id;

    // Profile
    await supabaseAdmin.from("profiles").upsert({
      id: uid,
      full_name: data.fullName,
      phone: data.phone,
      must_change_password: false,
    });

    // Remove any auto-assigned roles, set patient role only
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: uid, role: "patient" });

    // Link existing patient records by phone
    const { data: linked } = await supabaseAdmin
      .from("patients")
      .update({ user_id: uid })
      .eq("phone", data.phone)
      .is("user_id", null)
      .select("id");

    return { ok: true, linkedRecords: linked?.length ?? 0 };
  });

/**
 * Update a patient's password and clear must_change_password flag.
 * Used both for forced password change (doctors) and self-serve password change.
 */
const ChangePasswordSchema = z.object({
  newPassword: z.string().min(8).max(72),
});

export const changeOwnPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ChangePasswordSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(
      context.userId,
      { password: data.newPassword },
    );
    if (error) throw new Response(error.message, { status: 400 });

    await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", context.userId);

    return { ok: true };
  });

/**
 * Links any unlinked patient records and appointments that share the current
 * user's phone (read from their profile). Safe to call on every portal load.
 */
export const linkMyPatientRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const uid = context.userId;

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("phone")
      .eq("id", uid)
      .maybeSingle();

    const phone = profile?.phone?.trim();
    if (!phone) return { linkedPatients: 0, linkedAppointments: 0 };

    const { data: linkedPatients } = await supabaseAdmin
      .from("patients")
      .update({ user_id: uid })
      .eq("phone", phone)
      .is("user_id", null)
      .select("id");

    // Now link appointments by phone to the patient_id of the matching patient row
    const { data: myPatients } = await supabaseAdmin
      .from("patients")
      .select("id")
      .eq("user_id", uid);

    let linkedAppointments = 0;
    for (const p of myPatients ?? []) {
      const { data: updated } = await supabaseAdmin
        .from("appointments")
        .update({ patient_id: p.id })
        .eq("patient_phone", phone)
        .is("patient_id", null)
        .select("id");
      linkedAppointments += updated?.length ?? 0;
    }

    return {
      linkedPatients: linkedPatients?.length ?? 0,
      linkedAppointments,
    };
  });

/**
 * Returns public info about doctors so a logged-in patient can pick one when booking.
 */
export const listDoctorsPublic = createServerFn({ method: "GET" }).handler(
  async () => {
    const { data: roleRows } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "doctor");
    const ids = (roleRows ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { doctors: [] };

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, specialty, clinic_name, clinic_address, phone, clinic_lat, clinic_lng")
      .in("id", ids);

    return { doctors: profiles ?? [] };
  },
);

/**
 * Soft-deletes the current user's account: marks profile as pending_deletion
 * with a timestamp. A 30-day grace window allows admin reconciliation.
 * Client is expected to sign the user out after a successful call.
 */
export const requestAccountDeletion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ confirm: z.literal("SUPPRIMER") }).parse(d),
  )
  .handler(async ({ context }) => {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        account_status: "pending_deletion",
        deletion_requested_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    if (error) throw new Response(error.message, { status: 400 });
    return { ok: true };
  });
