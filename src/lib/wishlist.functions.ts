import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AddSchema = z.object({
  item_type: z.enum(["product", "storefront"]),
  product_id: z.string().uuid().optional().nullable(),
  storefront_id: z.string().uuid().optional().nullable(),
  variant_id: z.string().uuid().optional().nullable(),
  note: z.string().max(300).optional().nullable(),
});

export const listWishlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("wishlist_items")
      .select(
        `id, item_type, product_id, storefront_id, variant_id, note, created_at,
         product:supplier_products(id, name, unit_price, currency, stock, images, supplier_id, active),
         storefront:storefronts(id, title, slug, hero_image_url, price_cents, currency, status, kind)`,
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });

export const addToWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AddSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.item_type === "product" && !data.product_id)
      throw new Error("product_id requis");
    if (data.item_type === "storefront" && !data.storefront_id)
      throw new Error("storefront_id requis");

    const { data: existing } = await supabase
      .from("wishlist_items")
      .select("id")
      .eq("user_id", userId)
      .eq("item_type", data.item_type)
      .eq(
        data.item_type === "product" ? "product_id" : "storefront_id",
        (data.item_type === "product" ? data.product_id : data.storefront_id)!,
      )
      .maybeSingle();
    if (existing) return { id: existing.id, created: false };

    const { data: ins, error } = await supabase
      .from("wishlist_items")
      .insert({
        user_id: userId,
        item_type: data.item_type,
        product_id: data.item_type === "product" ? data.product_id : null,
        storefront_id: data.item_type === "storefront" ? data.storefront_id : null,
        variant_id: data.variant_id ?? null,
        note: data.note ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: ins.id, created: true };
  });

export const removeFromWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        product_id: z.string().uuid().optional(),
        storefront_id: z.string().uuid().optional(),
      })
      .refine((v) => v.id || v.product_id || v.storefront_id, "id requis")
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    let q = supabase.from("wishlist_items").delete().eq("user_id", userId);
    if (data.id) q = q.eq("id", data.id);
    else if (data.product_id) q = q.eq("product_id", data.product_id);
    else if (data.storefront_id) q = q.eq("storefront_id", data.storefront_id);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const moveWishlistToCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: it } = await supabase
      .from("wishlist_items")
      .select("id, product_id, variant_id, product:supplier_products(supplier_id, active, stock)")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!it || !it.product_id || !it.product) throw new Error("Item invalide");
    const prod = it.product as unknown as { supplier_id: string; active: boolean; stock: number };
    if (!prod.active || prod.stock <= 0) throw new Error("Produit indisponible");

    const { error: e1 } = await supabase.from("cart_items").upsert(
      {
        user_id: userId,
        product_id: it.product_id,
        supplier_id: prod.supplier_id,
        variant_id: it.variant_id ?? null,
        quantity: 1,
      },
      { onConflict: "user_id,product_id,variant_id" },
    );
    if (e1) throw new Error(e1.message);

    await supabase.from("wishlist_items").delete().eq("id", it.id);
    return { ok: true };
  });
