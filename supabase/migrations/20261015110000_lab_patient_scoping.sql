-- Security: lab staff and clinic admins could read and write EVERY patient,
-- lab sample and lab invoice of the platform (policies only checked the role).
-- They now see only their own scope:
--   - a lab sample is visible to the technician who created it and to the
--     members of its clinic or lab (clinic_id);
--   - a patient is visible through those samples, or to the clinic admins
--     overseeing the patient's doctor; patients a lab creates stay owned by
--     their creator (existing "Doctor manages own patients" policy);
--   - a lab invoice follows its sample, or its creator's team.
-- Platform admins keep their current access (to be reviewed separately).

-- ============ HELPERS ============
CREATE OR REPLACE FUNCTION public.lab_sample_in_scope(_sample_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lab_samples s
    WHERE s.id = _sample_id
      AND (
        s.technician_id = _user_id
        OR (s.clinic_id IS NOT NULL AND public.is_clinic_member(s.clinic_id, _user_id, 'staff'))
      )
  );
$$;

-- A clinic admin (owner, super_admin or admin of a clinic) oversees the doctors of that clinic.
CREATE OR REPLACE FUNCTION public.oversees_doctor(_doctor_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clinics c
    WHERE (c.owner_id = _user_id
           OR public.clinic_member_has_role(c.id, _user_id, ARRAY['super_admin','admin']::public.clinic_member_role[]))
      AND (c.owner_id = _doctor_id
           OR EXISTS (SELECT 1 FROM public.clinic_members m WHERE m.clinic_id = c.id AND m.user_id = _doctor_id))
  );
$$;

-- Lab roles (technician, biologist) and clinic admins.
CREATE OR REPLACE FUNCTION public.is_lab_or_clinic_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'lab_technician')
      OR public.has_role(_user_id, 'lab_biologist')
      OR public.has_role(_user_id, 'clinic_admin');
$$;

REVOKE ALL ON FUNCTION public.lab_sample_in_scope(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.oversees_doctor(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_lab_or_clinic_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_sample_in_scope(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.oversees_doctor(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_lab_or_clinic_staff(uuid) TO authenticated;

-- New samples belong to the technician's lab or clinic when there is exactly
-- one, so colleagues share them; with several, the page must choose.
CREATE OR REPLACE FUNCTION public.default_lab_sample_clinic()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _ids uuid[];
BEGIN
  IF NEW.technician_id IS NULL THEN NEW.technician_id := auth.uid(); END IF;
  IF NEW.clinic_id IS NULL AND NEW.technician_id IS NOT NULL THEN
    SELECT array_agg(DISTINCT id) INTO _ids FROM (
      SELECT clinic_id AS id FROM public.clinic_members WHERE user_id = NEW.technician_id
      UNION SELECT id FROM public.clinics WHERE owner_id = NEW.technician_id
    ) x;
    IF array_length(_ids, 1) = 1 THEN NEW.clinic_id := _ids[1]; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_lab_samples_default_clinic ON public.lab_samples;
CREATE TRIGGER trg_lab_samples_default_clinic
  BEFORE INSERT ON public.lab_samples
  FOR EACH ROW EXECUTE FUNCTION public.default_lab_sample_clinic();

-- Backfill: existing samples of a technician with a single lab or clinic.
UPDATE public.lab_samples s
SET clinic_id = x.clinic_id
FROM (
  SELECT user_id, min(clinic_id::text)::uuid AS clinic_id
  FROM (
    SELECT user_id, clinic_id FROM public.clinic_members
    UNION SELECT owner_id, id FROM public.clinics
  ) m
  GROUP BY user_id
  HAVING count(DISTINCT clinic_id) = 1
) x
WHERE s.clinic_id IS NULL AND s.technician_id = x.user_id;

-- ============ LAB SAMPLES ============
DROP POLICY IF EXISTS "Lab staff manage samples" ON public.lab_samples;
CREATE POLICY "Lab staff manage samples in scope" ON public.lab_samples FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (technician_id = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (technician_id = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  );

-- ============ PATIENTS ============
DROP POLICY IF EXISTS "Lab staff view patients" ON public.patients;
CREATE POLICY "Lab and clinic staff view patients in scope" ON public.patients FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (
          EXISTS (SELECT 1 FROM public.lab_samples s
                  WHERE s.patient_id = patients.id AND public.lab_sample_in_scope(s.id, auth.uid()))
          OR (public.has_role(auth.uid(), 'clinic_admin') AND public.oversees_doctor(patients.doctor_id, auth.uid()))
        ))
  );

-- A lab creates patients it then owns (doctor_id = itself), never under another doctor.
DROP POLICY IF EXISTS "Lab staff create patients" ON public.patients;
CREATE POLICY "Lab staff create own patients" ON public.patients FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid()) AND doctor_id = auth.uid())
  );

