
ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS qr_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS signed_at timestamptz,
  ADD COLUMN IF NOT EXISTS signature_hash text,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_reason text;

CREATE INDEX IF NOT EXISTS prescriptions_qr_token_idx ON public.prescriptions (qr_token) WHERE qr_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.verify_prescription_by_token(_token text)
RETURNS TABLE (
  prescription_id uuid,
  medication text,
  dosage text,
  frequency text,
  duration text,
  notes text,
  signed_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text,
  doctor_name text,
  patient_initials text,
  is_valid boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.medication,
    p.dosage,
    p.frequency,
    p.duration,
    p.notes,
    p.signed_at,
    p.revoked_at,
    p.revoked_reason,
    COALESCE(pr.full_name, 'Médecin') AS doctor_name,
    COALESCE(
      regexp_replace(pat.full_name, '(\S)\S*\s*', '\1. ', 'g'),
      'N.N.'
    ) AS patient_initials,
    (p.signed_at IS NOT NULL AND p.revoked_at IS NULL) AS is_valid
  FROM public.prescriptions p
  LEFT JOIN public.profiles pr ON pr.id = p.doctor_id
  LEFT JOIN public.patients pat ON pat.id = p.patient_id
  WHERE p.qr_token = _token
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.verify_prescription_by_token(text) TO anon, authenticated;
