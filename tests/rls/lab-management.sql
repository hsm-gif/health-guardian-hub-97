-- Laboratory L10 (migration 20261016230000_lab_management.sql): reagent
-- stock stays within its lab and only changes through logged movements (no
-- negative stock, no edited or deleted movement); an invoice's payer and
-- patient shares follow its total and rate; a sample is billed once.
-- Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('a8000000-0000-4000-8000-0000000000a1', 'mgmt-tech-a@lab.test'),
  ('a8000000-0000-4000-8000-0000000000b1', 'mgmt-tech-b@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a8000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('a8000000-0000-4000-8000-0000000000b1', 'lab_technician');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('a8200000-0000-4000-8000-00000000000a', 'mgmt-labo-a', 'a8000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('a8200000-0000-4000-8000-00000000000b', 'mgmt-labo-b', 'a8000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.lab_samples (id, sample_code, patient_name, test_type, technician_id, clinic_id) VALUES
  ('a8500000-0000-4000-8000-000000000001', 'MGMT-SMP-1', 'Patient', 'Biochimie',
   'a8000000-0000-4000-8000-0000000000a1', 'a8200000-0000-4000-8000-00000000000a');

-- ---------- Lab A ----------
SELECT set_config('request.jwt.claims', '{"sub":"a8000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE _inv uuid;
BEGIN
  INSERT INTO public.lab_reagents (id, clinic_id, name, min_stock)
  VALUES ('a8600000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000a', 'Réactif glucose', 2);
  INSERT INTO public.lab_reagent_lots (id, reagent_id, clinic_id, lot, quantity)
  VALUES ('a8700000-0000-4000-8000-000000000001', 'a8600000-0000-4000-8000-000000000001',
          'a8200000-0000-4000-8000-00000000000b', 'L1', 500);
  IF (SELECT quantity FROM public.lab_reagent_lots WHERE id = 'a8700000-0000-4000-8000-000000000001') <> 0
     OR (SELECT clinic_id FROM public.lab_reagent_lots WHERE id = 'a8700000-0000-4000-8000-000000000001')
        <> 'a8200000-0000-4000-8000-00000000000a' THEN
    RAISE EXCEPTION 'FAIL lab A: a lot started with a stock or in another lab';
  END IF;
  INSERT INTO public.lab_reagent_movements (lot_id, clinic_id, kind, quantity)
  VALUES ('a8700000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000a', 'in', 10);
  INSERT INTO public.lab_reagent_movements (lot_id, clinic_id, kind, quantity)
  VALUES ('a8700000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000a', 'out', 3);
  IF (SELECT quantity FROM public.lab_reagent_lots WHERE id = 'a8700000-0000-4000-8000-000000000001') <> 7 THEN
    RAISE EXCEPTION 'FAIL lab A: movements not applied to the lot';
  END IF;
  BEGIN
    INSERT INTO public.lab_reagent_movements (lot_id, clinic_id, kind, quantity)
    VALUES ('a8700000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000a', 'out', 8);
    RAISE EXCEPTION 'FAIL lab A: stock went negative';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    UPDATE public.lab_reagent_lots SET quantity = 99 WHERE id = 'a8700000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'FAIL lab A: changed a stock without a movement';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_reagent_movements (lot_id, clinic_id, kind, quantity)
    VALUES ('a8700000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000a', 'discard', 1);
    RAISE EXCEPTION 'FAIL lab A: discarded without a reason';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  UPDATE public.lab_reagent_movements SET quantity = 1;
  DELETE FROM public.lab_reagent_movements;
  IF (SELECT count(*) FROM public.lab_reagent_movements) <> 2
     OR (SELECT sum(quantity) FROM public.lab_reagent_movements) <> 13 THEN
    RAISE EXCEPTION 'FAIL lab A: changed or deleted a stock movement';
  END IF;

  INSERT INTO public.invoices (invoice_number, patient_name, subtotal, tax, total, status, created_by, sample_id,
                               payer, coverage_percent, payer_amount, patient_amount)
  VALUES ('MGMT-INV-1', 'Patient', 1000, 0, 1000, 'pending', auth.uid(), 'a8500000-0000-4000-8000-000000000001',
          'cnas', 80, 1000, 0)
  RETURNING id INTO _inv;
  IF (SELECT payer_amount FROM public.invoices WHERE id = _inv) <> 800
     OR (SELECT patient_amount FROM public.invoices WHERE id = _inv) <> 200 THEN
    RAISE EXCEPTION 'FAIL lab A: payer and patient shares not recomputed';
  END IF;
  BEGIN
    INSERT INTO public.invoices (invoice_number, patient_name, subtotal, tax, total, status, created_by, sample_id)
    VALUES ('MGMT-INV-2', 'Patient', 1000, 0, 1000, 'pending', auth.uid(), 'a8500000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL lab A: billed the same sample twice';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  UPDATE public.invoices SET status = 'cancelled' WHERE id = _inv;
  INSERT INTO public.invoices (invoice_number, patient_name, subtotal, tax, total, status, created_by, sample_id)
  VALUES ('MGMT-INV-3', 'Patient', 1000, 0, 1000, 'pending', auth.uid(), 'a8500000-0000-4000-8000-000000000001');
  RAISE NOTICE 'PASS lab A: stock by logged movements only, shares recomputed, a sample billed once';
END $$;

-- ---------- Lab B ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a8000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_reagents) + (SELECT count(*) FROM public.lab_reagent_lots)
     + (SELECT count(*) FROM public.lab_reagent_movements) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the stock of lab A';
  END IF;
  BEGIN
    INSERT INTO public.lab_reagent_movements (lot_id, clinic_id, kind, quantity)
    VALUES ('a8700000-0000-4000-8000-000000000001', 'a8200000-0000-4000-8000-00000000000b', 'out', 1);
    RAISE EXCEPTION 'FAIL lab B: moved the stock of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: no access to the stock of lab A';
END $$;

ROLLBACK;
