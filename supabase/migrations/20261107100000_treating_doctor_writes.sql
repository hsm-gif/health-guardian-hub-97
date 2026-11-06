-- P2 / S6 (docs/PLAN-PERFECTIONNEMENT.md): writes to a medical record are
-- reserved to the treating doctor (patients.doctor_id), as stated by the
-- record-sharing migration (20261015140000). The policies below only checked
-- "auth.uid() = doctor_id": any doctor could attach a visit, diagnosis,
-- prescription, file, history entry, transcription, imaging study or request
-- to the patient of another doctor, and that patient then saw it in their
-- record. The write check now also requires the patient to be the doctor's
-- own. Reads are unchanged (author, treating doctor, shared doctor, patient).

CREATE OR REPLACE FUNCTION public.is_own_patient(_patient_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.id = _patient_id AND p.doctor_id = auth.uid()
  );
$$;
REVOKE ALL ON FUNCTION public.is_own_patient(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_own_patient(uuid) TO authenticated, service_role;

ALTER POLICY "Doctor manages visits" ON public.visits
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages own diagnoses" ON public.diagnoses
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages prescriptions" ON public.prescriptions
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages own rx items" ON public.prescription_items
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages prescription alerts" ON public.prescription_alerts
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages own ai checks" ON public.ai_prescription_checks
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages files" ON public.medical_files
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages history" ON public.medical_history
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages own scribe sessions" ON public.scribe_sessions
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
ALTER POLICY "Doctor manages dicom studies" ON public.dicom_studies
  WITH CHECK (auth.uid() = doctor_id AND public.is_own_patient(patient_id));
-- A request may be written before the patient has a record.
ALTER POLICY "Doctor manages own service requests" ON public.service_requests
  WITH CHECK (auth.uid() = doctor_id AND (patient_id IS NULL OR public.is_own_patient(patient_id)));
