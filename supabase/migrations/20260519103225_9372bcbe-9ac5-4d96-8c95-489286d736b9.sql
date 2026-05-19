
-- 1) Update first-user trigger: bootstrap platform_admin only
CREATE OR REPLACE FUNCTION public.handle_new_user_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Bootstrap: first ever user becomes the platform admin
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'platform_admin') THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'platform_admin')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

-- 2) Platform-scope tables: clinic_admin -> platform_admin

-- admin_actions
DROP POLICY IF EXISTS "Clinic admins can view audit log" ON public.admin_actions;
CREATE POLICY "Platform admins can view audit log"
  ON public.admin_actions FOR SELECT
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- billing_codes
DROP POLICY IF EXISTS "Admins manage billing codes" ON public.billing_codes;
DROP POLICY IF EXISTS "View active billing codes" ON public.billing_codes;
CREATE POLICY "Platform admins manage billing codes"
  ON public.billing_codes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "View active billing codes"
  ON public.billing_codes FOR SELECT TO authenticated
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- diseases
DROP POLICY IF EXISTS "Admins manage diseases" ON public.diseases;
DROP POLICY IF EXISTS "Public can view active diseases" ON public.diseases;
CREATE POLICY "Platform admins manage diseases"
  ON public.diseases FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Public can view active diseases"
  ON public.diseases FOR SELECT
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- label_templates
DROP POLICY IF EXISTS "Admins manage label templates" ON public.label_templates;
DROP POLICY IF EXISTS "View active templates" ON public.label_templates;
CREATE POLICY "Platform admins manage label templates"
  ON public.label_templates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "View active templates"
  ON public.label_templates FOR SELECT TO authenticated
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- platform_ads
DROP POLICY IF EXISTS "Platform admins manage ads" ON public.platform_ads;
CREATE POLICY "Platform admins manage ads"
  ON public.platform_ads FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

-- pricing_rules
DROP POLICY IF EXISTS "Admins manage pricing" ON public.pricing_rules;
DROP POLICY IF EXISTS "Public can view active pricing" ON public.pricing_rules;
CREATE POLICY "Platform admins manage pricing"
  ON public.pricing_rules FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Public can view active pricing"
  ON public.pricing_rules FOR SELECT
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- suppliers (catalog admin)
DROP POLICY IF EXISTS "Admins manage suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Staff view active suppliers" ON public.suppliers;
CREATE POLICY "Platform admins manage suppliers"
  ON public.suppliers FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Staff view active suppliers"
  ON public.suppliers FOR SELECT
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- supplier_products
DROP POLICY IF EXISTS "Admins manage supplier products" ON public.supplier_products;
DROP POLICY IF EXISTS "Staff view active products" ON public.supplier_products;
CREATE POLICY "Platform admins manage supplier products"
  ON public.supplier_products FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Staff view active products"
  ON public.supplier_products FOR SELECT
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));

-- product_variants
DROP POLICY IF EXISTS "Owner manages variants" ON public.product_variants;
DROP POLICY IF EXISTS "Public views active variants" ON public.product_variants;
CREATE POLICY "Owner or platform admin manages variants"
  ON public.product_variants FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.supplier_products p
    JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
    WHERE p.id = product_variants.product_id
      AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.supplier_products p
    JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
    WHERE p.id = product_variants.product_id
      AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  ));
CREATE POLICY "Public views active variants"
  ON public.product_variants FOR SELECT
  USING (active = true OR EXISTS (
    SELECT 1 FROM public.supplier_products p
    JOIN public.supplier_storefronts s ON s.supplier_id = p.supplier_id
    WHERE p.id = product_variants.product_id
      AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  ));

