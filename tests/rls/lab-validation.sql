-- Laboratory L7 (migration 20261016200000_lab_validation.sql): intervals by
-- sex and age stay within their lab; technical validation by the lab's staff
-- only, reset by a correction; critical alerts read by the lab and the
-- treating doctor, the call recorded by the lab. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('e1000000-0000-4000-8000-0000000000a1', 'val-tech-a@lab.test'),
  ('e1000000-0000-4000-8000-0000000000b1', 'val-tech-b@lab.test'),
  ('e1000000-0000-4000-8000-0000000000d1', 'val-doc@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('e1000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('e1000000-0000-4000-8000-0000000000b1', 'lab_technician'),
  ('e1000000-0000-4000-8000-0000000000d1', 'doctor');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('e2000000-0000-4000-8000-00000000000a', 'val-labo-a', 'e1000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('e2000000-0000-4000-8000-00000000000b', 'val-labo-b', 'e1000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.patients (id, doctor_id, full_name) VALUES
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-0000000000d1', 'Patient');
INSERT INTO public.lab_tests (id, clinic_id, code, name_fr) VALUES
  ('e4000000-0000-4000-8000-00000000000a', 'e2000000-0000-4000-8000-00000000000a', 'K', 'Potassium');
INSERT INTO public.lab_samples (id, sample_code, patient_id, patient_name, test_type, technician_id, clinic_id) VALUES
  ('e5000000-0000-4000-8000-000000000001', 'VAL-SMP-1', 'e3000000-0000-4000-8000-000000000001', 'Patient', 'Biochimie',
   'e1000000-0000-4000-8000-0000000000a1', 'e2000000-0000-4000-8000-00000000000a');
INSERT INTO public.lab_results (id, sample_id, test_id, analyte, value, flag, critical) VALUES
  ('e6000000-0000-4000-8000-000000000001', 'e5000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-00000000000a',
   'Potassium', '6.9', 'HH', true);
INSERT INTO public.lab_critical_alerts (id, clinic_id, sample_id, result_id, patient_id, analyte, value, flag, doctor_id) VALUES
  ('e7000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-00000000000a', 'e5000000-0000-4000-8000-000000000001',
   'e6000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'Potassium', '6.9', 'HH',
   'e1000000-0000-4000-8000-0000000000d1');

-- ---------- Lab B ----------
SELECT set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_test_ranges (test_id, sex, ref_low, ref_high) VALUES ('e4000000-0000-4000-8000-00000000000a', 'F', 3.5, 5);
    RAISE EXCEPTION 'FAIL lab B: wrote an interval for a test of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.technical_validate_results('e5000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL lab B: validated a sample of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT count(*) FROM public.lab_critical_alerts) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the critical alerts of lab A';
  END IF;
  BEGIN
    PERFORM public.record_critical_call('e7000000-0000-4000-8000-000000000001', 'Dr X');
    RAISE EXCEPTION 'FAIL lab B: recorded a call for lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: no interval, validation, alert or call on lab A';
END $$;

-- ---------- Lab A ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.lab_test_ranges (test_id, sex, ref_low, ref_high) VALUES ('e4000000-0000-4000-8000-00000000000a', 'F', 3.5, 5);
  IF public.technical_validate_results('e5000000-0000-4000-8000-000000000001') <> 1
     OR (SELECT technical_validated_by FROM public.lab_results WHERE id = 'e6000000-0000-4000-8000-000000000001') <> auth.uid() THEN
    RAISE EXCEPTION 'FAIL lab A: technical validation not recorded with its author';
  END IF;
  UPDATE public.lab_results SET value = '5.9', correction_reason = 'Hémolyse, prélèvement refait'
  WHERE id = 'e6000000-0000-4000-8000-000000000001';
  IF (SELECT technical_validated_at FROM public.lab_results WHERE id = 'e6000000-0000-4000-8000-000000000001') IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL lab A: a correction kept the technical validation';
  END IF;
  BEGIN
    PERFORM public.record_critical_call('e7000000-0000-4000-8000-000000000001', ' ');
    RAISE EXCEPTION 'FAIL lab A: call recorded without the person reached';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.record_critical_call('e7000000-0000-4000-8000-000000000001', 'Dr Haddad, médecin traitant');
  IF (SELECT called_by FROM public.lab_critical_alerts WHERE id = 'e7000000-0000-4000-8000-000000000001') <> auth.uid() THEN
    RAISE EXCEPTION 'FAIL lab A: call not recorded with its author';
  END IF;
  BEGIN
    INSERT INTO public.lab_critical_alerts (clinic_id, sample_id, analyte, value, flag)
    VALUES ('e2000000-0000-4000-8000-00000000000a', 'e5000000-0000-4000-8000-000000000001', 'X', '1', 'HH');
    RAISE EXCEPTION 'FAIL lab A: wrote an alert directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab A: intervals, validation reset by a correction, call recorded with its author';
END $$;

-- ---------- Treating doctor ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_critical_alerts) <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: cannot read the critical alert of their patient';
  END IF;
  IF (SELECT count(*) FROM public.lab_test_ranges) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: reads the lab''s settings';
  END IF;
  RAISE NOTICE 'PASS treating doctor: reads the critical alert of their patient';
END $$;

ROLLBACK;
