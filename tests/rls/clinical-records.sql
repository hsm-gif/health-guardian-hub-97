-- P2 / S6 lot 1 (docs/PLAN-PERFECTIONNEMENT.md): who sees and who writes
-- the clinical record. Visits, diagnoses, prescriptions (items, alerts, AI
-- checks), files, history, transcriptions, imaging, service requests,
-- teleconsultations (snapshots, reschedule requests, guest invitations) and
-- appointments, seen by every role. Writes are reserved to the treating
-- doctor (migration 20261107100000_treating_doctor_writes.sql).
-- Self-contained: creates its own accounts and rolls back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- On an empty base the first account becomes platform admin (bootstrap
-- trigger): the admin of this test is created first.
INSERT INTO auth.users (id, email) VALUES
  ('f1000000-0000-4000-8000-0000000000ad', 'admin@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000d1', 'treating@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000d2', 'other-doctor@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000d3', 'shared-doctor@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000a1', 'assistant@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000f1', 'pharmacist@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000e1', 'nurse@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000b1', 'patient@clinical.test'),
  ('f1000000-0000-4000-8000-0000000000b2', 'other-patient@clinical.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('f1000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('f1000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('f1000000-0000-4000-8000-0000000000d2', 'doctor'),
  ('f1000000-0000-4000-8000-0000000000d3', 'doctor'),
  ('f1000000-0000-4000-8000-0000000000a1', 'assistant'),
  ('f1000000-0000-4000-8000-0000000000f1', 'pharmacist'),
  ('f1000000-0000-4000-8000-0000000000e1', 'nurse'),
  ('f1000000-0000-4000-8000-0000000000b1', 'patient'),
  ('f1000000-0000-4000-8000-0000000000b2', 'patient')
ON CONFLICT DO NOTHING;

-- The record of the patient, kept by the treating doctor.
INSERT INTO public.patients (id, doctor_id, user_id, full_name) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1',
   'f1000000-0000-4000-8000-0000000000b1', 'Patient RLS clinique'),
  ('f2000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-0000000000d2',
   'f1000000-0000-4000-8000-0000000000b2', 'Autre patient RLS clinique');
INSERT INTO public.patient_record_shares (patient_id, shared_with, granted_by) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d3',
   'f1000000-0000-4000-8000-0000000000d1');
INSERT INTO public.doctor_assistants (doctor_id, assistant_id) VALUES
  ('f1000000-0000-4000-8000-0000000000d1', 'f1000000-0000-4000-8000-0000000000a1');
INSERT INTO public.standard_diseases (id, icd10_code, name_fr, name_ar) VALUES
  ('f3000000-0000-4000-8000-000000000001', 'RLS.1', 'Maladie de test', 'مرض تجريبي');
INSERT INTO public.standard_medications (id, code, generic_name) VALUES
  ('f3000000-0000-4000-8000-000000000002', 'RLS-MED', 'Médicament de test');

INSERT INTO public.visits (id, patient_id, doctor_id) VALUES
  ('f4000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1');
INSERT INTO public.diagnoses (visit_id, disease_id, doctor_id, patient_id) VALUES
  ('f4000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-0000000000d1', 'f2000000-0000-4000-8000-000000000001');
INSERT INTO public.prescriptions (id, visit_id, patient_id, doctor_id, medication) VALUES
  ('f4000000-0000-4000-8000-000000000002', 'f4000000-0000-4000-8000-000000000001',
   'f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1', 'Médicament de test');
INSERT INTO public.prescription_items (visit_id, prescription_id, medication_id, doctor_id, patient_id) VALUES
  ('f4000000-0000-4000-8000-000000000001', 'f4000000-0000-4000-8000-000000000002',
   'f3000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-0000000000d1',
   'f2000000-0000-4000-8000-000000000001');
INSERT INTO public.prescription_alerts (prescription_id, patient_id, doctor_id, severity, drug_a, drug_b, message) VALUES
  ('f4000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-0000000000d1', 'minor', 'A', 'B', 'test');
