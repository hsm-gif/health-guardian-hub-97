-- P1 (docs/PLAN-PERFECTIONNEMENT.md, S2): a FHIR partner reads a patient
-- only with that patient's consent. Before this migration a partner key with
-- Patient.read opened any patient record, against the medical secrecy rule.
--
-- The consent is given by the patient's account, for all the records doctors
-- keep about them, and only narrows what the partner key already allows
-- (effective scopes = partner scopes ∩ consent scopes). A record without a
-- patient account cannot be read through FHIR.

CREATE TABLE IF NOT EXISTS public.fhir_patient_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.fhir_partners(id) ON DELETE CASCADE,
  scopes text[] NOT NULL DEFAULT ARRAY['Patient.read']
    CHECK (scopes <@ ARRAY['Patient.read', 'Encounter.read', 'MedicationRequest.read']::text[]
           AND 'Patient.read' = ANY (scopes)),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_user_id, partner_id),
  CHECK (expires_at IS NULL OR expires_at > created_at)
);
ALTER TABLE public.fhir_patient_grants ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_fhir_patient_grants_partner ON public.fhir_patient_grants(partner_id);
CREATE TRIGGER trg_fhir_patient_grants_updated BEFORE UPDATE ON public.fhir_patient_grants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- The patient alone gives, narrows and withdraws the consent. Neither the
-- platform admin nor the doctors read it; the FHIR endpoint reads it with the
-- service role after checking the partner key.
CREATE POLICY "Patient manages own FHIR consents" ON public.fhir_patient_grants
  FOR ALL TO authenticated
  USING (patient_user_id = auth.uid())
  WITH CHECK (patient_user_id = auth.uid());

-- Active partners a patient can authorise: name and scopes only, never the key.
CREATE OR REPLACE FUNCTION public.list_fhir_partners_for_consent()
RETURNS TABLE (id uuid, name text, scopes text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.name, p.scopes FROM public.fhir_partners p WHERE p.active ORDER BY p.name;
$$;
REVOKE ALL ON FUNCTION public.list_fhir_partners_for_consent() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_fhir_partners_for_consent() TO authenticated;
