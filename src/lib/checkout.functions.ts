import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { loadAndCheckPromo, redeemPromo } from "./promo.functions";

const CheckoutSchema = z.object({
  buyer_name: z.string().min(2).max(120),
  buyer_phone: z.string().min(6).max(30),
  buyer_email: z.string().email().optional().nullable(),
  shipping_address: z.string().min(3).max(400),
  shipping_city: z.string().max(120).optional().nullable(),
  shipping_country: z.string().max(120).optional().nullable(),
  notes: z.string().max(600).optional().nullable(),
  promo_code: z.string().min(2).max(50).optional().nullable(),
});

export const checkoutCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => CheckoutSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const { data: cartRows, error: cartErr } = await supabaseAdmin
      .from("cart_items")
      .select(
        `id, product_id, supplier_id, variant_id, quantity,
         product:supplier_products(id, name, unit_price, currency, stock, active)`,
      )
      .eq("user_id", userId);
    if (cartErr) throw new Error(cartErr.message);
    if (!cartRows || cartRows.length === 0) throw new Error("Panier vide");

    type Row = (typeof cartRows)[number];
    const valid = cartRows.filter(
      (r: Row) =>
        r.product &&
        (r.product as unknown as { active: boolean }).active &&
        (r.product as unknown as { stock: number }).stock >= r.quantity,
    );
    if (valid.length === 0) throw new Error("Aucun article disponible");

    const currency = (valid[0].product as unknown as { currency: string }).currency;

    // Build promo lines (cents)
    const promoLines = valid.map((r) => ({
      product_id: r.product_id,
      supplier_id: r.supplier_id,
      unit_price_cents: Math.round(
        Number((r.product as unknown as { unit_price: number }).unit_price) * 100,
      ),
      quantity: r.quantity,
    }));

    let promoCodeId: string | null = null;
    let promoCode: string | null = null;
    let totalDiscountCents = 0;
    if (data.promo_code) {
      const res = await loadAndCheckPromo(data.promo_code, userId, currency, promoLines);
      if (!res.ok) throw new Error(`Code promo: ${res.reason}`);
      promoCodeId = res.promo.id;
      promoCode = res.promo.code;
      totalDiscountCents = res.discount;
    }

    // Group by supplier
    const groups = new Map<string, typeof valid>();
    for (const r of valid) {
      const list = groups.get(r.supplier_id) ?? [];
      list.push(r);
      groups.set(r.supplier_id, list);
    }

    // Total subtotal in cents for proportional allocation
    const grandSubtotalCents = promoLines.reduce(
      (s, l) => s + l.unit_price_cents * l.quantity,
      0,
    );

    const orderIds: string[] = [];
    let remainingDiscount = totalDiscountCents;
    const groupArr = Array.from(groups.entries());
    for (let i = 0; i < groupArr.length; i++) {
      const [supplierId, rows] = groupArr[i];
      const subtotal = rows.reduce(
        (s, r) =>
          s + Number((r.product as unknown as { unit_price: number }).unit_price) * r.quantity,
        0,
      );
      const subtotalCents = Math.round(subtotal * 100);

      // Allocate discount proportionally; last group absorbs rounding remainder
      let groupDiscountCents = 0;
      if (totalDiscountCents > 0) {
        if (i === groupArr.length - 1) {
          groupDiscountCents = remainingDiscount;
        } else {
          groupDiscountCents = Math.floor(
            (totalDiscountCents * subtotalCents) / grandSubtotalCents,
          );
          remainingDiscount -= groupDiscountCents;
        }
        if (groupDiscountCents > subtotalCents) groupDiscountCents = subtotalCents;
      }
      const groupDiscount = groupDiscountCents / 100;
      const total = Math.max(0, subtotal - groupDiscount);

      const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 999)}`;
      const { data: order, error } = await supabaseAdmin
        .from("supplier_orders")
        .insert({
          order_number: orderNumber,
          supplier_id: supplierId,
          buyer_id: userId,
          buyer_name: data.buyer_name,
          buyer_phone: data.buyer_phone,
          buyer_email: data.buyer_email ?? null,
          shipping_address: data.shipping_address,
          shipping_city: data.shipping_city ?? null,
          shipping_country: data.shipping_country ?? null,
          notes: data.notes ?? null,
          subtotal,
          shipping_fee: 0,
          total,
          discount: groupDiscount,
          promo_code_id: promoCodeId,
          promo_code: promoCode,
          currency,
          status: "pending",
          payment_method: "cod",
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      const items = rows.map((r) => ({
        order_id: order.id,
        product_id: r.product_id,
        product_name: (r.product as unknown as { name: string }).name,
        unit_price: (r.product as unknown as { unit_price: number }).unit_price,
        quantity: r.quantity,
        line_total:
          Number((r.product as unknown as { unit_price: number }).unit_price) * r.quantity,
      }));
      const { error: e2 } = await supabaseAdmin.from("supplier_order_items").insert(items);
      if (e2) throw new Error(e2.message);

      orderIds.push(order.id);
    }

    if (promoCodeId && totalDiscountCents > 0 && orderIds.length > 0) {
      await redeemPromo({
        promoCodeId,
        userId,
        orderId: orderIds[0],
        orderKind: "supplier",
        discountCents: totalDiscountCents,
      });
    }

    await supabaseAdmin.from("cart_items").delete().eq("user_id", userId);
    return { order_ids: orderIds, discount_cents: totalDiscountCents };
  });
