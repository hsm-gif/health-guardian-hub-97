-- Laboratory L1 (migration 20261016160000_lab_security.sql): analyzers and
-- samples stay within their lab, signed results are locked, corrections are
-- kept with their reason. Self-contained: creates its own accounts and labs
-- inside a transaction that is rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('a0000000-0000-4000-8000-0000000000a1', 'tech-a@lab.test'),
  ('a0000000-0000-4000-8000-0000000000a2', 'bio-a@lab.test'),
  ('a0000000-0000-4000-8000-0000000000b1', 'tech-b@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a0000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('a0000000-0000-4000-8000-0000000000a2', 'lab_biologist'),
  ('a0000000-0000-4000-8000-0000000000b1', 'lab_technician');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('c0000000-0000-4000-8000-00000000000a', 'labo-a-rls', 'a0000000-0000-4000-8000-0000000000a2', 'Labo A'),
  ('c0000000-0000-4000-8000-00000000000b', 'labo-b-rls', 'a0000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.clinic_members (clinic_id, user_id, role) VALUES
  ('c0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-0000000000a1', 'staff');

-- ---------- Technician of lab B ----------
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_analyzers (clinic_id, name, protocol, api_key_hash, created_by)
    VALUES ('c0000000-0000-4000-8000-00000000000a', 'Intrus', 'astm', 'x-hash-intrus', auth.uid());
    RAISE EXCEPTION 'FAIL lab B: declared an analyzer in lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: cannot declare an analyzer in another lab';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_samples (sample_code, patient_name, test_type, technician_id, clinic_id)
    VALUES ('SMP-RLS-B-INTO-A', 'X', 'Biochimie', auth.uid(), 'c0000000-0000-4000-8000-00000000000a');
    RAISE EXCEPTION 'FAIL lab B: attached a sample to lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: cannot attach a sample to another lab';
END $$;

-- ---------- Technician of lab A ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

INSERT INTO public.lab_analyzers (clinic_id, name, protocol, api_key_hash, created_by)
VALUES ('c0000000-0000-4000-8000-00000000000a', 'Automate A', 'astm', 'x-hash-a', auth.uid());

DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_analyzers WHERE name = 'Automate A') <> 1 THEN
    RAISE EXCEPTION 'FAIL lab A: cannot see its own analyzer';
  END IF;
  BEGIN
    PERFORM api_key_hash FROM public.lab_analyzers;
    RAISE EXCEPTION 'FAIL lab A: reads the analyzer key hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab A: manages its analyzer without reading the key hash';
END $$;

INSERT INTO public.lab_samples (sample_code, patient_name, test_type, technician_id, clinic_id)
VALUES ('SMP-RLS-A', 'Patient A', 'Biochimie', auth.uid(), 'c0000000-0000-4000-8000-00000000000a');
INSERT INTO public.lab_results (sample_id, analyte, value, unit)
SELECT id, 'Glucose', '0.95', 'g/L' FROM public.lab_samples WHERE sample_code = 'SMP-RLS-A';

DO $$ BEGIN
  BEGIN
    UPDATE public.lab_samples SET status = 'final' WHERE sample_code = 'SMP-RLS-A';
    RAISE EXCEPTION 'FAIL status: an unknown status was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS status: only the harmonised statuses are accepted';
END $$;

DO $$ BEGIN
  BEGIN
    UPDATE public.lab_results SET value = '1.20' WHERE analyte = 'Glucose';
    RAISE EXCEPTION 'FAIL correction: accepted without a reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  UPDATE public.lab_results SET value = '1.20', correction_reason = 'Erreur de saisie', status = 'corrected'
  WHERE analyte = 'Glucose';
  IF (SELECT count(*) FROM public.lab_result_history WHERE old_value = '0.95' AND new_value = '1.20'
        AND reason = 'Erreur de saisie' AND changed_by = auth.uid()) <> 1 THEN
    RAISE EXCEPTION 'FAIL correction: previous value not kept in the history';
  END IF;
  RAISE NOTICE 'PASS correction: requires a reason and keeps the previous value';
END $$;

-- ---------- Lab B sees nothing of lab A ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_analyzers) <> 0
     OR (SELECT count(*) FROM public.lab_result_history) <> 0
     OR (SELECT count(*) FROM public.lab_results) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees analyzers, results or history of lab A';
  END IF;
  RAISE NOTICE 'PASS lab B: sees no analyzer, result or history of lab A';
END $$;

-- ---------- Biologist of lab A signs ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
INSERT INTO public.lab_signatures (sample_id, biologist_id, signature_hash)
SELECT id, auth.uid(), 'hash' FROM public.lab_samples WHERE sample_code = 'SMP-RLS-A';
UPDATE public.lab_samples SET status = 'validated' WHERE sample_code = 'SMP-RLS-A';

DO $$ BEGIN
  BEGIN
    UPDATE public.lab_results SET value = '2.00', correction_reason = 'Après signature' WHERE analyte = 'Glucose';
    RAISE EXCEPTION 'FAIL lock: a signed result was changed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.lab_results WHERE analyte = 'Glucose';
    RAISE EXCEPTION 'FAIL lock: a signed result was deleted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_results (sample_id, analyte, value)
    SELECT id, 'Urée', '0.30' FROM public.lab_samples WHERE sample_code = 'SMP-RLS-A';
    RAISE EXCEPTION 'FAIL lock: a result was added to a signed sample';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lock: a signed sample can neither change, lose nor gain a result';
END $$;

ROLLBACK;
