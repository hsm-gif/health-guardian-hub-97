-- Row-level security: lab staff and clinic admins only see their own scope
-- (migration 20261015110000_lab_patient_scoping.sql). Runs on the LOCAL
-- database with the seeded accounts (npm run db:seed), inside a transaction
-- that is rolled back: nothing is left behind. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- Accounts and the patient record of patient@ (owned by docteur@).
SELECT
  set_config('t.lab', (SELECT id::text FROM auth.users WHERE email = 'labo@medilink.test'), true),
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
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
  IF (SELECT count(*) FROM public.patients) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab: expected exactly its sampled patient, sees %', (SELECT count(*) FROM public.patients);
  END IF;
  IF (SELECT count(*) FROM public.lab_results) <> 1 OR (SELECT count(*) FROM public.invoices) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab: cannot see its own result or invoice';
  END IF;
  RAISE NOTICE 'PASS lab: sees exactly the patient, result and invoice of its own sample';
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
  IF (SELECT count(*) FROM public.lab_samples) <> 1 OR (SELECT count(*) FROM public.invoices) <> 1 THEN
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
  IF (SELECT count(*) FROM public.lab_results) <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: does not see the result of their patient';
  END IF;
  RAISE NOTICE 'PASS doctor: sees the lab result of their own patient';
END $$;
RESET ROLE;

-- ---------- Clinic admin: patients of the doctors of their clinic only ----------
INSERT INTO public.user_roles (user_id, role) VALUES (current_setting('t.doc2')::uuid, 'clinic_admin')
ON CONFLICT DO NOTHING;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.patients WHERE doctor_id = current_setting('t.doc')::uuid) THEN
    RAISE EXCEPTION 'FAIL clinic admin: sees patients of a doctor outside their clinics';
  END IF;
  RAISE NOTICE 'PASS clinic admin: no access to doctors outside their clinics';
END $$;
RESET ROLE;

INSERT INTO public.clinic_members (clinic_id, user_id, role)
SELECT id, current_setting('t.doc2')::uuid, 'admin' FROM public.clinics WHERE owner_id = current_setting('t.doc')::uuid;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.patients WHERE doctor_id = current_setting('t.doc')::uuid) THEN
    RAISE EXCEPTION 'FAIL clinic admin: cannot see patients of a doctor of their clinic';
  END IF;
  RAISE NOTICE 'PASS clinic admin: sees the patients of the doctors of their clinic';
END $$;
RESET ROLE;

ROLLBACK;
