import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const LineSchema = z.object({
  description: z.string().min(1).max(300),
  quantity: z.number().min(1).max(9999).default(1),
  unit_price_cents: z.number().int().min(0),
});

const GenerateSchema = z.object({
  user_id: z.string().uuid(),
  currency: z.string().length(3).default("DZD"),
  lines: z.array(LineSchema).min(1).max(100),
  tax_rate: z.number().min(0).max(1).default(0),
  proration: z
    .object({
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
      original_amount_cents: z.number().int().min(0).optional(),
      ratio: z.number().min(0).max(1).optional(),
    })
    .optional(),
  payment_transaction_id: z.string().uuid().optional(),
});

async function nextInvoiceNumber(): Promise<string> {
  // Fallback simple basé sur le compte existant + timestamp pour éviter les collisions
  const { count } = await supabaseAdmin
    .from("platform_invoices")
    .select("id", { count: "exact", head: true });
  const year = new Date().getFullYear();
  const n = (count ?? 0) + 1;
  const suffix = String(Date.now()).slice(-3);
  return `FAC-${year}-${String(n).padStart(5, "0")}-${suffix}`;
}

export const generateInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => GenerateSchema.parse(d))
  .handler(async ({ data, context }) => {
    // Admin ou l'utilisateur lui-même
    const isSelf = data.user_id === context.userId;
    if (!isSelf) {
      const { data: ok } = await supabaseAdmin.rpc("has_role", {
        _user_id: context.userId,
        _role: "platform_admin",
      });
      if (!ok) throw new Error("Accès refusé");
    }

    const subtotal = data.lines.reduce(
      (s, l) => s + Math.round(l.unit_price_cents * l.quantity),
      0,
    );
    let prorated = subtotal;
    if (data.proration?.ratio !== undefined) {
      prorated = Math.round(subtotal * data.proration.ratio);
    }
    const tax = Math.round(prorated * data.tax_rate);
    const total = prorated + tax;

    const number = await nextInvoiceNumber();
    const { data: inv, error } = await supabaseAdmin
      .from("platform_invoices")
      .insert({
        number,
        issued_to_user_id: data.user_id,
        subtotal_cents: prorated,
        tax_cents: tax,
        total_cents: total,
        currency: data.currency,
        lines: data.lines,
        proration_meta: data.proration ?? {},
        payment_transaction_id: data.payment_transaction_id ?? null,
        status: "issued",
        issued_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { invoice: inv };
  });

export const listInvoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("platform_invoices")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { invoices: data ?? [] };
  });

export const markInvoicePaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ id: z.string().uuid(), payment_transaction_id: z.string().uuid().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: ok } = await supabaseAdmin.rpc("has_role", {
      _user_id: context.userId,
      _role: "platform_admin",
    });
    if (!ok) throw new Error("Accès refusé");
    const { error } = await supabaseAdmin
      .from("platform_invoices")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        payment_transaction_id: data.payment_transaction_id ?? null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
