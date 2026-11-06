-- Row-level security and medical secrecy: a lab sees its own samples and only
-- the identity of those patients; clinic and platform admins see no record
-- (migrations 20261015110000_lab_patient_scoping.sql and
-- 20261015130000_medical_secrecy.sql). Runs on the LOCAL
-- database with the seeded accounts (npm run db:seed), inside a transaction
-- that is rolled back: nothing is left behind. The lab technician is created
-- by the test, and the counts of the patient and the doctor only look at the
-- sample of the test: samples made while trying the app do not change the
-- result. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- A lab technician of the test, without any sample yet.
INSERT INTO auth.users (id, email) VALUES ('b0000000-0000-4000-8000-0000000000b1', 'tech-scoping@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES ('b0000000-0000-4000-8000-0000000000b1', 'lab_technician');

-- Accounts and the patient record of patient@ (owned by docteur@).
SELECT
  set_config('t.lab', 'b0000000-0000-4000-8000-0000000000b1', true),
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.admin', (SELECT id::text FROM auth.users WHERE email = 'admin@medilink.test'), true),
  set_config('t.patient_row', (SELECT p.id::text FROM public.patients p JOIN auth.users u ON u.id = p.user_id
                               WHERE u.email = 'patient@medilink.test' LIMIT 1), true);

-- ---------- Lab technician, no sample yet ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.lab'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.patients) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab: sees % patient(s) without any sample', (SELECT count(*) FROM public.patients);
  END IF;
  RAISE NOTICE 'PASS lab: sees no patient of the platform without a sample';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.patients (doctor_id, full_name) VALUES (current_setting('t.doc')::uuid, 'Intrus');
    RAISE EXCEPTION 'FAIL lab: created a patient under another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS lab: cannot create a patient under another doctor';
END $$;

-- The lab registers a sample for the patient, a result and an invoice.
INSERT INTO public.lab_samples (patient_id, patient_name, sample_code, test_type, technician_id)
VALUES (current_setting('t.patient_row')::uuid, 'Yacine Larbi', 'SMP-RLS-TEST', 'Biochimie', current_setting('t.lab')::uuid);
INSERT INTO public.lab_results (sample_id, analyte, value)
SELECT id, 'Glucose', '0.95' FROM public.lab_samples WHERE sample_code = 'SMP-RLS-TEST';
INSERT INTO public.invoices (invoice_number, patient_name, patient_id, sample_id, created_by)
SELECT 'INV-RLS-TEST', 'Yacine Larbi', current_setting('t.patient_row')::uuid, id, current_setting('t.lab')::uuid
FROM public.lab_samples WHERE sample_code = 'SMP-RLS-TEST';

DO $$ BEGIN
  IF (SELECT count(*) FROM public.patients) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab: reads patient records directly (allergies, notes)';
  END IF;
  IF (SELECT count(*) FROM public.lab_patients) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab: expected the identity of exactly its sampled patient, sees %',
      (SELECT count(*) FROM public.lab_patients);
  END IF;
  IF (SELECT count(*) FROM public.lab_results) <> 1 OR (SELECT count(*) FROM public.invoices) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab: cannot see its own result or invoice';
  END IF;
  RAISE NOTICE 'PASS lab: identity only (not the record) of its sampled patient, plus its result and invoice';
END $$;

RESET ROLE;
SELECT set_config('t.inv', (SELECT id::text FROM public.invoices WHERE invoice_number = 'INV-RLS-TEST'), true);

-- ---------- Secretary of the doctor: no lab or medical data ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.sec'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.lab_samples)
     + (SELECT count(*) FROM public.lab_results) + (SELECT count(*) FROM public.invoices) <> 0 THEN
    RAISE EXCEPTION 'FAIL secretary: sees medical or lab data';
  END IF;
  RAISE NOTICE 'PASS secretary: no patient record, sample, result or invoice';
END $$;
RESET ROLE;

-- ---------- Patient: own sample and invoice, cannot edit invoice lines ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_samples WHERE sample_code = 'SMP-RLS-TEST') <> 1
     OR (SELECT count(*) FROM public.invoices WHERE invoice_number = 'INV-RLS-TEST') <> 1 THEN
    RAISE EXCEPTION 'FAIL patient: does not see its own sample and invoice';
  END IF;
  BEGIN
    INSERT INTO public.invoice_items (invoice_id, code, label) VALUES (current_setting('t.inv')::uuid, 'X', 'Ligne ajoutée');
    RAISE EXCEPTION 'FAIL patient: added a line to its own invoice';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: sees its own sample and invoice, cannot add invoice lines';
END $$;
RESET ROLE;

-- ---------- Treating doctor: result of their patient ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_results r JOIN public.lab_samples s ON s.id = r.sample_id
      WHERE s.sample_code = 'SMP-RLS-TEST') <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: does not see the result of their patient';
  END IF;
  RAISE NOTICE 'PASS doctor: sees the lab result of their own patient';
END $$;
RESET ROLE;

-- ---------- Clinic admin: no record, even for the doctors of their own clinic ----------
INSERT INTO public.user_roles (user_id, role) VALUES (current_setting('t.doc2')::uuid, 'clinic_admin')
ON CONFLICT DO NOTHING;
INSERT INTO public.clinic_members (clinic_id, user_id, role)
SELECT id, current_setting('t.doc2')::uuid, 'admin' FROM public.clinics WHERE owner_id = current_setting('t.doc')::uuid;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.patients WHERE doctor_id = current_setting('t.doc')::uuid)
     OR (SELECT count(*) FROM public.lab_samples) + (SELECT count(*) FROM public.lab_results) <> 0 THEN
    RAISE EXCEPTION 'FAIL clinic admin: sees records or lab data of the doctors of their clinic';
  END IF;
  RAISE NOTICE 'PASS clinic admin: no patient record or lab data, even for their own clinic';
END $$;
RESET ROLE;

-- ---------- Platform admin: no access to any record ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.admin'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.patients) + (SELECT count(*) FROM public.visits)
     + (SELECT count(*) FROM public.prescriptions) + (SELECT count(*) FROM public.lab_samples)
     + (SELECT count(*) FROM public.lab_results) + (SELECT count(*) FROM public.lab_patients) <> 0 THEN
    RAISE EXCEPTION 'FAIL platform admin: sees medical data';
  END IF;
  RAISE NOTICE 'PASS platform admin: no patient record, consultation, prescription or lab data';
END $$;
RESET ROLE;

ROLLBACK;
