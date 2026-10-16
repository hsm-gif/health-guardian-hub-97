-- Laboratory L11 (migration 20261016240000_lab_catalog_families.sql): new
-- families, qualitative parameters and panels. A panel only groups tests of
-- its own lab, is managed by that lab only, and a sample can only be ordered
-- with a panel of its own lab. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('a9000000-0000-4000-8000-0000000000a1', 'panel-tech-a@lab.test'),
  ('a9000000-0000-4000-8000-0000000000b1', 'panel-tech-b@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a9000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('a9000000-0000-4000-8000-0000000000b1', 'lab_technician');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('a9200000-0000-4000-8000-00000000000a', 'panel-labo-a', 'a9000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('a9200000-0000-4000-8000-00000000000b', 'panel-labo-b', 'a9000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.lab_samples (id, sample_code, patient_name, test_type, technician_id, clinic_id) VALUES
  ('a9500000-0000-4000-8000-00000000000b', 'PANEL-SMP-B', 'Patient', 'Biochimie',
   'a9000000-0000-4000-8000-0000000000b1', 'a9200000-0000-4000-8000-00000000000b');

-- ---------- Lab A ----------
SELECT set_config('request.jwt.claims', '{"sub":"a9000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.lab_tests (id, clinic_id, code, name_fr, section, tube_type, result_type, choices, normal_choices)
  VALUES ('a9400000-0000-4000-8000-000000000001', 'a9200000-0000-4000-8000-00000000000a', 'EPS_CONS', 'Selles — consistance',
          'parasitology', 'stool', 'choice', ARRAY['Moulée','Liquide'], ARRAY['Moulée']),
         ('a9400000-0000-4000-8000-000000000002', 'a9200000-0000-4000-8000-00000000000a', 'SP_VOL', 'Spermogramme — volume',
          'spermiology', 'other', 'numeric', '{}', '{}');
  BEGIN
    INSERT INTO public.lab_tests (clinic_id, code, name_fr, result_type, choices)
    VALUES ('a9200000-0000-4000-8000-00000000000a', 'BAD', 'Une seule réponse', 'choice', ARRAY['Positif']);
    RAISE EXCEPTION 'FAIL lab A: a list of answers with a single answer';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO public.lab_panels (id, clinic_id, code, name_fr, section, price)
  VALUES ('a9600000-0000-4000-8000-000000000001', 'a9200000-0000-4000-8000-00000000000a', 'EPS', 'Examen parasitologique des selles', 'parasitology', 800);
  INSERT INTO public.lab_panel_tests (panel_id, test_id, position)
  VALUES ('a9600000-0000-4000-8000-000000000001', 'a9400000-0000-4000-8000-000000000001', 10);
  RAISE NOTICE 'PASS lab A: new families, list of answers checked, panel of its own tests';
END $$;

-- ---------- Lab B ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a9000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_panels) + (SELECT count(*) FROM public.lab_panel_tests) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the panels of lab A';
  END IF;
  INSERT INTO public.lab_panels (id, clinic_id, code, name_fr)
  VALUES ('a9600000-0000-4000-8000-00000000000b', 'a9200000-0000-4000-8000-00000000000b', 'MIX', 'Bilan mélangé');
  BEGIN
    INSERT INTO public.lab_panel_tests (panel_id, test_id)
    VALUES ('a9600000-0000-4000-8000-00000000000b', 'a9400000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'FAIL lab B: put a test of lab A in its panel';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_panel_tests (panel_id, test_id)
    VALUES ('a9600000-0000-4000-8000-000000000001', 'a9400000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'FAIL lab B: changed a panel of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_tests (id, clinic_id, code, name_fr)
    VALUES ('a9400000-0000-4000-8000-00000000000b', 'a9200000-0000-4000-8000-00000000000b', 'GLU', 'Glycémie');
    INSERT INTO public.lab_sample_tests (sample_id, test_id, panel_id)
    VALUES ('a9500000-0000-4000-8000-00000000000b', 'a9400000-0000-4000-8000-00000000000b', 'a9600000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL lab B: ordered a sample with a panel of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: no access to the panels of lab A, none mixed into its own';
END $$;

ROLLBACK;
