-- Supplier storefronts
CREATE TABLE public.supplier_storefronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  slug text NOT NULL UNIQUE,
  shop_name text NOT NULL,
  bio text,
  logo_url text,
  banner_url text,
  currency text NOT NULL DEFAULT 'DZD',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_storefronts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public views active storefronts" ON public.supplier_storefronts
FOR SELECT USING (active = true OR owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'));

CREATE POLICY "Owner manages storefront" ON public.supplier_storefronts
FOR ALL TO authenticated
USING (owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'))
WITH CHECK (owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'));

CREATE TRIGGER trg_supplier_storefronts_updated
BEFORE UPDATE ON public.supplier_storefronts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Extend supplier_products
ALTER TABLE public.supplier_products
  ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shop_category text;

-- Allow storefront owner to manage own products
CREATE POLICY "Storefront owner manages own products" ON public.supplier_products
FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.supplier_storefronts s WHERE s.supplier_id = supplier_products.supplier_id AND s.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.supplier_storefronts s WHERE s.supplier_id = supplier_products.supplier_id AND s.owner_id = auth.uid()));

CREATE POLICY "Public views active shop products" ON public.supplier_products
FOR SELECT USING (active = true AND EXISTS (SELECT 1 FROM public.supplier_storefronts s WHERE s.supplier_id = supplier_products.supplier_id AND s.active = true));

-- Product variants
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  name text NOT NULL,
  sku text,
  price numeric NOT NULL DEFAULT 0,
  stock integer NOT NULL DEFAULT 0,
  attributes jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_product_variants_product ON public.product_variants(product_id);
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public views active variants" ON public.product_variants
FOR SELECT USING (active = true OR EXISTS (
  SELECT 1 FROM public.supplier_products p
  JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
  WHERE p.id = product_variants.product_id AND (s.owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'))
));

CREATE POLICY "Owner manages variants" ON public.product_variants
FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.supplier_products p
  JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
  WHERE p.id = product_variants.product_id AND (s.owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.supplier_products p
  JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
  WHERE p.id = product_variants.product_id AND (s.owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'))
));

CREATE TRIGGER trg_product_variants_updated
BEFORE UPDATE ON public.product_variants
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Cart
CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  supplier_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, product_id, variant_id)
);
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User manages own cart" ON public.cart_items
FOR ALL TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE TRIGGER trg_cart_items_updated
BEFORE UPDATE ON public.cart_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Supplier orders (customer-facing storefront orders)
CREATE TABLE public.supplier_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  supplier_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  buyer_name text NOT NULL,
  buyer_phone text NOT NULL,
  buyer_email text,
  shipping_address text NOT NULL,
  shipping_city text,
  shipping_country text,
  notes text,
  subtotal numeric NOT NULL DEFAULT 0,
  shipping_fee numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  status text NOT NULL DEFAULT 'pending',
  payment_method text NOT NULL DEFAULT 'cod',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_supplier_orders_supplier ON public.supplier_orders(supplier_id);
CREATE INDEX idx_supplier_orders_buyer ON public.supplier_orders(buyer_id);
ALTER TABLE public.supplier_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyer views own orders" ON public.supplier_orders
FOR SELECT TO authenticated
USING (buyer_id = auth.uid());

CREATE POLICY "Buyer creates own orders" ON public.supplier_orders
FOR INSERT TO authenticated
WITH CHECK (buyer_id = auth.uid());

CREATE POLICY "Storefront owner views/updates orders" ON public.supplier_orders
FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.supplier_storefronts s WHERE s.supplier_id = supplier_orders.supplier_id AND s.owner_id = auth.uid()) OR has_role(auth.uid(),'clinic_admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.supplier_storefronts s WHERE s.supplier_id = supplier_orders.supplier_id AND s.owner_id = auth.uid()) OR has_role(auth.uid(),'clinic_admin'));

CREATE TRIGGER trg_supplier_orders_updated
BEFORE UPDATE ON public.supplier_orders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Supplier order items
CREATE TABLE public.supplier_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  product_id uuid,
  variant_id uuid,
  product_name text NOT NULL,
  variant_name text,
  unit_price numeric NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 1,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_supplier_order_items_order ON public.supplier_order_items(order_id);
ALTER TABLE public.supplier_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyer views own order items" ON public.supplier_order_items
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.supplier_orders o WHERE o.id = supplier_order_items.order_id AND o.buyer_id = auth.uid()));

CREATE POLICY "Buyer inserts items for own orders" ON public.supplier_order_items
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.supplier_orders o WHERE o.id = supplier_order_items.order_id AND o.buyer_id = auth.uid()));

CREATE POLICY "Storefront owner views order items" ON public.supplier_order_items
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.supplier_orders o
  JOIN public.supplier_storefronts s ON s.supplier_id = o.supplier_id
  WHERE o.id = supplier_order_items.order_id AND (s.owner_id = auth.uid() OR has_role(auth.uid(),'clinic_admin'))
));