-- Laboratory L2 (migration 20261016170000_lab_catalog.sql): catalogue,
-- requested tests and analyzer codes stay within their lab; the treating
-- doctor reads what was requested for their patient. Self-contained, rolled
-- back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('b0000000-0000-4000-8000-0000000000a1', 'cat-tech-a@lab.test'),
  ('b0000000-0000-4000-8000-0000000000b1', 'cat-tech-b@lab.test'),
  ('b0000000-0000-4000-8000-0000000000d1', 'cat-doc@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('b0000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('b0000000-0000-4000-8000-0000000000b1', 'lab_technician'),
  ('b0000000-0000-4000-8000-0000000000d1', 'doctor');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('d0000000-0000-4000-8000-00000000000a', 'cat-labo-a', 'b0000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('d0000000-0000-4000-8000-00000000000b', 'cat-labo-b', 'b0000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.patients (id, doctor_id, full_name) VALUES
  ('e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-0000000000d1', 'Patient du docteur');
INSERT INTO public.lab_tests (id, clinic_id, code, name_fr) VALUES
  ('f0000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000a', 'GLU', 'Glycémie A'),
  ('f0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-00000000000b', 'GLU', 'Glycémie B');
INSERT INTO public.lab_analyzers (id, clinic_id, name, protocol, api_key_hash, created_by) VALUES
  ('aa000000-0000-4000-8000-00000000000a', 'd0000000-0000-4000-8000-00000000000a', 'Automate A', 'astm', 'cat-hash-a', 'b0000000-0000-4000-8000-0000000000a1');
INSERT INTO public.lab_samples (id, sample_code, patient_id, patient_name, test_type, technician_id, clinic_id) VALUES
  ('cc000000-0000-4000-8000-00000000000a', 'CAT-SMP-A', 'e0000000-0000-4000-8000-000000000001', 'Patient du docteur', 'Biochimie',
   'b0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-00000000000a');

-- ---------- Technician of lab A ----------
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_tests) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab A: sees % catalogue rows (only its own expected)', (SELECT count(*) FROM public.lab_tests);
  END IF;
  BEGIN
    INSERT INTO public.lab_tests (clinic_id, code, name_fr) VALUES ('d0000000-0000-4000-8000-00000000000b', 'X', 'Intrus');
    RAISE EXCEPTION 'FAIL lab A: wrote into the catalogue of lab B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS catalogue: each lab sees and writes only its own';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_sample_tests (sample_id, test_id)
    VALUES ('cc000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL requested test: a test of another lab was attached';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.lab_sample_tests (sample_id, test_id)
  VALUES ('cc000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000a');
  RAISE NOTICE 'PASS requested tests: only from the sample''s own catalogue';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_analyzer_tests (analyzer_id, test_id, analyzer_code)
    VALUES ('aa000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000b', 'GLU');
    RAISE EXCEPTION 'FAIL analyzer code: mapped to another lab''s test';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.lab_analyzer_tests (analyzer_id, test_id, analyzer_code, factor)
  VALUES ('aa000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000a', 'GLU', 0.18);
  RAISE NOTICE 'PASS analyzer codes: only between an analyzer and a test of the same lab';
END $$;

-- ---------- Technician of lab B ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_sample_tests) <> 0 OR (SELECT count(*) FROM public.lab_analyzer_tests) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees requested tests or analyzer codes of lab A';
  END IF;
  RAISE NOTICE 'PASS lab B: sees nothing of lab A''s requests and codes';
END $$;

-- ---------- Treating doctor ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_sample_tests) <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: cannot see the tests requested for their patient';
  END IF;
  IF (SELECT count(*) FROM public.lab_analyzer_tests) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: sees the lab''s analyzer codes';
  END IF;
  BEGIN
    INSERT INTO public.lab_sample_tests (sample_id, test_id)
    VALUES ('cc000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000a');
    RAISE EXCEPTION 'FAIL doctor: wrote a requested test';
  EXCEPTION WHEN insufficient_privilege OR unique_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor: reads the tests requested for their patient, nothing else';
END $$;

ROLLBACK;
