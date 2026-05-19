
-- 1) Profiles columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS verified_badge boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- 2) identity_verifications
CREATE TABLE IF NOT EXISTS public.identity_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role_at_submission text NOT NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | in_review | approved | rejected | needs_more
  id_document_type text NOT NULL, -- cni | passport | medical_license | business_license
  id_document_front_path text,
  id_document_back_path text,
  selfie_path text,
  liveness_video_path text,
  face_match_score numeric,
  ocr_extracted jsonb,
  ai_recommendation text, -- approve | review | reject
  ai_reasoning text,
  reviewer_id uuid,
  reviewer_notes text,
  rejection_reason text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_idv_user ON public.identity_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_idv_status ON public.identity_verifications(status);

ALTER TABLE public.identity_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own verifications"
  ON public.identity_verifications FOR SELECT
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Users insert own verification"
  ON public.identity_verifications FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own pending verification"
  ON public.identity_verifications FOR UPDATE
  USING (user_id = auth.uid() AND status IN ('pending','needs_more'))
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Platform admin manages verifications"
  ON public.identity_verifications FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_idv_updated_at
  BEFORE UPDATE ON public.identity_verifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3) audit log
CREATE TABLE IF NOT EXISTS public.verification_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id uuid NOT NULL REFERENCES public.identity_verifications(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.verification_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Platform admin reads audit"
  ON public.verification_audit_log FOR SELECT
  USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Owner reads own audit"
  ON public.verification_audit_log FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.identity_verifications v
    WHERE v.id = verification_id AND v.user_id = auth.uid()
  ));

CREATE POLICY "Authenticated inserts audit"
  ON public.verification_audit_log FOR INSERT
  TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- 4) Storage bucket (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('verification-docs', 'verification-docs', false)
ON CONFLICT (id) DO NOTHING;

-- Owner can upload/read under their own user_id prefix
CREATE POLICY "Owner uploads verification docs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owner reads own verification docs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND ((storage.foldername(name))[1] = auth.uid()::text
         OR public.has_role(auth.uid(), 'platform_admin'))
  );

CREATE POLICY "Owner deletes own verification docs"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND ((storage.foldername(name))[1] = auth.uid()::text
         OR public.has_role(auth.uid(), 'platform_admin'))
  );
