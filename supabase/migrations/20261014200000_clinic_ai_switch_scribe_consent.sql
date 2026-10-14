-- É4 — AI governance.
-- 1. Per-clinic AI switch: a clinic can refuse clinical AI (scribe, prescription
--    analysis, decision support) for its doctors. Patient records belong to the
--    doctor, not to a clinic, so a doctor is blocked as soon as one of their
--    clinics has turned AI off (the most protective reading).
-- 2. Audio scribe: the patient's consent is recorded on the session before any
--    recording is sent to the AI.

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ai_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS ai_updated_by uuid;

CREATE OR REPLACE FUNCTION public.clinical_ai_allowed(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.clinics c
    WHERE c.ai_enabled = false
      AND (
        c.owner_id = _user_id
        OR EXISTS (SELECT 1 FROM public.clinic_members m WHERE m.clinic_id = c.id AND m.user_id = _user_id)
      )
  );
$$;

REVOKE ALL ON FUNCTION public.clinical_ai_allowed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinical_ai_allowed(uuid) TO authenticated;

ALTER TABLE public.scribe_sessions
  ADD COLUMN IF NOT EXISTS consent_obtained_at timestamptz;
