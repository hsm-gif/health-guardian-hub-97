import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const SignupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
  pharmacyName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(4).max(40),
  /** Agrément / numéro d'ordre: checked by the admin with the documents. */
  licenseNumber: z.string().trim().min(2).max(60),
  wilayaCode: z
    .string()
    .regex(/^\d{2}$/)
    .optional()
    .nullable(),
  address: z.string().trim().max(300).optional().nullable(),
});

/**
 * Public sign-up for pharmacists (É5 / 3.5). The account gets the pharmacist
 * role but stays "unverified": it can open no prescription until an admin
 * verifies the documents sent from /verification, as for doctors.
 */
export const signupPharmacist = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SignupSchema.parse(d))
  .handler(async ({ data }) => {
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.contactName,
        phone: data.phone,
        role_intent: "pharmacist",
        pharmacy_name: data.pharmacyName,
        license_number: data.licenseNumber,
      },
    });
    if (error || !created.user) {
      throw new Response(error?.message ?? "Signup failed", { status: 400 });
    }
    const uid = created.user.id;

    await supabaseAdmin.from("profiles").upsert({
      id: uid,
      full_name: data.contactName,
      phone: data.phone,
      clinic_name: data.pharmacyName,
      clinic_address: data.address ?? null,
      wilaya_code: data.wilayaCode ?? null,
      country: "DZ",
      verification_status: "unverified",
      must_change_password: false,
    });

    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: "pharmacist" });
    return { ok: true };
  });
