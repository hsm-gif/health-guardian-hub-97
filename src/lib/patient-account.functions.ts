import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createSelfSignupUser } from "@/lib/signup.server";
import { linkRecordsToVerifiedPhone } from "@/lib/phone-link.server";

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
    const uid = await createSelfSignupUser(data.email, data.password, {
      full_name: data.fullName,
      phone: data.phone,
      role_intent: "patient",
    });
    // Address already in use: same answer as a new account (not revealed).
    if (!uid) return { ok: true, linkedRecords: 0 };

    // Profile
    await supabaseAdmin.from("profiles").upsert({
      id: uid,
      full_name: data.fullName,
      phone: data.phone,
      must_change_password: false,
    });

    // Remove any auto-assigned roles, set patient role only
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: "patient" });

    // No record is linked here: the phone is not proven yet. Records follow
    // once the patient enters the SMS code (phone-verification.functions.ts).
    return { ok: true, linkedRecords: 0 };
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
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      password: data.newPassword,
    });
    if (error) throw new Error(error.message);

    await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", context.userId);

    return { ok: true };
  });

/**
 * Links the unlinked patient records and appointments carrying the account's
 * phone, only once that phone is verified by SMS code (P1 / S10). Before, any
 * number typed in the profile was enough. Safe to call on every portal load.
 */
export const linkMyPatientRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => linkRecordsToVerifiedPhone(context.userId));

/**
 * Doctors a signed-in patient can book with: active accounts only, public
 * fields only (the doctor's own phone number is not one of them).
 */
const DOCTOR_LIST_MAX = 1000;
export const listDoctorsPublic = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { data: roleRows } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "doctor")
      .limit(DOCTOR_LIST_MAX);
    const ids = (roleRows ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { doctors: [] };

    // By chunks: a long list of ids does not fit in one request address.
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200));
    const pages = await Promise.all(
      chunks.map((chunk) =>
        supabaseAdmin
          .from("profiles")
          .select("id, full_name, specialty, clinic_name, clinic_address, clinic_lat, clinic_lng")
          .in("id", chunk)
          .in("account_status", ["active", "trialing"]),
      ),
    );
    const doctors = pages
      .flatMap((p) => p.data ?? [])
      .sort((x, y) => (x.full_name ?? "").localeCompare(y.full_name ?? ""));
    return { doctors };
  });

/**
 * Soft-deletes the current user's account: marks profile as pending_deletion
 * with a timestamp. A 30-day grace window allows admin reconciliation.
 * Client is expected to sign the user out after a successful call.
 */
export const requestAccountDeletion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal("SUPPRIMER") }).parse(d))
  .handler(async ({ context }) => {
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        account_status: "pending_deletion",
        deletion_requested_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
