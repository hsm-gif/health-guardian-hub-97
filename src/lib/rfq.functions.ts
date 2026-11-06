import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const itemSchema = z.object({
  name: z.string().min(1).max(255),
  sku: z.string().max(120).optional().nullable(),
  quantity: z.number().positive(),
  unit: z.string().max(40).default("unit"),
  notes: z.string().max(500).optional().nullable(),
});

export const createRFQ = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        title: z.string().min(1).max(200),
        deadline: z.string().optional().nullable(),
        currency: z.string().max(8).default("DZD"),
        notes: z.string().max(2000).optional().nullable(),
        items: z.array(itemSchema).min(1),
        supplier_ids: z.array(z.string().uuid()).default([]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: numRow } = await supabase.rpc("generate_rfq_number" as any);
    const rfq_number = (numRow as any) ?? `RFQ-${Date.now()}`;

    const { data: rfq, error } = await supabase
      .from("rfq_requests")
      .insert({
        clinic_id: data.clinic_id,
        title: data.title,
        rfq_number,
        requested_by: userId,
        deadline: data.deadline ?? null,
        currency: data.currency,
        notes: data.notes ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const { error: itErr } = await supabase
      .from("rfq_items")
      .insert(data.items.map((i) => ({ rfq_id: rfq!.id, ...i })));
    if (itErr) throw new Error(itErr.message);

    if (data.supplier_ids.length) {
      await supabase
        .from("rfq_invitations")
        .insert(data.supplier_ids.map((s) => ({ rfq_id: rfq!.id, supplier_id: s })));
      await supabase.from("rfq_requests").update({ status: "sent" }).eq("id", rfq!.id);
    }
    return { id: rfq!.id, rfq_number };
  });

export const listRFQs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("rfq_requests")
      .select("*, rfq_items(count), rfq_quotes!rfq_quotes_rfq_id_fkey(count)")
      .eq("clinic_id", data.clinic_id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getRFQ = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [rfqRes, itemsRes, invRes, quotesRes, qiRes] = await Promise.all([
      supabase.from("rfq_requests").select("*").eq("id", data.id).single(),
      supabase.from("rfq_items").select("*").eq("rfq_id", data.id),
      supabase.from("rfq_invitations").select("*, suppliers(id,name,email)").eq("rfq_id", data.id),
      supabase.from("rfq_quotes").select("*, suppliers(id,name,email)").eq("rfq_id", data.id),
      supabase
        .from("rfq_quote_items")
        .select("*")
        .in(
          "quote_id",
          (await supabase.from("rfq_quotes").select("id").eq("rfq_id", data.id)).data?.map(
            (q: any) => q.id,
          ) ?? [],
        ),
    ]);
    if (rfqRes.error) throw new Error(rfqRes.error.message);
    return {
      rfq: rfqRes.data,
      items: itemsRes.data ?? [],
      invitations: invRes.data ?? [],
      quotes: quotesRes.data ?? [],
      quote_items: qiRes.data ?? [],
    };
  });

export const inviteSuppliers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        rfq_id: z.string().uuid(),
        supplier_ids: z.array(z.string().uuid()).min(1),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("rfq_invitations").upsert(
      data.supplier_ids.map((s) => ({ rfq_id: data.rfq_id, supplier_id: s })),
      { onConflict: "rfq_id,supplier_id", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    await supabase.from("rfq_requests").update({ status: "sent" }).eq("id", data.rfq_id);
    return { ok: true };
  });

export const awardQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        rfq_id: z.string().uuid(),
        quote_id: z.string().uuid(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase.from("rfq_quotes").update({ status: "rejected" }).eq("rfq_id", data.rfq_id);
    await supabase.from("rfq_quotes").update({ status: "awarded" }).eq("id", data.quote_id);
    const { data: q } = await supabase
      .from("rfq_quotes")
      .select("*, rfq_quote_items(*, rfq_items(name)), rfq_requests(currency)")
      .eq("id", data.quote_id)
      .single();
    await supabase
      .from("rfq_requests")
      .update({ status: "awarded", awarded_quote_id: data.quote_id })
      .eq("id", data.rfq_id);

    // Convert to purchase order
    const orderNumber = `PO-${Date.now()}`;
    const { data: po, error: poErr } = await supabase
      .from("purchase_orders")
      .insert({
        order_number: orderNumber,
        supplier_id: (q as any).supplier_id,
        requested_by: userId,
        status: "pending",
        currency: (q as any).currency,
        subtotal: (q as any).total,
        total: (q as any).total,
        notes: `Issu de RFQ ${data.rfq_id}`,
      })
      .select("id")
      .single();

    if (!poErr && po) {
      const lines = ((q as any).rfq_quote_items ?? []).map((qi: any) => ({
        order_id: po.id,
        product_name: qi.rfq_items?.name ?? "Article",
        quantity: 1,
        unit_price: qi.unit_price,
        line_total: qi.line_total,
      }));
      if (lines.length) await supabase.from("purchase_order_items").insert(lines);
    }
    return { ok: true, purchase_order_id: po?.id };
  });

export const closeRFQ = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), status: z.enum(["closed", "cancelled"]) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("rfq_requests")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listSuppliersForRFQ = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("suppliers")
      .select("id, name, email")
      .eq("active", true)
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });
