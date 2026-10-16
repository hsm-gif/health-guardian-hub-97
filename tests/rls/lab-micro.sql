-- Laboratory L9 (migration 20261016220000_lab_micro.sql): microbiology
-- reports, isolates and antibiograms stay within the sample's lab, are read
-- by the treating doctor only (not by another doctor), and are locked once
-- the sample is signed; referrals stay within their lab and only carry the
-- lab's own tests. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('a7000000-0000-4000-8000-0000000000a1', 'micro-tech-a@lab.test'),
  ('a7000000-0000-4000-8000-0000000000b1', 'micro-tech-b@lab.test'),
  ('a7000000-0000-4000-8000-0000000000d1', 'micro-doc@lab.test'),
  ('a7000000-0000-4000-8000-0000000000d2', 'micro-other-doc@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('a7000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('a7000000-0000-4000-8000-0000000000b1', 'lab_technician'),
  ('a7000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('a7000000-0000-4000-8000-0000000000d2', 'doctor');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('a7200000-0000-4000-8000-00000000000a', 'micro-labo-a', 'a7000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('a7200000-0000-4000-8000-00000000000b', 'micro-labo-b', 'a7000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.patients (id, doctor_id, full_name) VALUES
  ('a7300000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-0000000000d1', 'Patient');
INSERT INTO public.lab_tests (id, clinic_id, code, name_fr, section) VALUES
  ('a7400000-0000-4000-8000-00000000000a', 'a7200000-0000-4000-8000-00000000000a', 'ECBU', 'ECBU', 'microbiology'),
  ('a7400000-0000-4000-8000-00000000000b', 'a7200000-0000-4000-8000-00000000000b', 'VITD', 'Vitamine D', 'biochemistry');
INSERT INTO public.lab_samples (id, sample_code, patient_id, patient_name, test_type, technician_id, clinic_id) VALUES
  ('a7500000-0000-4000-8000-000000000001', 'MIC-SMP-1', 'a7300000-0000-4000-8000-000000000001', 'Patient', 'Microbiologie',
   'a7000000-0000-4000-8000-0000000000a1', 'a7200000-0000-4000-8000-00000000000a'),
  ('a7500000-0000-4000-8000-000000000002', 'MIC-SMP-2', 'a7300000-0000-4000-8000-000000000001', 'Patient', 'Microbiologie',
   'a7000000-0000-4000-8000-0000000000a1', 'a7200000-0000-4000-8000-00000000000a');

-- ---------- Lab A ----------
SELECT set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE _iso uuid;
BEGIN
  INSERT INTO public.lab_micro_reports (id, sample_id, specimen, culture_status)
  VALUES ('a7600000-0000-4000-8000-000000000001', 'a7500000-0000-4000-8000-000000000001', 'Urine', 'positive');
  -- The isolate takes the sample of its report, whatever the browser sends.
  INSERT INTO public.lab_micro_isolates (report_id, sample_id, organism)
  VALUES ('a7600000-0000-4000-8000-000000000001', 'a7500000-0000-4000-8000-000000000002', 'Escherichia coli')
  RETURNING id INTO _iso;
  IF (SELECT sample_id FROM public.lab_micro_isolates WHERE id = _iso) <> 'a7500000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'FAIL lab A: isolate kept a forged sample';
  END IF;
  INSERT INTO public.lab_micro_susceptibilities (isolate_id, sample_id, antibiotic, method, measure, interpretation)
  VALUES (_iso, 'a7500000-0000-4000-8000-000000000002', 'Amoxicilline', 'disk', 6, 'R');
  BEGIN
    INSERT INTO public.lab_referrals (clinic_id, sample_id, partner_name, test_ids)
    VALUES ('a7200000-0000-4000-8000-00000000000a', 'a7500000-0000-4000-8000-000000000001', 'Partenaire',
            ARRAY['a7400000-0000-4000-8000-00000000000b']::uuid[]);
    RAISE EXCEPTION 'FAIL lab A: referred a test of another lab';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.lab_referrals (id, clinic_id, sample_id, partner_name, test_ids, status)
  VALUES ('a7700000-0000-4000-8000-000000000001', 'a7200000-0000-4000-8000-00000000000a',
          'a7500000-0000-4000-8000-000000000001', 'Partenaire', ARRAY['a7400000-0000-4000-8000-00000000000a']::uuid[], 'sent');
  IF (SELECT sent_at FROM public.lab_referrals WHERE id = 'a7700000-0000-4000-8000-000000000001') IS NULL THEN
    RAISE EXCEPTION 'FAIL lab A: sending did not date the referral';
  END IF;
  RAISE NOTICE 'PASS lab A: report, isolate, antibiogram and referral in its own lab';
END $$;

-- ---------- Lab B ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_micro_reports) + (SELECT count(*) FROM public.lab_micro_isolates)
     + (SELECT count(*) FROM public.lab_micro_susceptibilities) + (SELECT count(*) FROM public.lab_referrals) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the microbiology or referrals of lab A';
  END IF;
  BEGIN
    INSERT INTO public.lab_micro_reports (sample_id) VALUES ('a7500000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'FAIL lab B: wrote a report on a sample of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_referrals (clinic_id, sample_id, partner_name, test_ids)
    VALUES ('a7200000-0000-4000-8000-00000000000b', 'a7500000-0000-4000-8000-000000000002', 'X',
            ARRAY['a7400000-0000-4000-8000-00000000000b']::uuid[]);
    RAISE EXCEPTION 'FAIL lab B: referred a sample of lab A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: no access to the microbiology or referrals of lab A';
END $$;

-- ---------- Doctors ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_micro_reports) <> 1 OR (SELECT count(*) FROM public.lab_micro_susceptibilities) <> 1 THEN
    RAISE EXCEPTION 'FAIL treating doctor: does not read the microbiology of the patient';
  END IF;
  IF (SELECT count(*) FROM public.lab_referrals) <> 0 THEN
    RAISE EXCEPTION 'FAIL treating doctor: sees the referrals of the lab';
  END IF;
  UPDATE public.lab_micro_reports SET conclusion = 'x';
  IF (SELECT conclusion FROM public.lab_micro_reports) IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL treating doctor: changed a microbiology report';
  END IF;
  RAISE NOTICE 'PASS treating doctor: reads the microbiology, writes nothing';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_micro_reports) + (SELECT count(*) FROM public.lab_micro_isolates) <> 0 THEN
    RAISE EXCEPTION 'FAIL other doctor: reads the microbiology of a patient not theirs';
  END IF;
  RAISE NOTICE 'PASS other doctor: no access';
END $$;

-- ---------- Signature locks the microbiology ----------
RESET ROLE;
INSERT INTO public.lab_signatures (sample_id, biologist_id, signature_hash)
VALUES ('a7500000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-0000000000a1', 'hash');
SELECT set_config('request.jwt.claims', '{"sub":"a7000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    UPDATE public.lab_micro_reports SET conclusion = 'Changée' WHERE id = 'a7600000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'FAIL lab A: changed a signed microbiology report';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.lab_micro_isolates WHERE report_id = 'a7600000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'FAIL lab A: deleted an isolate of a signed sample';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.lab_micro_susceptibilities SET interpretation = 'S';
    RAISE EXCEPTION 'FAIL lab A: changed a signed antibiogram';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab A: signed microbiology locked';
END $$;

ROLLBACK;
