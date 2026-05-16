
-- 1. Add 'supplier' to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'supplier';

-- 2. Add owner_id to suppliers
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS owner_id uuid;
CREATE INDEX IF NOT EXISTS idx_suppliers_owner_id ON public.suppliers(owner_id);

-- 3. RLS: suppliers can manage their own supplier row
DROP POLICY IF EXISTS "Supplier owner manages own supplier" ON public.suppliers;
CREATE POLICY "Supplier owner manages own supplier"
ON public.suppliers
FOR ALL
TO authenticated
USING (owner_id = auth.uid())
WITH CHECK (owner_id = auth.uid());

-- 4. RLS: supplier owner manages own products
DROP POLICY IF EXISTS "Supplier owner manages own products" ON public.supplier_products;
CREATE POLICY "Supplier owner manages own products"
ON public.supplier_products
FOR ALL
TO authenticated
USING (EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = supplier_products.supplier_id AND s.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = supplier_products.supplier_id AND s.owner_id = auth.uid()));
