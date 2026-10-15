-- Record sharing (migration 20261015140000_record_sharing.sql): the treating
-- doctor shares a record read-only with another doctor; revocation and expiry
-- end the access. LOCAL database, seeded accounts, rolled-back transaction.
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.patient_row', (SELECT p.id::text FROM public.patients p JOIN auth.users u ON u.id = p.user_id
                               WHERE u.email = 'patient@medilink.test' LIMIT 1), true);

-- ---------- Before any share: the other doctor sees nothing ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.patients WHERE id = current_setting('t.patient_row')::uuid) THEN
    RAISE EXCEPTION 'FAIL doctor2: sees the record before any share';
  END IF;
  BEGIN
    PERFORM public.share_patient_record(current_setting('t.patient_row')::uuid, 'docteur2@medilink.test');
    RAISE EXCEPTION 'FAIL doctor2: shared a record they do not treat';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'not_treating_doctor' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS doctor2: no access without a share, cannot share someone else''s patient';
END $$;
RESET ROLE;

-- ---------- The treating doctor shares with doctor2 ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.share_patient_record(current_setting('t.patient_row')::uuid, 'secretaire@medilink.test');
    RAISE EXCEPTION 'FAIL doctor: shared a record with a non-doctor';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'not_a_doctor' THEN RAISE; END IF;
  END;
  PERFORM set_config('t.share',
    public.share_patient_record(current_setting('t.patient_row')::uuid, 'docteur2@medilink.test', NULL, 'Avis cardiologique')::text, true);
  RAISE NOTICE 'PASS doctor: shares only with another doctor';
END $$;
RESET ROLE;

-- ---------- doctor2 reads, cannot write ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = current_setting('t.patient_row')::uuid)
     OR (SELECT count(*) FROM public.visits WHERE patient_id = current_setting('t.patient_row')::uuid) = 0
     OR (SELECT count(*) FROM public.prescriptions WHERE patient_id = current_setting('t.patient_row')::uuid) = 0 THEN
    RAISE EXCEPTION 'FAIL doctor2: cannot read the shared record';
  END IF;
  UPDATE public.patients SET allergies = 'modifié' WHERE id = current_setting('t.patient_row')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL doctor2: modified the shared record'; END IF;
  BEGIN
    INSERT INTO public.visits (doctor_id, patient_id, diagnosis)
    VALUES (current_setting('t.doc')::uuid, current_setting('t.patient_row')::uuid, 'ajout');
    RAISE EXCEPTION 'FAIL doctor2: added a consultation to the shared record';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor2: reads the shared record (patient, visits, prescriptions), cannot modify it';
END $$;
RESET ROLE;

-- ---------- The secretary still sees nothing ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.visits) <> 0 THEN
    RAISE EXCEPTION 'FAIL secretary: sees the record after a share';
  END IF;
  RAISE NOTICE 'PASS secretary: a share to a doctor does not open the record to others';
END $$;
RESET ROLE;

-- ---------- Revocation ends the access ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT public.revoke_patient_record_share(current_setting('t.share')::uuid);
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.patients WHERE id = current_setting('t.patient_row')::uuid) THEN
    RAISE EXCEPTION 'FAIL doctor2: still reads the record after revocation';
  END IF;
  RAISE NOTICE 'PASS doctor2: no access once the share is revoked';
END $$;
RESET ROLE;

-- ---------- Expiry ends the access ----------
INSERT INTO public.patient_record_shares (patient_id, shared_with, granted_by, expires_at, created_at)
VALUES (current_setting('t.patient_row')::uuid, current_setting('t.doc2')::uuid, current_setting('t.doc')::uuid,
        now() - interval '1 day', now() - interval '10 days');
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.patients WHERE id = current_setting('t.patient_row')::uuid) THEN
    RAISE EXCEPTION 'FAIL doctor2: reads the record with an expired share';
  END IF;
  RAISE NOTICE 'PASS doctor2: no access with an expired share';
END $$;
RESET ROLE;

-- Every share and revocation is traced.
DO $$ BEGIN
  IF (SELECT count(*) FROM public.medical_audit_log
      WHERE patient_id = current_setting('t.patient_row')::uuid
        AND action IN ('record_shared', 'record_share_revoked')) < 2 THEN
    RAISE EXCEPTION 'FAIL audit: share and revocation not traced';
  END IF;
  RAISE NOTICE 'PASS audit: share and revocation are traced';
END $$;

ROLLBACK;
