-- Secret médical, step 3: the prescription alone (never the rest of the
-- record) for the people who print or dispense it.
--   - receptionist (role assistant, delegated by a doctor) and nurse (role
--     nurse, member of a clinic): prescriptions of their doctors, through the
--     staff_prescriptions view (patient name and date of birth, medicines);
--   - pharmacist (role pharmacist, verified by an admin like doctors): opens an
--     ordonnance by its QR code, records the dispensing, keeps the history of
--     his own dispensings; the treating doctor sees the dispensing status.
-- Every opening of a prescription by a pharmacist is traced.

-- ============ RECEPTIONIST AND NURSE ============
-- A nurse sees the prescriptions of the doctors of the clinics she works in.
CREATE OR REPLACE FUNCTION public.nurse_sees_doctor(_doctor_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'nurse') AND EXISTS (
    SELECT 1 FROM public.clinics c
    WHERE public.is_clinic_member(c.id, _user_id, 'staff')
      AND (c.owner_id = _doctor_id
           OR EXISTS (SELECT 1 FROM public.clinic_members m WHERE m.clinic_id = c.id AND m.user_id = _doctor_id))
  );
$$;
REVOKE ALL ON FUNCTION public.nurse_sees_doctor(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nurse_sees_doctor(uuid, uuid) TO authenticated;

CREATE OR REPLACE VIEW public.staff_prescriptions
WITH (security_invoker = false) AS
SELECT
  p.id, p.visit_id, p.doctor_id, d.full_name AS doctor_name,
  p.patient_id, pt.full_name AS patient_name, pt.date_of_birth AS patient_date_of_birth,
  p.medication, p.dosage, p.frequency, p.duration, p.notes,
  p.created_at, p.signed_at, p.revoked_at, p.qr_token
FROM public.prescriptions p
JOIN public.patients pt ON pt.id = p.patient_id
LEFT JOIN public.profiles d ON d.id = p.doctor_id
WHERE public.is_assistant_of(p.doctor_id, auth.uid())
   OR public.nurse_sees_doctor(p.doctor_id, auth.uid());
REVOKE ALL ON public.staff_prescriptions FROM PUBLIC, anon;
GRANT SELECT ON public.staff_prescriptions TO authenticated;

-- ============ PHARMACIST ============
CREATE OR REPLACE FUNCTION public.is_verified_pharmacist(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'pharmacist')
     AND EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND verification_status = 'verified');
$$;
REVOKE ALL ON FUNCTION public.is_verified_pharmacist(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_pharmacist(uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.prescription_dispensations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  pharmacist_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('dispensed', 'partial')),
  note text,
  dispensed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_dispensations_prescription ON public.prescription_dispensations(prescription_id);
CREATE INDEX IF NOT EXISTS idx_dispensations_pharmacist ON public.prescription_dispensations(pharmacist_id, dispensed_at DESC);
ALTER TABLE public.prescription_dispensations ENABLE ROW LEVEL SECURITY;
-- The pharmacist reads his own; the treating doctor reads those of his prescriptions.
CREATE POLICY "dispensations_read" ON public.prescription_dispensations FOR SELECT TO authenticated
  USING (pharmacist_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.prescriptions p WHERE p.id = prescription_id AND p.doctor_id = auth.uid()));
-- Writes go through pharmacist_dispense().

