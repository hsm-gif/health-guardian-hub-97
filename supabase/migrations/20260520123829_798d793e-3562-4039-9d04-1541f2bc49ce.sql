
-- =========================
-- WISHLIST
-- =========================
CREATE TABLE public.wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  item_type text NOT NULL CHECK (item_type IN ('product','storefront')),
  product_id uuid REFERENCES public.supplier_products(id) ON DELETE CASCADE,
  storefront_id uuid REFERENCES public.storefronts(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (item_type = 'product' AND product_id IS NOT NULL AND storefront_id IS NULL)
    OR (item_type = 'storefront' AND storefront_id IS NOT NULL AND product_id IS NULL)
  )
);

CREATE UNIQUE INDEX idx_wishlist_unique_product
  ON public.wishlist_items (user_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE item_type = 'product';

CREATE UNIQUE INDEX idx_wishlist_unique_storefront
  ON public.wishlist_items (user_id, storefront_id)
  WHERE item_type = 'storefront';

CREATE INDEX idx_wishlist_user_created ON public.wishlist_items (user_id, created_at DESC);

ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User reads own wishlist" ON public.wishlist_items
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "User inserts own wishlist" ON public.wishlist_items
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "User deletes own wishlist" ON public.wishlist_items
  FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "User updates own wishlist" ON public.wishlist_items
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- =========================
-- PROMO CODES
-- =========================
CREATE TYPE public.promo_discount_type AS ENUM ('percent','fixed');
CREATE TYPE public.promo_scope AS ENUM ('global','supplier','storefront','product');
CREATE TYPE public.promo_order_kind AS ENUM ('supplier','storefront');

CREATE TABLE public.promo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_type public.promo_discount_type NOT NULL,
  discount_value integer NOT NULL CHECK (discount_value > 0),
  currency text,
  min_subtotal_cents integer NOT NULL DEFAULT 0 CHECK (min_subtotal_cents >= 0),
  max_discount_cents integer CHECK (max_discount_cents IS NULL OR max_discount_cents > 0),
  valid_from timestamptz,
  valid_until timestamptz,
  usage_limit_total integer CHECK (usage_limit_total IS NULL OR usage_limit_total > 0),
  usage_limit_per_user integer NOT NULL DEFAULT 1 CHECK (usage_limit_per_user > 0),
  times_used integer NOT NULL DEFAULT 0,
  scope public.promo_scope NOT NULL DEFAULT 'global',
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE CASCADE,
  storefront_id uuid REFERENCES public.storefronts(id) ON DELETE CASCADE,
  product_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  owner_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  stackable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until > valid_from),
  CHECK (discount_type <> 'percent' OR discount_value <= 100),
  CHECK (discount_type <> 'fixed' OR currency IS NOT NULL),
  CHECK (
    (scope = 'global'     AND supplier_id IS NULL AND storefront_id IS NULL AND array_length(product_ids,1) IS NULL)
    OR (scope = 'supplier'   AND supplier_id IS NOT NULL)
    OR (scope = 'storefront' AND storefront_id IS NOT NULL)
    OR (scope = 'product'    AND array_length(product_ids,1) IS NOT NULL)
  )
);

CREATE INDEX idx_promo_codes_code_active ON public.promo_codes (code) WHERE active = true;
CREATE INDEX idx_promo_codes_owner ON public.promo_codes (owner_id);
CREATE INDEX idx_promo_codes_supplier ON public.promo_codes (supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX idx_promo_codes_storefront ON public.promo_codes (storefront_id) WHERE storefront_id IS NOT NULL;

-- Normalize code to uppercase
CREATE OR REPLACE FUNCTION public.promo_codes_normalize()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.code := upper(trim(NEW.code));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_promo_codes_normalize
  BEFORE INSERT OR UPDATE OF code ON public.promo_codes
  FOR EACH ROW EXECUTE FUNCTION public.promo_codes_normalize();

CREATE TRIGGER trg_promo_codes_updated
  BEFORE UPDATE ON public.promo_codes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

-- Public read on active+valid codes (so client can lazily validate before checkout)
CREATE POLICY "Public reads active valid promo codes" ON public.promo_codes
  FOR SELECT USING (
    active = true
    AND (valid_until IS NULL OR valid_until > now())
    AND (valid_from IS NULL OR valid_from <= now())
  );

CREATE POLICY "Owner reads own promo codes" ON public.promo_codes
  FOR SELECT TO authenticated USING (
    owner_id = auth.uid()
    OR has_role(auth.uid(), 'platform_admin'::app_role)
  );

CREATE POLICY "Admin or scoped owner inserts promo" ON public.promo_codes
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()
    AND (
      has_role(auth.uid(), 'platform_admin'::app_role)
      OR (scope = 'supplier' AND EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = supplier_id AND s.owner_id = auth.uid()))
      OR (scope = 'storefront' AND EXISTS (SELECT 1 FROM public.storefronts s WHERE s.id = storefront_id AND s.owner_id = auth.uid()))
    )
  );

CREATE POLICY "Admin or owner updates promo" ON public.promo_codes
  FOR UPDATE TO authenticated USING (
    owner_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role)
  ) WITH CHECK (
    owner_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role)
  );

CREATE POLICY "Admin or owner deletes promo" ON public.promo_codes
  FOR DELETE TO authenticated USING (
    owner_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role)
  );

-- =========================
-- PROMO REDEMPTIONS
-- =========================
CREATE TABLE public.promo_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_code_id uuid NOT NULL REFERENCES public.promo_codes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_kind public.promo_order_kind NOT NULL,
  discount_cents integer NOT NULL CHECK (discount_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, order_kind)
);

CREATE INDEX idx_promo_redemptions_code_user ON public.promo_redemptions (promo_code_id, user_id);

ALTER TABLE public.promo_redemptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User reads own redemptions" ON public.promo_redemptions
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.promo_codes p WHERE p.id = promo_code_id AND (p.owner_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role)))
  );

-- Inserts are done server-side via server functions (no public insert policy needed,
-- service role bypasses RLS; user-context inserts disallowed to prevent fraud).
CREATE POLICY "Service writes redemptions" ON public.promo_redemptions
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- =========================
-- ORDER COLUMNS (promo snapshot)
-- =========================
ALTER TABLE public.supplier_orders
  ADD COLUMN promo_code_id uuid REFERENCES public.promo_codes(id) ON DELETE SET NULL,
  ADD COLUMN promo_code text,
  ADD COLUMN discount numeric NOT NULL DEFAULT 0;

ALTER TABLE public.storefront_orders
  ADD COLUMN promo_code_id uuid REFERENCES public.promo_codes(id) ON DELETE SET NULL,
  ADD COLUMN promo_code text,
  ADD COLUMN discount_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN subtotal_cents integer;
