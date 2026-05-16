import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const SignupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
  companyName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(4).max(40),
  city: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(2).default("DZ"),
  address: z.string().trim().max(300).optional().nullable(),
  website: z.string().trim().max(255).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
});

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "shop"
  );
}

/**
 * Public sign-up for pharmaceutical product suppliers.
 * Creates an auth user, assigns the `supplier` role, creates a profile,
 * a supplier record (owned by the user) and a public storefront.
 */
export const signupSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SignupSchema.parse(d))
  .handler(async ({ data }) => {
    const { data: created, error } =
      await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: {
          full_name: data.contactName,
          phone: data.phone,
          role_intent: "supplier",
          company_name: data.companyName,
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
      must_change_password: false,
    });

    // Clear any auto-assigned roles, assign supplier only
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: uid, role: "supplier" });

    // Create supplier record owned by this user
    const { data: supplier, error: supErr } = await supabaseAdmin
      .from("suppliers")
      .insert({
        owner_id: uid,
        name: data.companyName,
        contact_name: data.contactName,
        email: data.email,
        phone: data.phone,
        city: data.city ?? null,
        country: data.country || "DZ",
        address: data.address ?? null,
        website: data.website ?? null,
        category: data.category ?? null,
        active: true,
      })
      .select("id")
      .single();
    if (supErr || !supplier) {
      throw new Response(supErr?.message ?? "Supplier create failed", {
        status: 400,
      });
    }

    // Create unique storefront slug
    const base = slugify(data.companyName);
    let slug = base;
    for (let i = 0; i < 5; i++) {
      const { data: existing } = await supabaseAdmin
        .from("supplier_storefronts")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${base}-${Math.floor(Math.random() * 9000) + 1000}`;
    }

    await supabaseAdmin.from("supplier_storefronts").insert({
      supplier_id: supplier.id,
      owner_id: uid,
      slug,
      shop_name: data.companyName,
      currency: "DZD",
      active: false,
    });

    return { ok: true, supplierId: supplier.id, slug };
  });
