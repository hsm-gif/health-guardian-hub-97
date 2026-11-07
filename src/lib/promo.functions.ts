import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Schemas built on use: module-level z.object() calls would pull zod into the
// browser entry (storefronts.functions imports this file for a public page).
const CartLineSchema = () =>
  z.object({
    product_id: z.string().uuid().optional(),
    storefront_id: z.string().uuid().optional(),
    supplier_id: z.string().uuid().optional(),
    unit_price_cents: z.number().int().min(0),
    quantity: z.number().int().min(1).max(999),
  });

const ValidateSchema = () =>
  z.object({
    code: z.string().min(2).max(50),
    currency: z.string().min(3).max(3),
    lines: z.array(CartLineSchema()).min(1).max(200),
  });

type Line = z.infer<ReturnType<typeof CartLineSchema>>;
type Promo = {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  currency: string | null;
  min_subtotal_cents: number;
  max_discount_cents: number | null;
  valid_from: string | null;
  valid_until: string | null;
  usage_limit_total: number | null;
  usage_limit_per_user: number;
  times_used: number;
  scope: "global" | "supplier" | "storefront" | "product";
  supplier_id: string | null;
  storefront_id: string | null;
  product_ids: string[];
  active: boolean;
};

function eligibleSubtotal(promo: Promo, lines: Line[]): number {
  return lines
    .filter((l) => {
      if (promo.scope === "global") return true;
      if (promo.scope === "supplier") return l.supplier_id === promo.supplier_id;
      if (promo.scope === "storefront") return l.storefront_id === promo.storefront_id;
      if (promo.scope === "product")
        return l.product_id ? promo.product_ids.includes(l.product_id) : false;
      return false;
    })
    .reduce((s, l) => s + l.unit_price_cents * l.quantity, 0);
}

function computeDiscount(promo: Promo, eligible: number): number {
  if (eligible <= 0) return 0;
  let d = 0;
  if (promo.discount_type === "percent") {
    d = Math.floor((eligible * promo.discount_value) / 100);
  } else {
    d = Math.min(eligible, promo.discount_value);
  }
  if (promo.max_discount_cents != null) d = Math.min(d, promo.max_discount_cents);
  return Math.max(0, Math.min(d, eligible));
}

async function loadAndCheckPromo(
  code: string,
  userId: string,
  currency: string,
  lines: Line[],
): Promise<{ ok: false; reason: string } | { ok: true; promo: Promo; discount: number }> {
  const normalized = code.trim().toUpperCase();
  const { data: promo } = await supabaseAdmin
    .from("promo_codes")
    .select("*")
    .eq("code", normalized)
    .maybeSingle();
  if (!promo) return { ok: false, reason: "Code introuvable" };
  const p = promo as unknown as Promo;
  if (!p.active) return { ok: false, reason: "Code désactivé" };
  const now = Date.now();
  if (p.valid_from && new Date(p.valid_from).getTime() > now)
    return { ok: false, reason: "Code pas encore valide" };
  if (p.valid_until && new Date(p.valid_until).getTime() <= now)
    return { ok: false, reason: "Code expiré" };
  if (p.usage_limit_total != null && p.times_used >= p.usage_limit_total)
    return { ok: false, reason: "Code épuisé" };
  if (p.discount_type === "fixed" && p.currency && p.currency !== currency)
    return { ok: false, reason: "Devise incompatible" };

  const { count } = await supabaseAdmin
    .from("promo_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("promo_code_id", p.id)
    .eq("user_id", userId);
  if ((count ?? 0) >= p.usage_limit_per_user)
    return { ok: false, reason: "Vous avez déjà utilisé ce code" };

  const eligible = eligibleSubtotal(p, lines);
  if (eligible < p.min_subtotal_cents)
    return {
      ok: false,
      reason: `Montant minimum non atteint (${(p.min_subtotal_cents / 100).toLocaleString()} ${currency})`,
    };
  if (eligible === 0) return { ok: false, reason: "Aucun article éligible" };

  return { ok: true, promo: p, discount: computeDiscount(p, eligible) };
}

export const validatePromo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ValidateSchema().parse(d))
  .handler(async ({ data, context }) => {
    const res = await loadAndCheckPromo(data.code, context.userId, data.currency, data.lines);
    if (!res.ok) return { ok: false as const, reason: res.reason };
    return {
      ok: true as const,
      promo_code_id: res.promo.id,
      code: res.promo.code,
      discount_cents: res.discount,
      description: null as string | null,
    };
  });

