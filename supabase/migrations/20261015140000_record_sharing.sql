-- Medical secrecy, step 2: the treating doctor shares a patient record with
-- another doctor, READ ONLY, revocable, with an optional expiry date. Every
-- share and revocation is traced in medical_audit_log. Writes stay reserved
-- to the treating doctor (existing "doctor_id = auth.uid()" policies).

CREATE TABLE IF NOT EXISTS public.patient_record_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  shared_with uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note text,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (shared_with <> granted_by)
);
-- One live share per patient and doctor.
CREATE UNIQUE INDEX IF NOT EXISTS uq_patient_record_shares_live
  ON public.patient_record_shares(patient_id, shared_with) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_patient_record_shares_with ON public.patient_record_shares(shared_with);
ALTER TABLE public.patient_record_shares ENABLE ROW LEVEL SECURITY;
-- The treating doctor sees the shares of their patients; the invited doctor sees theirs.
CREATE POLICY "shares_read" ON public.patient_record_shares FOR SELECT TO authenticated
  USING (granted_by = auth.uid() OR shared_with = auth.uid()
         OR EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.doctor_id = auth.uid()));
-- Writes go through share_patient_record / revoke_patient_record_share.

CREATE OR REPLACE FUNCTION public.has_record_share(_patient_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patient_record_shares s
    WHERE s.patient_id = _patient_id
      AND s.shared_with = _user_id
      AND s.revoked_at IS NULL
      AND (s.expires_at IS NULL OR s.expires_at > now())
  );
$$;
REVOKE ALL ON FUNCTION public.has_record_share(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_record_share(uuid, uuid) TO authenticated;

-- ============ READ ACCESS FOR THE SHARED DOCTOR ============
CREATE POLICY "Shared doctor reads patient" ON public.patients FOR SELECT TO authenticated
  USING (public.has_record_share(id, auth.uid()));
CREATE POLICY "Shared doctor reads visits" ON public.visits FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads prescriptions" ON public.prescriptions FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads prescription items" ON public.prescription_items FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads history" ON public.medical_history FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads files" ON public.medical_files FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads diagnoses" ON public.diagnoses FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads imaging studies" ON public.dicom_studies FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads imaging instances" ON public.dicom_instances FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.dicom_studies d
                 WHERE d.id = dicom_instances.study_id AND public.has_record_share(d.patient_id, auth.uid())));
CREATE POLICY "Shared doctor reads lab samples" ON public.lab_samples FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Shared doctor reads lab results" ON public.lab_results FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.lab_samples s
                 WHERE s.id = lab_results.sample_id AND s.patient_id IS NOT NULL
                   AND public.has_record_share(s.patient_id, auth.uid())));

-- Files are stored under <doctor_id>/<patient_id>/... in medical-files.
CREATE POLICY "Shared doctor reads patient files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'medical-files'
         AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
         AND public.has_record_share(((storage.foldername(name))[2])::uuid, auth.uid()));

-- Imaging files are stored under <doctor_id>/<patient_id>/<study>/... in dicom-files.
CREATE POLICY "Shared doctor reads patient imaging" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'dicom-files'
         AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}
