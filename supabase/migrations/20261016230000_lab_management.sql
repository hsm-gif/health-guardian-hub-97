-- Laboratory, step L10 (docs/LABORATOIRE-PLAN.md): management.
-- 1. Reagent stock by lot, with expiry; every quantity change is a movement
--    (reception, use, adjustment, discard) with its author, so the stock can
--    be audited. The quantity of a lot is never written directly.
-- 2. Invoice of a sample from its requested tests, with the payer (CNAS,
--    CASNOS, mutual insurance) and the coverage rate of the agreement; a
--    sample is billed once (until its invoice is cancelled).
-- Turnaround indicators need no table: they are computed from the samples,
-- results, alerts and controls (src/lib/lab/indicators.ts).

-- ============ REAGENTS ============
CREATE TABLE IF NOT EXISTS public.lab_reagents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  reference text CHECK (reference IS NULL OR length(reference) <= 80),
  supplier text CHECK (supplier IS NULL OR length(supplier) <= 160),
  unit text NOT NULL DEFAULT 'unit' CHECK (length(unit) BETWEEN 1 AND 20),
  -- Alert when the stock of usable lots falls to this quantity.
  min_stock numeric NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  storage text CHECK (storage IS NULL OR length(storage) <= 80),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_reagents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage their reagents" ON public.lab_reagents FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.lab_reagent_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reagent_id uuid NOT NULL REFERENCES public.lab_reagents(id) ON DELETE CASCADE,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  lot text NOT NULL CHECK (length(lot) BETWEEN 1 AND 60),
  expires_on date,
  quantity numeric NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  opened_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reagent_id, lot)
);
ALTER TABLE public.lab_reagent_lots ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_reagent_lots_clinic ON public.lab_reagent_lots(clinic_id, expires_on);

-- The lot belongs to the lab of its reagent and starts empty: stock comes in
-- through a movement.
CREATE OR REPLACE FUNCTION public.guard_lab_reagent_lot()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT r.clinic_id INTO NEW.clinic_id FROM public.lab_reagents r WHERE r.id = NEW.reagent_id;
  IF TG_OP = 'INSERT' THEN
    NEW.quantity := 0;
  ELSIF NEW.quantity IS DISTINCT FROM OLD.quantity AND current_setting('medilink.reagent_movement', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'lab_err_stock_movement_only' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lab_reagent_lots_guard BEFORE INSERT OR UPDATE ON public.lab_reagent_lots
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_reagent_lot();

CREATE POLICY "Lab staff manage their reagent lots" ON public.lab_reagent_lots FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.lab_reagent_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.lab_reagent_lots(id) ON DELETE CASCADE,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('in', 'out', 'adjust', 'discard')),
  -- Positive for 'in' and 'out' and 'discard' (the sign follows the kind);
  -- signed for 'adjust' (inventory difference).
  quantity numeric NOT NULL CHECK (quantity <> 0),
  reason text CHECK (reason IS NULL OR length(reason) <= 300),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'adjust' OR quantity > 0),
  CHECK (kind NOT IN ('adjust', 'discard') OR length(btrim(coalesce(reason, ''))) >= 3)
);
ALTER TABLE public.lab_reagent_movements ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_reagent_movements_lot ON public.lab_reagent_movements(lot_id, created_at DESC);

-- Applies the movement to its lot (no negative stock); the movement takes
-- the lab of its lot and its author.
CREATE OR REPLACE FUNCTION public.apply_lab_reagent_movement()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _delta numeric := CASE NEW.kind WHEN 'in' THEN NEW.quantity WHEN 'adjust' THEN NEW.quantity ELSE -NEW.quantity END;
  _left numeric;
BEGIN
  SELECT l.clinic_id INTO NEW.clinic_id FROM public.lab_reagent_lots l WHERE l.id = NEW.lot_id;
  NEW.created_by := auth.uid();
  NEW.created_at := now();
  PERFORM set_config('medilink.reagent_movement', 'on', true);
  UPDATE public.lab_reagent_lots SET quantity = quantity + _delta WHERE id = NEW.lot_id
    RETURNING quantity INTO _left;
  PERFORM set_config('medilink.reagent_movement', 'off', true);
  IF _left IS NULL THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'lab_err_stock_negative' USING ERRCODE = '22023';
END;
$$;
CREATE TRIGGER trg_lab_reagent_movements_apply BEFORE INSERT ON public.lab_reagent_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_lab_reagent_movement();

-- Movements are a log: read and added by the lab, never changed or deleted.
CREATE POLICY "Lab staff read their reagent movements" ON public.lab_reagent_movements FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
CREATE POLICY "Lab staff add reagent movements" ON public.lab_reagent_movements FOR INSERT TO authenticated
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

-- ============ INVOICES: payer and coverage ============
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS payer text NOT NULL DEFAULT 'self'
    CHECK (payer IN ('self', 'cnas', 'casnos', 'mutual', 'other')),
  ADD COLUMN IF NOT EXISTS payer_name text CHECK (payer_name IS NULL OR length(payer_name) <= 160),
  ADD COLUMN IF NOT EXISTS insured_number text CHECK (insured_number IS NULL OR length(insured_number) <= 40),
  ADD COLUMN IF NOT EXISTS coverage_percent numeric NOT NULL DEFAULT 0
    CHECK (coverage_percent >= 0 AND coverage_percent <= 100),
  ADD COLUMN IF NOT EXISTS payer_amount numeric NOT NULL DEFAULT 0 CHECK (payer_amount >= 0),
  ADD COLUMN IF NOT EXISTS patient_amount numeric;

UPDATE public.invoices SET patient_amount = total WHERE patient_amount IS NULL;

-- The shares follow the total and the rate, whatever the browser sends;
-- a sample is billed once while its invoice is not cancelled.
CREATE OR REPLACE FUNCTION public.guard_invoice_coverage()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.payer = 'self' THEN
    NEW.coverage_percent := 0;
  END IF;
  NEW.payer_amount := round(coalesce(NEW.total, 0) * NEW.coverage_percent / 100, 2);
  NEW.patient_amount := coalesce(NEW.total, 0) - NEW.payer_amount;
  IF NEW.sample_id IS NOT NULL AND NEW.status <> 'cancelled'
     AND (TG_OP = 'INSERT' OR NEW.sample_id IS DISTINCT FROM OLD.sample_id OR OLD.status = 'cancelled')
     AND EXISTS (
       SELECT 1 FROM public.invoices i
       WHERE i.sample_id = NEW.sample_id AND i.id <> NEW.id AND i.status <> 'cancelled') THEN
    RAISE EXCEPTION 'lab_err_already_billed' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_invoices_coverage BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_coverage();
