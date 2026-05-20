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
  const { data, error } = await supabaseAdmin.rpc("nextval_safe", { _seq: "platform_invoice_number_seq" });
  let n: number;
  if (error || data == null) {
    // Fallback: utiliser un select pour avancer la séquence via une requête SQL brute
    const { data: r } = await supabaseAdmin
      .from("platform_invoices")
      .select("number")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const last = r?.number?.match(/(\d+)$/)?.[1];
    n = last ? parseInt(last, 10) + 1 : 1;
  } else {
    n = Number(data);
  }
  const year = new Date().getFullYear();
  return `FAC-${year}-${String(n).padStart(5, "0")}`;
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
    z.object({ id: z.string().uuid(), payment_transaction_id: z.string().uuid().optional() }).parse(d),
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
