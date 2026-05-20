
-- Extend lab_samples
ALTER TABLE public.lab_samples
  ADD COLUMN IF NOT EXISTS clinic_id uuid,
  ADD COLUMN IF NOT EXISTS validated_by uuid,
  ADD COLUMN IF NOT EXISTS validated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_lab_samples_clinic ON public.lab_samples(clinic_id);

-- lab_analyzers
CREATE TABLE IF NOT EXISTS public.lab_analyzers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  name text NOT NULL,
  model text,
  protocol text NOT NULL CHECK (protocol IN ('hl7','astm')),
  api_key_hash text NOT NULL UNIQUE,
  allowed_ip cidr,
  active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_analyzers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lab staff manage analyzers"
ON public.lab_analyzers FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
)
WITH CHECK (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
);

CREATE TRIGGER trg_lab_analyzers_updated
BEFORE UPDATE ON public.lab_analyzers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- lab_results
CREATE TABLE IF NOT EXISTS public.lab_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  analyzer_id uuid REFERENCES public.lab_analyzers(id) ON DELETE SET NULL,
  loinc_code text,
  analyte text NOT NULL,
  value text NOT NULL,
  unit text,
  ref_low numeric,
  ref_high numeric,
  ref_text text,
  flag text,
  status text NOT NULL DEFAULT 'preliminary' CHECK (status IN ('preliminary','final','corrected','cancelled')),
  observed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_results ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_results_sample ON public.lab_results(sample_id);

CREATE POLICY "Lab staff manage results"
ON public.lab_results FOR ALL TO authenticated
USING (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
)
WITH CHECK (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
);

CREATE POLICY "Doctor reads results of their patients"
ON public.lab_results FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.lab_samples s
  JOIN public.patients p ON p.id = s.patient_id
  WHERE s.id = lab_results.sample_id AND p.doctor_id = auth.uid()
));

-- lab_analyzer_messages
CREATE TABLE IF NOT EXISTS public.lab_analyzer_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analyzer_id uuid REFERENCES public.lab_analyzers(id) ON DELETE SET NULL,
  protocol text NOT NULL,
  raw_payload text NOT NULL,
  parsed jsonb,
  matched_sample_id uuid REFERENCES public.lab_samples(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'received',
  error text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_analyzer_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lam_created ON public.lab_analyzer_messages(created_at DESC);

CREATE POLICY "Lab staff read analyzer messages"
ON public.lab_analyzer_messages FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
);

-- lab_signatures
CREATE TABLE IF NOT EXISTS public.lab_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  biologist_id uuid NOT NULL,
  signed_at timestamptz NOT NULL DEFAULT now(),
  signature_hash text NOT NULL,
  cps_card_serial text,
  revoked_at timestamptz,
  revoke_reason text
);
ALTER TABLE public.lab_signatures ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS uq_lab_signatures_active
  ON public.lab_signatures(sample_id) WHERE revoked_at IS NULL;

CREATE POLICY "Lab staff read signatures"
ON public.lab_signatures FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
);

CREATE POLICY "Biologist signs"
ON public.lab_signatures FOR INSERT TO authenticated
WITH CHECK (
  public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  AND biologist_id = auth.uid()
);

CREATE POLICY "Biologist revokes own signature"
ON public.lab_signatures FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  AND biologist_id = auth.uid()
)
WITH CHECK (
  public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  AND biologist_id = auth.uid()
);

-- lab_result_access
CREATE TABLE IF NOT EXISTS public.lab_result_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  access_token text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  pin_attempts int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  view_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_result_access ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lra_sample ON public.lab_result_access(sample_id);

CREATE POLICY "Lab staff read access tokens"
ON public.lab_result_access FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(),'lab_technician'::public.app_role)
  OR public.has_role(auth.uid(),'lab_biologist'::public.app_role)
  OR public.has_role(auth.uid(),'clinic_admin'::public.app_role)
  OR public.has_role(auth.uid(),'platform_admin'::public.app_role)
);
