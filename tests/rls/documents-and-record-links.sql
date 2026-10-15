-- Row-level security of the letterheads of printed documents and of the links
-- a patient creates to share their record (migrations
-- 20261016120000_document_letterheads.sql, 20261016130000_patient_record_links.sql).
-- Runs on the LOCAL database with the seeded accounts (npm run db:seed),
-- inside a transaction that is rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.pharma', (SELECT id::text FROM auth.users WHERE email = 'pharmacien@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.admin', (SELECT id::text FROM auth.users WHERE email = 'admin@medilink.test'), true),
  set_config('t.clinic', (SELECT c.id::text FROM public.clinics c JOIN auth.users u ON u.id = c.owner_id
                          WHERE u.email = 'docteur@medilink.test' LIMIT 1), true);

-- ---------- Clinic owner: designs the clinic's prescription ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO public.document_letterheads (clinic_id, kind, org_name, footer_text)
VALUES (current_setting('t.clinic')::uuid, 'prescription', 'Cabinet Benali', 'RLS-TEST');
DO $$ BEGIN
  IF (SELECT count(*) FROM public.doctor_letterhead(current_setting('t.doc')::uuid) WHERE footer_text = 'RLS-TEST') <> 1 THEN
    RAISE EXCEPTION 'FAIL owner: the doctor''s prescriptions do not get the clinic letterhead';
  END IF;
  RAISE NOTICE 'PASS owner: designs the clinic letterhead, used for the doctor''s prescriptions';
END $$;
RESET ROLE;

-- ---------- Staff (receptionist) and another doctor: read only ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF (SELECT count(*) FROM public.document_letterheads WHERE footer_text = 'RLS-TEST') <> 1 THEN
    RAISE EXCEPTION 'FAIL staff: cannot read the letterhead to print a prescription';
  END IF;
  UPDATE public.document_letterheads SET org_name = 'Piraté' WHERE footer_text = 'RLS-TEST';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL staff: modified the clinic letterhead'; END IF;
  BEGIN
    INSERT INTO public.document_letterheads (clinic_id, kind, org_name)
    VALUES (current_setting('t.clinic')::uuid, 'lab', 'Intrus');
    RAISE EXCEPTION 'FAIL staff: created a letterhead for the clinic';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS staff: reads the letterhead, cannot write it';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  DELETE FROM public.document_letterheads WHERE footer_text = 'RLS-TEST';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL doctor2: deleted the letterhead of another clinic'; END IF;
  RAISE NOTICE 'PASS doctor2: cannot touch the letterhead of another clinic';
END $$;
RESET ROLE;

-- ---------- Pharmacist: own pharmacy only ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pharma'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO public.document_letterheads (user_id, kind, org_name)
VALUES (current_setting('t.pharma')::uuid, 'pharmacy', 'Pharmacie RLS');
DO $$ BEGIN
  BEGIN
    INSERT INTO public.document_letterheads (user_id, kind, org_name)
    VALUES (current_setting('t.doc')::uuid, 'pharmacy', 'Au nom d''un autre');
    RAISE EXCEPTION 'FAIL pharmacist: created a letterhead for another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.document_letterheads (clinic_id, kind, org_name)
    VALUES (current_setting('t.clinic')::uuid, 'lab', 'Intrus');
    RAISE EXCEPTION 'FAIL pharmacist: created a letterhead for a clinic';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS pharmacist: designs the pharmacy letterhead only';
END $$;
RESET ROLE;

-- A doctor (not pharmacist) cannot create a pharmacy letterhead for themself.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.document_letterheads (user_id, kind, org_name)
    VALUES (current_setting('t.doc2')::uuid, 'pharmacy', 'Fausse pharmacie');
    RAISE EXCEPTION 'FAIL doctor2: created a pharmacy letterhead without the pharmacist role';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor2: no pharmacy letterhead without the pharmacist role';
END $$;
RESET ROLE;

-- ---------- Record links: the patient's only ----------
-- Created by the server function (service role).
INSERT INTO public.patient_record_links (user_id, token_hash, pin_hash, label, sections, expires_at)
VALUES (current_setting('t.pat')::uuid, 'rls-test-hash', 'rls-test-pin', 'RLS-TEST', ARRAY['visits'], now() + interval '7 days');

DO $$ BEGIN
  BEGIN
    INSERT INTO public.patient_record_links (user_id, token_hash, pin_hash, sections, expires_at)
    VALUES (current_setting('t.pat')::uuid, 'rls-too-long', 'x', ARRAY['visits'], now() + interval '120 days');
    RAISE EXCEPTION 'FAIL links: a link valid more than 90 days was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS links: validity limited to 90 days';
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF (SELECT count(*) FROM public.patient_record_links WHERE label = 'RLS-TEST') <> 1 THEN
    RAISE EXCEPTION 'FAIL patient: does not see their own sharing link';
  END IF;
  BEGIN
    UPDATE public.patient_record_links SET failed_attempts = 0, expires_at = now() + interval '1 year';
    RAISE EXCEPTION 'FAIL patient: modified a link directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.patient_record_links (user_id, token_hash, pin_hash, sections, expires_at)
    VALUES (current_setting('t.pat')::uuid, 'rls-direct', 'x', ARRAY['visits'], now() + interval '1 day');
    RAISE EXCEPTION 'FAIL patient: created a link without the server';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: reads own links, writes only through the server';
END $$;
RESET ROLE;

-- Doctor, receptionist, administrator: nothing.

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patient_record_links) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: sees the sharing links of a patient';
  END IF;
  RAISE NOTICE 'PASS doctor: no access to the patient''s sharing links';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patient_record_links) <> 0 THEN
    RAISE EXCEPTION 'FAIL receptionist: sees the sharing links of a patient';
  END IF;
  RAISE NOTICE 'PASS receptionist: no access to the patient''s sharing links';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.admin'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patient_record_links) <> 0 THEN
    RAISE EXCEPTION 'FAIL admin: sees the sharing links of a patient';
  END IF;
  RAISE NOTICE 'PASS admin: no access to the patient''s sharing links';
END $$;
RESET ROLE;

ROLLBACK;