-- One ordonnance = the signed lines of the same consultation (or the scanned
-- line alone when it has no consultation).
CREATE OR REPLACE FUNCTION public.pharmacist_open_prescription(_token text)
RETURNS TABLE (
  id uuid, medication text, dosage text, frequency text, duration text, notes text,
  signed_at timestamptz, revoked_at timestamptz, revoked_reason text,
  patient_name text, patient_date_of_birth date, doctor_id uuid, doctor_name text,
  dispensed_status text, dispensed_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _scan public.prescriptions;
BEGIN
  IF NOT public.is_verified_pharmacist(auth.uid()) THEN RAISE EXCEPTION 'not_verified_pharmacist'; END IF;
  SELECT * INTO _scan FROM public.prescriptions p0 WHERE p0.qr_token = _token AND p0.signed_at IS NOT NULL;
  IF _scan.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, actor_role, action, resource_type, resource_id)
  VALUES (_scan.patient_id, auth.uid(), 'pharmacist', 'prescription_opened', 'prescription', _scan.id::text);

  RETURN QUERY
  SELECT p.id, p.medication, p.dosage, p.frequency, p.duration, p.notes,
         p.signed_at, p.revoked_at, p.revoked_reason,
         pt.full_name, pt.date_of_birth, p.doctor_id, d.full_name,
         last.status, last.dispensed_at
  FROM public.prescriptions p
  JOIN public.patients pt ON pt.id = p.patient_id
  LEFT JOIN public.profiles d ON d.id = p.doctor_id
  LEFT JOIN LATERAL (
    SELECT x.status, x.dispensed_at FROM public.prescription_dispensations x
    WHERE x.prescription_id = p.id ORDER BY x.dispensed_at DESC LIMIT 1
  ) last ON true
  WHERE p.signed_at IS NOT NULL
    AND (p.id = _scan.id
         OR (_scan.visit_id IS NOT NULL AND p.visit_id = _scan.visit_id
             AND p.doctor_id = _scan.doctor_id AND p.patient_id = _scan.patient_id))
  ORDER BY p.created_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.pharmacist_dispense(_token text, _prescription_ids uuid[], _status text, _note text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _scan public.prescriptions;
  _n integer;
BEGIN
  IF NOT public.is_verified_pharmacist(auth.uid()) THEN RAISE EXCEPTION 'not_verified_pharmacist'; END IF;
  IF _status NOT IN ('dispensed', 'partial') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  SELECT * INTO _scan FROM public.prescriptions WHERE qr_token = _token AND signed_at IS NOT NULL;
  IF _scan.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;

  -- Only lines of the scanned ordonnance, signed and not revoked.
  INSERT INTO public.prescription_dispensations (prescription_id, pharmacist_id, status, note)
  SELECT p.id, auth.uid(), _status, NULLIF(trim(_note), '')
  FROM public.prescriptions p
  WHERE p.id = ANY (_prescription_ids)
    AND p.signed_at IS NOT NULL AND p.revoked_at IS NULL
    AND (p.id = _scan.id
         OR (_scan.visit_id IS NOT NULL AND p.visit_id = _scan.visit_id
             AND p.doctor_id = _scan.doctor_id AND p.patient_id = _scan.patient_id));
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 0 THEN RAISE EXCEPTION 'nothing_to_dispense'; END IF;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, actor_role, action, resource_type, resource_id, after)
  VALUES (_scan.patient_id, auth.uid(), 'pharmacist', 'prescription_dispensed', 'prescription', _scan.id::text,
          jsonb_build_object('status', _status, 'lines', _n));
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_scan.doctor_id, 'prescription', 'Ordonnance délivrée',
          CASE WHEN _status = 'partial' THEN 'Une ordonnance a été partiellement délivrée en pharmacie.'
               ELSE 'Une ordonnance a été délivrée en pharmacie.' END,
          '/patients/' || _scan.patient_id::text);
  RETURN _n;
END;
$$;

-- The pharmacist's history: his own dispensings only.
CREATE OR REPLACE VIEW public.my_dispensations
WITH (security_invoker = false) AS
SELECT x.id, x.status, x.note, x.dispensed_at,
       p.medication, p.dosage, p.qr_token, pt.full_name AS patient_name, d.full_name AS doctor_name
FROM public.prescription_dispensations x
JOIN public.prescriptions p ON p.id = x.prescription_id
JOIN public.patients pt ON pt.id = p.patient_id
LEFT JOIN public.profiles d ON d.id = p.doctor_id
WHERE x.pharmacist_id = auth.uid();
REVOKE ALL ON public.my_dispensations FROM PUBLIC, anon;
GRANT SELECT ON public.my_dispensations TO authenticated;

REVOKE ALL ON FUNCTION public.pharmacist_open_prescription(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pharmacist_dispense(text, uuid[], text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pharmacist_open_prescription(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pharmacist_dispense(text, uuid[], text, text) TO authenticated;
