-- Row-level security: the treating doctor reads the lab results of their
-- patient, and doctors only mark social posts as treated (migration
-- 20261015120000_doctor_lab_results.sql). Runs on the LOCAL database with the
-- seeded accounts (npm run db:seed), inside a transaction that is rolled
-- back: nothing is left behind. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- Accounts and the patient record of patient@ (owned by docteur@).
SELECT
  set_config('t.lab', (SELECT id::text FROM auth.users WHERE email = 'labo@medilink.test'), true),
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.patient_row', (SELECT p.id::text FROM public.patients p JOIN auth.users u ON u.id = p.user_id
                               WHERE u.email = 'patient@medilink.test' LIMIT 1), true);

-- ---------- Lab: a sample and a result for the patient of docteur@ ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.lab'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO public.lab_samples (patient_id, patient_name, sample_code, test_type, technician_id)
VALUES (current_setting('t.patient_row')::uuid, 'Yacine Larbi', 'SMP-RLS-DOC', 'Biochimie', current_setting('t.lab')::uuid);
INSERT INTO public.lab_results (sample_id, analyte, value)
SELECT id, 'Glucose', '0.95' FROM public.lab_samples WHERE sample_code = 'SMP-RLS-DOC';
RESET ROLE;

-- ---------- Treating doctor: sample and result of their patient, read only ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_samples WHERE sample_code = 'SMP-RLS-DOC') <> 1
     OR (SELECT count(*) FROM public.lab_results r JOIN public.lab_samples s ON s.id = r.sample_id
         WHERE s.sample_code = 'SMP-RLS-DOC') <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: does not see the sample and result of their patient';
  END IF;
  RAISE NOTICE 'PASS doctor: sees the lab sample and result of their own patient';
END $$;
DO $$
DECLARE n int;
BEGIN
  UPDATE public.lab_samples SET status = 'analyzed' WHERE sample_code = 'SMP-RLS-DOC';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: modified a lab sample';
  END IF;
  RAISE NOTICE 'PASS doctor: cannot modify the lab sample';
END $$;
RESET ROLE;

-- ---------- Another doctor: nothing ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_samples WHERE sample_code = 'SMP-RLS-DOC') <> 0
     OR (SELECT count(*) FROM public.lab_results) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor2: sees the lab sample or result of a patient of another doctor';
  END IF;
  RAISE NOTICE 'PASS doctor2: no access to the lab data of another doctor''s patient';
END $$;
RESET ROLE;

-- ---------- Social posts ----------
-- A public post by patient@ with symptoms.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO public.social_posts (author_id, content, audience, sick_severity)
VALUES (current_setting('t.pat')::uuid, 'RLS-TEST post', 'public', 2);
RESET ROLE;
SELECT set_config('t.post', (SELECT id::text FROM public.social_posts WHERE content = 'RLS-TEST post'), true);

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  UPDATE public.social_posts SET content = 'Réécrit par un autre' WHERE id = current_setting('t.post')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor2: rewrote a post authored by someone else';
  END IF;
  RAISE NOTICE 'PASS doctor2: cannot edit a post authored by someone else';
END $$;
SELECT public.mark_social_post_treated(current_setting('t.post')::uuid, true);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.social_posts
                 WHERE id = current_setting('t.post')::uuid AND treated
                   AND treated_by = current_setting('t.doc2')::uuid AND content = 'RLS-TEST post') THEN
    RAISE EXCEPTION 'FAIL doctor2: could not mark the post as treated';
  END IF;
  RAISE NOTICE 'PASS doctor2: marks the post as treated, content unchanged';
END $$;
RESET ROLE;

-- The patient cannot use the doctors' function.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.mark_social_post_treated(current_setting('t.post')::uuid, false);
    RAISE EXCEPTION 'FAIL patient: used the doctors'' treated function';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: cannot use the doctors'' treated function';
END $$;
-- The author still edits their own post.
DO $$
DECLARE n int;
BEGIN
  UPDATE public.social_posts SET content = 'RLS-TEST post modifié' WHERE id = current_setting('t.post')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FAIL author: cannot edit their own post';
  END IF;
  RAISE NOTICE 'PASS author: edits their own post';
END $$;
RESET ROLE;

ROLLBACK;