CREATE OR REPLACE FUNCTION public.share_patient_record(_patient_id uuid, _email text, _expires_at timestamptz DEFAULT NULL, _note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _doctor uuid := auth.uid();
  _target uuid;
  _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = _patient_id AND doctor_id = _doctor) THEN
    RAISE EXCEPTION 'not_treating_doctor';
  END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1;
  IF _target IS NULL THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF _target = _doctor THEN RAISE EXCEPTION 'self'; END IF;
  IF NOT public.has_role(_target, 'doctor') THEN RAISE EXCEPTION 'not_a_doctor'; END IF;
  IF _expires_at IS NOT NULL AND _expires_at <= now() THEN RAISE EXCEPTION 'expiry_in_past'; END IF;

  INSERT INTO public.patient_record_shares (patient_id, shared_with, granted_by, expires_at, note)
  VALUES (_patient_id, _target, _doctor, _expires_at, NULLIF(trim(_note), ''))
  ON CONFLICT (patient_id, shared_with) WHERE revoked_at IS NULL
  DO UPDATE SET expires_at = EXCLUDED.expires_at, note = EXCLUDED.note
  RETURNING id INTO _id;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, action, resource_type, resource_id, after)
  VALUES (_patient_id, _doctor, 'record_shared', 'patient_record_share', _id::text,
          jsonb_build_object('shared_with', _target, 'expires_at', _expires_at));
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_target, 'record_share', 'Dossier partagé avec vous',
          'Un confrère vous a partagé un dossier patient en lecture seule.', '/patients/shared');
  RETURN _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_patient_record_share(_share_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _share public.patient_record_shares;
BEGIN
  UPDATE public.patient_record_shares s SET revoked_at = now()
  WHERE s.id = _share_id AND s.revoked_at IS NULL
    AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = s.patient_id AND p.doctor_id = auth.uid())
  RETURNING * INTO _share;
  IF _share.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  INSERT INTO public.medical_audit_log (patient_id, actor_id, action, resource_type, resource_id, after)
  VALUES (_share.patient_id, auth.uid(), 'record_share_revoked', 'patient_record_share', _share.id::text,
          jsonb_build_object('shared_with', _share.shared_with));
END;
$$;

REVOKE ALL ON FUNCTION public.share_patient_record(uuid, text, timestamptz, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_patient_record_share(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.share_patient_record(uuid, text, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_patient_record_share(uuid) TO authenticated;

         AND public.has_record_share(((storage.foldername(name))[2])::uuid, auth.uid()));

-- ============ SHARE / REVOKE ============
CREATE OR REPLACE FUNCTION public.share_patient_record(_patient_id uuid, _email text, _expires_at timestamptz DEFAULT NULL, _note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _doctor uuid := auth.uid();
  _target uuid;
  _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = _patient_id AND doctor_id = _doctor) THEN
    RAISE EXCEPTION 'not_treating_doctor';
  END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1;
  IF _target IS NULL THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF _target = _doctor THEN RAISE EXCEPTION 'self'; END IF;
  IF NOT public.has_role(_target, 'doctor') THEN RAISE EXCEPTION 'not_a_doctor'; END IF;
  IF _expires_at IS NOT NULL AND _expires_at <= now() THEN RAISE EXCEPTION 'expiry_in_past'; END IF;

  INSERT INTO public.patient_record_shares (patient_id, shared_with, granted_by, expires_at, note)
  VALUES (_patient_id, _target, _doctor, _expires_at, NULLIF(trim(_note), ''))
  ON CONFLICT (patient_id, shared_with) WHERE revoked_at IS NULL
  DO UPDATE SET expires_at = EXCLUDED.expires_at, note = EXCLUDED.note
  RETURNING id INTO _id;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, action, resource_type, resource_id, after)
  VALUES (_patient_id, _doctor, 'record_shared', 'patient_record_share', _id::text,
          jsonb_build_object('shared_with', _target, 'expires_at', _expires_at));
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_target, 'record_share', 'Dossier partagé avec vous',
          'Un confrère vous a partagé un dossier patient en lecture seule.', '/patients/shared');
  RETURN _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_patient_record_share(_share_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _share public.patient_record_shares;
BEGIN
  UPDATE public.patient_record_shares s SET revoked_at = now()
  WHERE s.id = _share_id AND s.revoked_at IS NULL
    AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = s.patient_id AND p.doctor_id = auth.uid())
  RETURNING * INTO _share;
  IF _share.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  INSERT INTO public.medical_audit_log (patient_id, actor_id, action, resource_type, resource_id, after)
  VALUES (_share.patient_id, auth.uid(), 'record_share_revoked', 'patient_record_share', _share.id::text,
          jsonb_build_object('shared_with', _share.shared_with));
END;
$$;

REVOKE ALL ON FUNCTION public.share_patient_record(uuid, text, timestamptz, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_patient_record_share(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.share_patient_record(uuid, text, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_patient_record_share(uuid) TO authenticated;
