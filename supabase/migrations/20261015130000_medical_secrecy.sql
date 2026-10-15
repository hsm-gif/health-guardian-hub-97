-- Medical secrecy (secret médical), as defined by the product owner:
--   - the patient record is visible only to the treating doctor and to the
--     people the treating doctor shares it with (record sharing: next step);
--   - platform admins and clinic admins have NO access to patient records or
--     lab data (this removes the access 20261015110000 had kept for them);
--   - a lab sees the samples and results it handles and only the IDENTITY of
--     those patients (name, date of birth, sex, phone), never allergies, notes
--     or the rest of the record: through the lab_patients view.
-- The medical audit log stays readable by platform admins (access metadata,
-- no medical content).

CREATE OR REPLACE FUNCTION public.is_lab_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'lab_technician') OR public.has_role(_user_id, 'lab_biologist');
$$;
REVOKE ALL ON FUNCTION public.is_lab_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_lab_staff(uuid) TO authenticated;

-- ============ PATIENTS ============
DROP POLICY IF EXISTS "Lab and clinic staff view patients in scope" ON public.patients;
DROP POLICY IF EXISTS "Lab staff create own patients" ON public.patients;
-- A lab registers walk-in patients it then owns (doctor_id = itself).
CREATE POLICY "Lab staff create own patients" ON public.patients FOR INSERT TO authenticated
  WITH CHECK (public.is_lab_staff(auth.uid()) AND doctor_id = auth.uid());

-- Identity only, for the patients of the lab's own samples (or created by it).
CREATE OR REPLACE VIEW public.lab_patients
WITH (security_invoker = false) AS
SELECT p.id, p.full_name, p.date_of_birth, p.gender, p.phone
FROM public.patients p
WHERE public.is_lab_staff(auth.uid())
  AND (
    p.doctor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.lab_samples s
      WHERE s.patient_id = p.id AND public.lab_sample_in_scope(s.id, auth.uid())
    )
  );
REVOKE ALL ON public.lab_patients FROM PUBLIC, anon;
GRANT SELECT ON public.lab_patients TO authenticated;

-- ============ LAB DATA: lab staff only, in scope ============
DROP POLICY IF EXISTS "Lab staff manage samples in scope" ON public.lab_samples;
CREATE POLICY "Lab staff manage samples in scope" ON public.lab_samples FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid())
         AND (technician_id = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  WITH CHECK (public.is_lab_staff(auth.uid())
         AND (technician_id = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))));

DROP POLICY IF EXISTS "Lab staff manage results in scope" ON public.lab_results;
CREATE POLICY "Lab staff manage results in scope" ON public.lab_results FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));

DROP POLICY IF EXISTS "Lab staff read access tokens in scope" ON public.lab_result_access;
CREATE POLICY "Lab staff read access tokens in scope" ON public.lab_result_access FOR SELECT TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));

DROP POLICY IF EXISTS "Lab staff read signatures in scope" ON public.lab_signatures;
CREATE POLICY "Lab staff read signatures in scope" ON public.lab_signatures FOR SELECT TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));

-- Lab invoices and payments reveal the tests done: lab staff only.
DROP POLICY IF EXISTS "Lab staff manage invoices in scope" ON public.invoices;
CREATE POLICY "Lab staff manage invoices in scope" ON public.invoices FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid())
         AND (created_by = auth.uid() OR (sample_id IS NOT NULL AND public.lab_sample_in_scope(sample_id, auth.uid()))))
  WITH CHECK (public.is_lab_staff(auth.uid())
         AND (created_by = auth.uid() OR (sample_id IS NOT NULL AND public.lab_sample_in_scope(sample_id, auth.uid()))));

DROP POLICY IF EXISTS "Lab staff manage invoice items in scope" ON public.invoice_items;
CREATE POLICY "Lab staff manage invoice items in scope" ON public.invoice_items FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_items.invoice_id))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_items.invoice_id));

DROP POLICY IF EXISTS "Lab staff manage payments in scope" ON public.payments;
CREATE POLICY "Lab staff manage payments in scope" ON public.payments FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = payments.invoice_id))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = payments.invoice_id));

DROP POLICY IF EXISTS "Lab staff manage analyzers in scope" ON public.lab_analyzers;
CREATE POLICY "Lab staff manage analyzers in scope" ON public.lab_analyzers FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid())
         AND (created_by = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  WITH CHECK (public.is_lab_staff(auth.uid())
         AND (created_by = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))));

DROP POLICY IF EXISTS "Lab staff read analyzer messages in scope" ON public.lab_analyzer_messages;
CREATE POLICY "Lab staff read analyzer messages in scope" ON public.lab_analyzer_messages FOR SELECT TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND EXISTS (SELECT 1 FROM public.lab_analyzers a WHERE a.id = lab_analyzer_messages.analyzer_id));

-- No longer used: clinic admins do not oversee records.
DROP FUNCTION IF EXISTS public.oversees_doctor(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_lab_or_clinic_staff(uuid);