INSERT INTO public.ai_prescription_checks (doctor_id, patient_id, medication, severity) VALUES
  ('f1000000-0000-4000-8000-0000000000d1', 'f2000000-0000-4000-8000-000000000001', 'Médicament de test', 'minor');
INSERT INTO public.medical_files (patient_id, doctor_id, file_name, storage_path) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1', 'cr.pdf', 'rls/cr.pdf');
INSERT INTO public.medical_history (patient_id, doctor_id, type, description) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1', 'chronic', 'test');
INSERT INTO public.scribe_sessions (patient_id, doctor_id) VALUES
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000d1');
INSERT INTO public.dicom_studies (id, patient_id, doctor_id, study_uid) VALUES
  ('f4000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-0000000000d1', '1.2.rls');
INSERT INTO public.dicom_instances (study_id, series_uid, sop_instance_uid, storage_path) VALUES
  ('f4000000-0000-4000-8000-000000000003', '1.2.rls.1', '1.2.rls.1.1', 'rls/1.dcm');
INSERT INTO public.service_requests (doctor_id, patient_id, service_type, patient_name, patient_phone) VALUES
  ('f1000000-0000-4000-8000-0000000000d1', 'f2000000-0000-4000-8000-000000000001',
   'home_visit', 'Patient RLS clinique', '0661000001');
INSERT INTO public.teleconsultations (id, doctor_id, patient_id, room_name) VALUES
  ('f4000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-0000000000d1',
   'f1000000-0000-4000-8000-0000000000b1', 'rls-room');
INSERT INTO public.teleconsultation_snapshots (teleconsultation_id, taken_by, storage_path) VALUES
  ('f4000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-0000000000d1', 'rls/snap.png');
INSERT INTO public.teleconsultation_reschedule_requests (teleconsultation_id, patient_id, proposed_at) VALUES
  ('f4000000-0000-4000-8000-000000000004', 'f1000000-0000-4000-8000-0000000000b1', now() + interval '2 days');
INSERT INTO public.teleconsultation_guest_invites (teleconsultation_id, token, guest_name, created_by, expires_at) VALUES
  ('f4000000-0000-4000-8000-000000000004', 'rls-token-clinical', 'Invité', 'f1000000-0000-4000-8000-0000000000d1',
   now() + interval '1 day');
INSERT INTO public.appointments (doctor_id, patient_id, patient_name, patient_phone, requested_at, status, service_type) VALUES
  ('f1000000-0000-4000-8000-0000000000d1', 'f2000000-0000-4000-8000-000000000001', 'Patient RLS clinique',
   '0661000001', now() + interval '3 days', 'pending', 'clinic_visit');