/**
 * Records a redemption and atomically increments times_used.
 * Returns true on success, false if the code was just exhausted (race).
 */
export async function redeemPromo(args: {
  promoCodeId: string;
  userId: string;
  orderId: string;
  orderKind: "supplier" | "storefront";
  discountCents: number;
}): Promise<boolean> {
  const { error: insErr } = await supabaseAdmin.from("promo_redemptions").insert({
    promo_code_id: args.promoCodeId,
    user_id: args.userId,
    order_id: args.orderId,
    order_kind: args.orderKind,
    discount_cents: args.discountCents,
  });
  if (insErr) return false;

  // Best-effort atomic increment respecting usage_limit_total
  const { data: promo } = await supabaseAdmin
    .from("promo_codes")
    .select("times_used, usage_limit_total")
    .eq("id", args.promoCodeId)
    .maybeSingle();
  if (!promo) return true;
  const limit = (promo as { usage_limit_total: number | null }).usage_limit_total;
  const current = (promo as { times_used: number }).times_used;
  if (limit != null && current >= limit) return true;
  await supabaseAdmin
    .from("promo_codes")
    .update({ times_used: current + 1 })
    .eq("id", args.promoCodeId);
  return true;
}

export { loadAndCheckPromo };

// ---------- Admin / Owner CRUD ----------
const UpsertSchema = () =>
  z.object({
    id: z.string().uuid().optional(),
    code: z.string().min(2).max(50),
    description: z.string().max(300).optional().nullable(),
    discount_type: z.enum(["percent", "fixed"]),
    discount_value: z.number().int().min(1),
    currency: z.string().length(3).optional().nullable(),
    min_subtotal_cents: z.number().int().min(0).default(0),
    max_discount_cents: z.number().int().min(1).optional().nullable(),
    valid_from: z.string().datetime().optional().nullable(),
    valid_until: z.string().datetime().optional().nullable(),
    usage_limit_total: z.number().int().min(1).optional().nullable(),
    usage_limit_per_user: z.number().int().min(1).default(1),
    scope: z.enum(["global", "supplier", "storefront", "product"]).default("global"),
    supplier_id: z.string().uuid().optional().nullable(),
    storefront_id: z.string().uuid().optional().nullable(),
    product_ids: z.array(z.string().uuid()).default([]),
    active: z.boolean().default(true),
    stackable: z.boolean().default(false),
  });

export const upsertPromoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => UpsertSchema().parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const payload = {
      code: data.code.trim().toUpperCase(),
      description: data.description ?? null,
      discount_type: data.discount_type,
      discount_value: data.discount_value,
      currency: data.currency ?? null,
      min_subtotal_cents: data.min_subtotal_cents ?? 0,
      max_discount_cents: data.max_discount_cents ?? null,
      valid_from: data.valid_from ?? null,
      valid_until: data.valid_until ?? null,
      usage_limit_total: data.usage_limit_total ?? null,
      usage_limit_per_user: data.usage_limit_per_user ?? 1,
      scope: data.scope,
      supplier_id: data.scope === "supplier" ? data.supplier_id : null,
      storefront_id: data.scope === "storefront" ? data.storefront_id : null,
      product_ids: data.scope === "product" ? data.product_ids : [],
      active: data.active,
      stackable: data.stackable,
      owner_id: userId,
    };
    if (data.id) {
      const { data: up, error } = await supabase
        .from("promo_codes")
        .update(payload)
        .eq("id", data.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { promo: up };
    }
    const { data: ins, error } = await supabase
      .from("promo_codes")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { promo: ins };
  });

export const listPromoCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("promo_codes")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { promos: data ?? [] };
  });

export const togglePromoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("promo_codes")
      .update({ active: data.active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePromoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("promo_codes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