-- supplier_storefronts
DROP POLICY IF EXISTS "Owner manages storefront" ON public.supplier_storefronts;
DROP POLICY IF EXISTS "Public views active storefronts" ON public.supplier_storefronts;
CREATE POLICY "Owner or platform admin manages storefront"
  ON public.supplier_storefronts FOR ALL
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Public views active storefronts"
  ON public.supplier_storefronts FOR SELECT
  USING (active = true OR owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

-- supplier_orders
DROP POLICY IF EXISTS "Storefront owner views/updates orders" ON public.supplier_orders;
CREATE POLICY "Storefront owner views/updates orders"
  ON public.supplier_orders FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.supplier_storefronts s
    WHERE s.supplier_id = supplier_orders.supplier_id AND s.owner_id = auth.uid()
  ) OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.supplier_storefronts s
    WHERE s.supplier_id = supplier_orders.supplier_id AND s.owner_id = auth.uid()
  ) OR public.has_role(auth.uid(), 'platform_admin'));

-- supplier_order_items
DROP POLICY IF EXISTS "Storefront owner views order items" ON public.supplier_order_items;
CREATE POLICY "Storefront owner views order items"
  ON public.supplier_order_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.supplier_orders o
    JOIN public.supplier_storefronts s ON s.supplier_id = o.supplier_id
    WHERE o.id = supplier_order_items.order_id
      AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.supplier_orders o
    JOIN public.supplier_storefronts s ON s.supplier_id = o.supplier_id
    WHERE o.id = supplier_order_items.order_id
      AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
  ));

-- purchase_orders
DROP POLICY IF EXISTS "Admins manage all purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Staff view own purchase orders" ON public.purchase_orders;
CREATE POLICY "Platform admins manage all purchase orders"
  ON public.purchase_orders FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Staff view own purchase orders"
  ON public.purchase_orders FOR SELECT
  USING (requested_by = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

-- purchase_order_items
DROP POLICY IF EXISTS "Admins manage all order items" ON public.purchase_order_items;
CREATE POLICY "Platform admins manage all order items"
  ON public.purchase_order_items FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

-- clinic_sms_settings (platform_admin handles approvals)
DROP POLICY IF EXISTS "Platform admin updates sms settings" ON public.clinic_sms_settings;
DROP POLICY IF EXISTS "Clinic members view sms settings" ON public.clinic_sms_settings;
CREATE POLICY "Platform admin updates sms settings"
  ON public.clinic_sms_settings FOR UPDATE
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Clinic members view sms settings"
  ON public.clinic_sms_settings FOR SELECT
  USING (
    public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[])
    OR public.has_role(auth.uid(), 'platform_admin')
  );

-- 3) Lab tables: add platform_admin alongside existing clinic_admin/lab_technician
DROP POLICY IF EXISTS "Lab staff manage invoice items" ON public.invoice_items;
CREATE POLICY "Lab staff manage invoice items"
  ON public.invoice_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Lab staff manage invoices" ON public.invoices;
CREATE POLICY "Lab staff manage invoices"
  ON public.invoices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Lab staff manage samples" ON public.lab_samples;
CREATE POLICY "Lab staff manage samples"
  ON public.lab_samples FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Lab staff create patients" ON public.patients;
DROP POLICY IF EXISTS "Lab staff view patients" ON public.patients;
CREATE POLICY "Lab staff create patients"
  ON public.patients FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Lab staff view patients"
  ON public.patients FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Lab staff manage payments" ON public.payments;
CREATE POLICY "Lab staff manage payments"
  ON public.payments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));

-- 4) social_posts: include platform_admin
DROP POLICY IF EXISTS "Doctors can mark treated" ON public.social_posts;
DROP POLICY IF EXISTS "Read public posts" ON public.social_posts;
CREATE POLICY "Doctors can mark treated"
  ON public.social_posts FOR UPDATE
  USING (public.has_role(auth.uid(), 'doctor') OR public.has_role(auth.uid(), 'clinic_admin') OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Read public posts"
  ON public.social_posts FOR SELECT
  USING (
    audience = 'public'
    OR author_id = auth.uid()
    OR (audience = 'doctors_only' AND (
      public.has_role(auth.uid(), 'doctor')
      OR public.has_role(auth.uid(), 'clinic_admin')
      OR public.has_role(auth.uid(), 'platform_admin')
    ))
  );