-- What the signed-in user sees of this record, one letter group per table.
CREATE FUNCTION public.rls_clinical_seen() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('vi%s dg%s rx%s ri%s pa%s ai%s mf%s mh%s sc%s ds%s di%s sr%s tc%s ts%s tr%s tg%s ap%s',
    (SELECT count(*) FROM public.visits WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.diagnoses WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.prescriptions WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.prescription_items WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.prescription_alerts WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.ai_prescription_checks WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.medical_files WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.medical_history WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.scribe_sessions WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.dicom_studies WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.dicom_instances WHERE study_id = 'f4000000-0000-4000-8000-000000000003'),
    (SELECT count(*) FROM public.service_requests WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.teleconsultations WHERE id = 'f4000000-0000-4000-8000-000000000004'),
    (SELECT count(*) FROM public.teleconsultation_snapshots WHERE teleconsultation_id = 'f4000000-0000-4000-8000-000000000004'),
    (SELECT count(*) FROM public.teleconsultation_reschedule_requests WHERE teleconsultation_id = 'f4000000-0000-4000-8000-000000000004'),
    (SELECT count(*) FROM public.teleconsultation_guest_invites WHERE teleconsultation_id = 'f4000000-0000-4000-8000-000000000004'),
    (SELECT count(*) FROM public.appointments WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'));
$$;
GRANT EXECUTE ON FUNCTION public.rls_clinical_seen() TO authenticated;

CREATE FUNCTION public.rls_clinical_expect(_who text, _expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE seen text := public.rls_clinical_seen();
BEGIN
  IF seen <> _expected THEN
    RAISE EXCEPTION 'FAIL %: sees [%], expected [%]', _who, seen, _expected;
  END IF;
  RAISE NOTICE 'PASS %: sees [%]', _who, seen;
END $$;
GRANT EXECUTE ON FUNCTION public.rls_clinical_expect(text, text) TO authenticated;

-- ---------- Reads, role by role ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('treating doctor: whole record',
  'vi1 dg1 rx1 ri1 pa1 ai1 mf1 mh1 sc1 ds1 di1 sr1 tc1 ts1 tr1 tg1 ap1');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('shared doctor: clinical record, not the doctor''s working data',
  'vi1 dg1 rx1 ri1 pa0 ai0 mf1 mh1 sc0 ds1 di1 sr0 tc0 ts0 tr0 tg0 ap0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('patient: own record, not the AI checks nor the guest links',
  'vi1 dg1 rx1 ri1 pa1 ai0 mf1 mh1 sc1 ds1 di1 sr1 tc1 ts1 tr1 tg0 ap1');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('assistant: the appointment only',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap1');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('other doctor: nothing',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('pharmacist: nothing here (prescriptions through prescription-access.sql)',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('nurse: nothing here',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('platform admin: nothing (medical secrecy)',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_clinical_expect('other patient: nothing',
  'vi0 dg0 rx0 ri0 pa0 ai0 mf0 mh0 sc0 ds0 di0 sr0 tc0 ts0 tr0 tg0 ap0');

-- ---------- Writes: the treating doctor only ----------
-- Another doctor, the shared doctor and the patient cannot add to the record
-- (before migration 20261107100000, any doctor could, under their own name).
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.visits (patient_id, doctor_id)
    VALUES ('f2000000-0000-4000-8000-000000000001', auth.uid());
    RAISE EXCEPTION 'FAIL other doctor: added a visit to the record of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.medical_files (patient_id, doctor_id, file_name, storage_path)
    VALUES ('f2000000-0000-4000-8000-000000000001', auth.uid(), 'x.pdf', 'rls/x.pdf');
    RAISE EXCEPTION 'FAIL other doctor: attached a file to the record of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.diagnoses (visit_id, disease_id, doctor_id, patient_id)
    VALUES ('f4000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001',
            auth.uid(), 'f2000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL other doctor: added a diagnosis to the record of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.prescriptions (visit_id, patient_id, doctor_id, medication)
    VALUES ('f4000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000001',
            auth.uid(), 'Intrus');
    RAISE EXCEPTION 'FAIL other doctor: wrote a prescription in the record of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS other doctor: no visit, file, diagnosis or prescription in a record that is not theirs';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d3","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.medical_history (patient_id, doctor_id, type, description)
    VALUES ('f2000000-0000-4000-8000-000000000001', auth.uid(), 'other', 'x');
    RAISE EXCEPTION 'FAIL shared doctor: wrote in a record shared read only';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.visits SET notes = 'modifié' WHERE patient_id = 'f2000000-0000-4000-8000-000000000001';
  IF EXISTS (SELECT 1 FROM public.visits WHERE patient_id = 'f2000000-0000-4000-8000-000000000001'
             AND notes = 'modifié') THEN
    RAISE EXCEPTION 'FAIL shared doctor: changed a visit';
  END IF;
  RAISE NOTICE 'PASS shared doctor: reads, neither adds nor changes';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.diagnoses (visit_id, disease_id, doctor_id, patient_id)
    VALUES ('f4000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001',
            auth.uid(), 'f2000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL patient: wrote a diagnosis in their own record';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: reads their record, cannot write medical data in it';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f1000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.visits (patient_id, doctor_id)
  VALUES ('f2000000-0000-4000-8000-000000000001', auth.uid());
  -- Moving their visit to the patient of another doctor is refused too.
  BEGIN
    UPDATE public.visits SET patient_id = 'f2000000-0000-4000-8000-000000000002'
    WHERE id = 'f4000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'FAIL treating doctor: moved a visit to the patient of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS treating doctor: writes in their patient''s record, not in another one';
END $$;

ROLLBACK;
