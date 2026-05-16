
-- Inventory table
CREATE TABLE public.clinic_inventory (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT,
  category TEXT,
  unit TEXT NOT NULL DEFAULT 'unit',
  quantity NUMERIC NOT NULL DEFAULT 0,
  min_quantity NUMERIC NOT NULL DEFAULT 0,
  purchase_price NUMERIC NOT NULL DEFAULT 0,
  sale_price NUMERIC NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'DZD',
  expiry_date DATE,
  batch_number TEXT,
  supplier_name TEXT,
  notes TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_clinic_inventory_clinic ON public.clinic_inventory(clinic_id);
CREATE INDEX idx_clinic_inventory_expiry ON public.clinic_inventory(expiry_date) WHERE active = true;

ALTER TABLE public.clinic_inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic staff manage inventory"
  ON public.clinic_inventory FOR ALL TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));

CREATE TRIGGER trg_clinic_inventory_updated
  BEFORE UPDATE ON public.clinic_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Alerts table
CREATE TABLE public.inventory_alerts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.clinic_inventory(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('low_stock','expiring_soon','expired')),
  severity TEXT NOT NULL DEFAULT 'warning' CHECK (severity IN ('info','warning','critical')),
  message TEXT NOT NULL,
  acknowledged BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_inventory_alert_open
  ON public.inventory_alerts(inventory_id, alert_type)
  WHERE acknowledged = false;

CREATE INDEX idx_inventory_alerts_clinic ON public.inventory_alerts(clinic_id, acknowledged);

ALTER TABLE public.inventory_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic staff view alerts"
  ON public.inventory_alerts FOR SELECT TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));

CREATE POLICY "Clinic staff update alerts"
  ON public.inventory_alerts FOR UPDATE TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));

CREATE POLICY "Clinic staff delete alerts"
  ON public.inventory_alerts FOR DELETE TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));

-- Generator function
CREATE OR REPLACE FUNCTION public.generate_inventory_alerts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  created_count integer := 0;
BEGIN
  -- Expired
  INSERT INTO public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
  SELECT i.clinic_id, i.id, 'expired', 'critical',
         'الدواء "' || i.name || '" منتهي الصلاحية بتاريخ ' || i.expiry_date::text
  FROM public.clinic_inventory i
  WHERE i.active = true
    AND i.expiry_date IS NOT NULL
    AND i.expiry_date < CURRENT_DATE
    AND NOT EXISTS (
      SELECT 1 FROM public.inventory_alerts a
      WHERE a.inventory_id = i.id AND a.alert_type = 'expired' AND a.acknowledged = false
    );
  GET DIAGNOSTICS created_count = ROW_COUNT;

  -- Expiring soon (within 30 days, not yet expired)
  INSERT INTO public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
  SELECT i.clinic_id, i.id, 'expiring_soon', 'warning',
         'صلاحية الدواء "' || i.name || '" تنتهي بتاريخ ' || i.expiry_date::text
  FROM public.clinic_inventory i
  WHERE i.active = true
    AND i.expiry_date IS NOT NULL
    AND i.expiry_date >= CURRENT_DATE
    AND i.expiry_date <= CURRENT_DATE + INTERVAL '30 days'
    AND NOT EXISTS (
      SELECT 1 FROM public.inventory_alerts a
      WHERE a.inventory_id = i.id AND a.alert_type = 'expiring_soon' AND a.acknowledged = false
    );

  -- Low stock
  INSERT INTO public.inventory_alerts (clinic_id, inventory_id, alert_type, severity, message)
  SELECT i.clinic_id, i.id, 'low_stock', 'warning',
         'مخزون "' || i.name || '" منخفض (' || i.quantity || ' ' || i.unit || ')'
  FROM public.clinic_inventory i
  WHERE i.active = true
    AND i.min_quantity > 0
    AND i.quantity <= i.min_quantity
    AND NOT EXISTS (
      SELECT 1 FROM public.inventory_alerts a
      WHERE a.inventory_id = i.id AND a.alert_type = 'low_stock' AND a.acknowledged = false
    );

  RETURN created_count;
END;
$$;

-- Schedule daily run via pg_cron
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'generate-inventory-alerts-daily',
  '0 6 * * *',
  $$SELECT public.generate_inventory_alerts();$$
);
