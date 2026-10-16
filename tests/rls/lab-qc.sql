-- Laboratory L8 (migration 20261016210000_lab_qc.sql): control materials and
-- results stay within their lab; no control result is written from a
-- browser (the Westgard verdict is computed by the server); a review needs a
-- corrective action. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('f1000000-0000-4000-8000-0000000000a1', 'qc-tech-a@lab.test'),
  ('f1000000-0000-4000-8000-0000000000b1', 'qc-tech-b@lab.test'),
  ('f1000000-0000-4000-8000-0000000000d1', 'qc-doc@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('f1000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('f1000000-0000-4000-8000-0000000000b1', 'lab_technician'),
  ('f1000000-0000-4000-8000-0000000000d1', 'doctor');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('f2000000-0000-4000-8000-00000000000a', 'qc-labo-a', 'f1000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('f2000000-0000-4000-8000-00000000000b', 'qc-labo-b', 'f1000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.lab_tests (id, clinic_id, code, name_fr) VALUES
  ('f4000000-0000-4000-8000-00000000000a', 'f2000000-0000-4000-8000-00000000000a', 'GLU', 'Glucose');
INSERT INTO public.lab_qc_materials (id, clinic_id, test_id, name, level, lot, target_mean, target_sd) VALUES
  ('f5000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-00000000000a', 'f4000000-0000-4000-8000-00000000000a',
   'Contrôle normal', 'N1', 'LOT-1', 1.0, 0.05);
INSERT INTO public.lab_qc_results (id, material_id, clinic_id, value, z, status, rules, source) VALUES
  ('f6000000-0000-4000-8000-000000000001', 'f5000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-00000000000a',
   1.2, 4, 'rejected', '{1-3s}', 'manual');

-- ---------- Lab B ----------
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_qc_materials) <> 0 OR (SELECT count(*) FROM public.lab_qc_results) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the controls of lab A';
  END IF;
  BEGIN
    INSERT INTO public.lab_qc_materials (clinic_id, test_id, name, level, lot, target_mean, target_sd)
    VALUES ('f2000000-0000-4000-8000-00000000000b', 'f4000000-0000-4000-8000-00000000000a', 'X', 'N1', 'L', 1, 0.1);
    RAISE EXCEPTION 'FAIL lab B: created a control on a test of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.review_qc_result('f6000000-0000-4000-8000-000000000001', 'Recalibration faite');
    RAISE EXCEPTION 'FAIL lab B: reviewed a control of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: no access to the controls of lab A';
END $$;

-- ---------- Doctor ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_qc_results) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: sees the control results of a lab';
  END IF;
  RAISE NOTICE 'PASS doctor: no access to quality control';
END $$;

-- ---------- Lab A ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_qc_results) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab A: does not see its control results';
  END IF;
  BEGIN
    INSERT INTO public.lab_qc_results (material_id, clinic_id, value, z, status, source)
    VALUES ('f5000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-00000000000a', 1.5, 0, 'accepted', 'manual');
    RAISE EXCEPTION 'FAIL lab A: wrote a control result (and its verdict) directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.lab_qc_results SET status = 'accepted' WHERE id = 'f6000000-0000-4000-8000-000000000001';
  IF (SELECT status FROM public.lab_qc_results WHERE id = 'f6000000-0000-4000-8000-000000000001') <> 'rejected' THEN
    RAISE EXCEPTION 'FAIL lab A: changed the verdict of a control';
  END IF;
  BEGIN
    PERFORM public.review_qc_result('f6000000-0000-4000-8000-000000000001', ' ');
    RAISE EXCEPTION 'FAIL lab A: review without corrective action';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.review_qc_result('f6000000-0000-4000-8000-000000000001', 'Nouveau flacon, recalibration');
  IF (SELECT reviewed_by FROM public.lab_qc_results WHERE id = 'f6000000-0000-4000-8000-000000000001') <> auth.uid() THEN
    RAISE EXCEPTION 'FAIL lab A: review not recorded with its author';
  END IF;
  RAISE NOTICE 'PASS lab A: reads its controls, verdict unforgeable, review with action';
END $$;

ROLLBACK;
