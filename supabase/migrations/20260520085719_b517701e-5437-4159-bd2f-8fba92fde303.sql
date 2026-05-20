
CREATE TABLE public.fhir_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  api_key_hash text NOT NULL UNIQUE,
  api_key_prefix text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['Patient.read'],
  active boolean NOT NULL DEFAULT true,
  last_used_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fhir_partners_active ON public.fhir_partners(active);

ALTER TABLE public.fhir_partners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Platform admins manage fhir partners"
  ON public.fhir_partners FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER update_fhir_partners_updated_at
  BEFORE UPDATE ON public.fhir_partners
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