-- ============ LAB INVOICES ============
DROP POLICY IF EXISTS "Lab staff manage invoices" ON public.invoices;
CREATE POLICY "Lab staff manage invoices in scope" ON public.invoices FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (created_by = auth.uid()
             OR (sample_id IS NOT NULL AND public.lab_sample_in_scope(sample_id, auth.uid()))))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (created_by = auth.uid()
             OR (sample_id IS NOT NULL AND public.lab_sample_in_scope(sample_id, auth.uid()))))
  );

DROP POLICY IF EXISTS "Lab staff manage invoice items" ON public.invoice_items;
-- Staff only: patients read their items through "Patient views own invoice items".
CREATE POLICY "Lab staff manage invoice items in scope" ON public.invoice_items FOR ALL TO authenticated
  USING (
    (public.has_role(auth.uid(), 'platform_admin') OR public.is_lab_or_clinic_staff(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_items.invoice_id)
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'platform_admin') OR public.is_lab_or_clinic_staff(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_items.invoice_id)
  );

-- ============ LAB RESULTS, ACCESS TOKENS, SIGNATURES ============
-- Same scope as the sample they belong to.
DROP POLICY IF EXISTS "Lab staff manage results" ON public.lab_results;
CREATE POLICY "Lab staff manage results in scope" ON public.lab_results FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  );

DROP POLICY IF EXISTS "Lab staff read access tokens" ON public.lab_result_access;
CREATE POLICY "Lab staff read access tokens in scope" ON public.lab_result_access FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  );

DROP POLICY IF EXISTS "Lab staff read signatures" ON public.lab_signatures;
CREATE POLICY "Lab staff read signatures in scope" ON public.lab_signatures FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  );

DROP POLICY IF EXISTS "Biologist signs" ON public.lab_signatures;
CREATE POLICY "Biologist signs in scope" ON public.lab_signatures FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'lab_biologist')
    AND biologist_id = auth.uid()
    AND public.lab_sample_in_scope(sample_id, auth.uid())
  );

-- ============ LAB PAYMENTS ============
-- Follow the invoice (its own policies decide which ones the user sees).
DROP POLICY IF EXISTS "Lab staff manage payments" ON public.payments;
CREATE POLICY "Lab staff manage payments in scope" ON public.payments FOR ALL TO authenticated
  USING (
    (public.has_role(auth.uid(), 'platform_admin') OR public.is_lab_or_clinic_staff(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = payments.invoice_id)
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'platform_admin') OR public.is_lab_or_clinic_staff(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = payments.invoice_id)
  );

-- ============ ANALYZERS ============
-- An analyzer belongs to a lab or clinic; its messages carry raw results.
DROP POLICY IF EXISTS "Lab staff manage analyzers" ON public.lab_analyzers;
CREATE POLICY "Lab staff manage analyzers in scope" ON public.lab_analyzers FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (created_by = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'platform_admin')
    OR (public.is_lab_or_clinic_staff(auth.uid())
        AND (created_by = auth.uid() OR (clinic_id IS NOT NULL AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'))))
  );

DROP POLICY IF EXISTS "Lab staff read analyzer messages" ON public.lab_analyzer_messages;
CREATE POLICY "Lab staff read analyzer messages in scope" ON public.lab_analyzer_messages FOR SELECT TO authenticated
  USING (
    (public.has_role(auth.uid(), 'platform_admin') OR public.is_lab_or_clinic_staff(auth.uid()))
    AND EXISTS (SELECT 1 FROM public.lab_analyzers a WHERE a.id = lab_analyzer_messages.analyzer_id)
  );
