-- The confidential note of a visit is read only by the doctor who wrote it
-- (migration 20261016140000_visit_private_notes.sql): not by the patient, not
-- by a doctor the record is shared with, not by the receptionist or the admin.
-- LOCAL database, seeded accounts, rolled-back transaction. npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.admin', (SELECT id::text FROM auth.users WHERE email = 'admin@medilink.test'), true),
  set_config('t.patient_row', (SELECT p.id::text FROM public.patients p JOIN auth.users u ON u.id = p.user_id
                               WHERE u.email = 'patient@medilink.test' LIMIT 1), true);

-- ---------- The treating doctor writes a visit with a confidential note ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
INSERT INTO public.visits (patient_id, doctor_id, diagnosis, confidential_note)
VALUES (current_setting('t.patient_row')::uuid, current_setting('t.doc')::uuid, 'RLS-NOTE-VISIT', 'RLS-SECRET');
DO $$ BEGIN
  IF (SELECT confidential_note FROM public.visits WHERE diagnosis = 'RLS-NOTE-VISIT') IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL doctor: the note stayed in visits';
  END IF;
  IF (SELECT n.note FROM public.visit_private_notes n JOIN public.visits v ON v.id = n.visit_id
      WHERE v.diagnosis = 'RLS-NOTE-VISIT') IS DISTINCT FROM 'RLS-SECRET' THEN
    RAISE EXCEPTION 'FAIL doctor: does not read their own confidential note';
  END IF;
  RAISE NOTICE 'PASS doctor: the note moves out of visits and stays readable by its author';
END $$;
-- Share the record with doctor2, to check a shared doctor does not get the note.
SELECT public.share_patient_record(current_setting('t.patient_row')::uuid, 'docteur2@medilink.test');
-- Editing the note through visits keeps working.
UPDATE public.visits SET confidential_note = 'RLS-SECRET-2' WHERE diagnosis = 'RLS-NOTE-VISIT';
DO $$ BEGIN
  IF (SELECT n.note FROM public.visit_private_notes n JOIN public.visits v ON v.id = n.visit_id
      WHERE v.diagnosis = 'RLS-NOTE-VISIT') IS DISTINCT FROM 'RLS-SECRET-2' THEN
    RAISE EXCEPTION 'FAIL doctor: editing the note through visits did not update it';
  END IF;
  RAISE NOTICE 'PASS doctor: edits the note as before';
END $$;
RESET ROLE;

-- ---------- Everybody else: the visit perhaps, the note never ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.visits WHERE diagnosis = 'RLS-NOTE-VISIT') THEN
    RAISE EXCEPTION 'FAIL patient: does not see their own visit';
  END IF;
  IF EXISTS (SELECT 1 FROM public.visit_private_notes)
     OR EXISTS (SELECT 1 FROM public.visits WHERE confidential_note IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL patient: reads the doctor''s confidential note';
  END IF;
  RAISE NOTICE 'PASS patient: sees the visit, not the confidential note';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.visits WHERE diagnosis = 'RLS-NOTE-VISIT') THEN
    RAISE EXCEPTION 'FAIL doctor2: the share does not show the visit';
  END IF;
  IF EXISTS (SELECT 1 FROM public.visit_private_notes) THEN
    RAISE EXCEPTION 'FAIL doctor2: reads the confidential note of a shared record';
  END IF;
  BEGIN
    INSERT INTO public.visit_private_notes (visit_id, doctor_id, note)
    SELECT id, current_setting('t.doc2')::uuid, 'Intrus' FROM public.visits WHERE diagnosis = 'RLS-NOTE-VISIT';
    RAISE EXCEPTION 'FAIL doctor2: attached a note to another doctor''s visit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor2 (shared record): sees the visit, not the note, cannot add one';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.visit_private_notes) THEN
    RAISE EXCEPTION 'FAIL receptionist: reads a confidential note';
  END IF;
  RAISE NOTICE 'PASS receptionist: no confidential note';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.admin'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.visit_private_notes) THEN
    RAISE EXCEPTION 'FAIL admin: reads a confidential note';
  END IF;
  RAISE NOTICE 'PASS admin: no confidential note';
END $$;
RESET ROLE;

ROLLBACK;
