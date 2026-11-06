-- P2 / Q8 (docs/PLAN-PERFECTIONNEMENT.md): cart_items had no foreign key, so
-- the cart page's embedded product (product:supplier_products(...)) was
-- refused by PostgREST (PGRST200) and the cart always showed empty.
-- Lines whose product, supplier or account no longer exists are useless:
-- they are removed before the keys are added.
DELETE FROM public.cart_items c
WHERE NOT EXISTS (SELECT 1 FROM public.supplier_products p WHERE p.id = c.product_id)
   OR NOT EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = c.supplier_id)
   OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = c.user_id)
   OR (c.variant_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.product_variants v WHERE v.id = c.variant_id));

ALTER TABLE public.cart_items
  ADD CONSTRAINT cart_items_product_id_fkey
    FOREIGN KEY (product_id) REFERENCES public.supplier_products(id) ON DELETE CASCADE,
  ADD CONSTRAINT cart_items_supplier_id_fkey
    FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE,
  ADD CONSTRAINT cart_items_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD CONSTRAINT cart_items_variant_id_fkey
    FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_cart_items_product ON public.cart_items(product_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_supplier ON public.cart_items(supplier_id);

NOTIFY pgrst, 'reload schema';
