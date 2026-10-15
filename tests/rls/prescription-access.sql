-- Prescription access (migration 20261015150100_prescription_access.sql):
-- receptionist and nurse see the prescriptions of their doctors, the verified
-- pharmacist opens an ordonnance by its code and records the dispensing; none
-- of them sees the rest of the record. LOCAL database, seeded accounts (the
-- seed signs the ordonnance with codes RX-DEMO-1 and RX-DEMO-2), rolled back.
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.nurse', (SELECT id::text FROM auth.users WHERE email = 'infirmiere@medilink.test'), true),
  set_config('t.pharma', (SELECT id::text FROM auth.users WHERE email = 'pharmacien@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true);

-- ---------- Receptionist: prescriptions of her doctor, not the record ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.staff_prescriptions WHERE doctor_id = current_setting('t.doc')::uuid) < 2 THEN
    RAISE EXCEPTION 'FAIL receptionist: cannot see the prescriptions of her doctor';
  END IF;
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.visits)
     + (SELECT count(*) FROM public.prescriptions) + (SELECT count(*) FROM public.medical_history) <> 0 THEN
    RAISE EXCEPTION 'FAIL receptionist: sees the record beyond the prescription';
  END IF;
  RAISE NOTICE 'PASS receptionist: prescriptions of her doctor, nothing else of the record';
END $$;
RESET ROLE;

-- ---------- Nurse of the clinic: same, only for the clinic's doctors ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.nurse'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.staff_prescriptions WHERE doctor_id = current_setting('t.doc')::uuid) < 2 THEN
    RAISE EXCEPTION 'FAIL nurse: cannot see the prescriptions of the doctors of her clinic';
  END IF;
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.visits) <> 0 THEN
    RAISE EXCEPTION 'FAIL nurse: sees the record beyond the prescription';
  END IF;
  RAISE NOTICE 'PASS nurse: prescriptions of her clinic''s doctors, nothing else of the record';
END $$;
RESET ROLE;
DELETE FROM public.clinic_members WHERE user_id = current_setting('t.nurse')::uuid;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.staff_prescriptions) <> 0 THEN
    RAISE EXCEPTION 'FAIL nurse: still sees prescriptions after leaving the clinic';
  END IF;
  RAISE NOTICE 'PASS nurse: no prescription once she is no longer a member of the clinic';
END $$;
RESET ROLE;

-- ---------- Verified pharmacist: open by code, dispense, history ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pharma'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.prescriptions)
     + (SELECT count(*) FROM public.staff_prescriptions) <> 0 THEN
    RAISE EXCEPTION 'FAIL pharmacist: browses prescriptions or records without a code';
  END IF;
  IF (SELECT count(*) FROM public.pharmacist_open_prescription('RX-DEMO-1')) <> 2 THEN
    RAISE EXCEPTION 'FAIL pharmacist: the scanned code does not open the whole ordonnance';
  END IF;
  n := public.pharmacist_dispense('RX-DEMO-1',
         ARRAY(SELECT id FROM public.pharmacist_open_prescription('RX-DEMO-1')), 'dispensed', NULL);
  IF n <> 2 OR (SELECT count(*) FROM public.my_dispensations) <> 2 THEN
    RAISE EXCEPTION 'FAIL pharmacist: dispensing or history does not work';
  END IF;
  RAISE NOTICE 'PASS pharmacist: opens the ordonnance by its code only, dispenses, keeps his history';
END $$;
RESET ROLE;

-- The treating doctor sees the dispensing; another doctor does not.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.prescription_dispensations) <> 2 THEN
    RAISE EXCEPTION 'FAIL doctor: does not see the dispensing of his prescriptions';
  END IF;
  RAISE NOTICE 'PASS doctor: sees the dispensing of his prescriptions';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.prescription_dispensations) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor2: sees dispensings of another doctor';
  END IF;
  RAISE NOTICE 'PASS doctor2: no access to another doctor''s dispensings';
END $$;
RESET ROLE;

-- ---------- Not verified, or not a pharmacist: refused ----------
UPDATE public.profiles SET verification_status = 'pending' WHERE id = current_setting('t.pharma')::uuid;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pharma'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.pharmacist_open_prescription('RX-DEMO-1');
    RAISE EXCEPTION 'FAIL pharmacist: opened an ordonnance before verification';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'not_verified_pharmacist' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS pharmacist: nothing before the admin verifies the account';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.pharmacist_open_prescription('RX-DEMO-1');
    RAISE EXCEPTION 'FAIL patient: used the pharmacist function';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'not_verified_pharmacist' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS patient: cannot use the pharmacist functions';
END $$;
RESET ROLE;

-- Every opening and dispensing by the pharmacist is traced.
DO $$ BEGIN
  IF (SELECT count(*) FROM public.medical_audit_log
      WHERE actor_id = current_setting('t.pharma')::uuid
        AND action IN ('prescription_opened', 'prescription_dispensed')) < 2 THEN
    RAISE EXCEPTION 'FAIL audit: pharmacist access not traced';
  END IF;
  RAISE NOTICE 'PASS audit: every opening and dispensing by the pharmacist is traced';
END $$;

ROLLBACK;
