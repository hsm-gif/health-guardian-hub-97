
-- Suppliers
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text,
  contact_name text,
  email text,
  phone text,
  address text,
  city text,
  country text DEFAULT 'DZ',
  website text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage suppliers" ON public.suppliers FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE POLICY "Staff view active suppliers" ON public.suppliers FOR SELECT TO authenticated
  USING (active = true OR has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE TRIGGER trg_suppliers_updated BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Supplier products catalog
CREATE TABLE public.supplier_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  sku text,
  name text NOT NULL,
  category text,
  description text,
  unit text NOT NULL DEFAULT 'unit',
  unit_price numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  stock integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage supplier products" ON public.supplier_products FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE POLICY "Staff view active products" ON public.supplier_products FOR SELECT TO authenticated
  USING (active = true OR has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE TRIGGER trg_supplier_products_updated BEFORE UPDATE ON public.supplier_products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_supplier_products_supplier ON public.supplier_products(supplier_id);

-- Purchase orders
CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending|approved|sent|received|cancelled
  subtotal numeric NOT NULL DEFAULT 0,
  tax numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  notes text,
  expected_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage all purchase orders" ON public.purchase_orders FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE POLICY "Staff create purchase orders" ON public.purchase_orders FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND (has_role(auth.uid(), 'doctor'::app_role)
      OR has_role(auth.uid(), 'lab_technician'::app_role)
      OR has_role(auth.uid(), 'clinic_admin'::app_role))
  );

CREATE POLICY "Staff view own purchase orders" ON public.purchase_orders FOR SELECT TO authenticated
  USING (requested_by = auth.uid() OR has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE TRIGGER trg_purchase_orders_updated BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Purchase order items
CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.supplier_products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage all order items" ON public.purchase_order_items FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE POLICY "Staff manage own order items" ON public.purchase_order_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_orders o WHERE o.id = order_id AND o.requested_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_orders o WHERE o.id = order_id AND o.requested_by = auth.uid()));

CREATE INDEX idx_po_items_order ON public.purchase_order_items(order_id);
