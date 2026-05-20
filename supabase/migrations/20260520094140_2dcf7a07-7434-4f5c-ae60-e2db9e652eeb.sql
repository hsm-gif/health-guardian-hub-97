
-- CPS: scan + OCR + expiration
ALTER TABLE public.cps_credentials
  ADD COLUMN IF NOT EXISTS document_path text,
  ADD COLUMN IF NOT EXISTS ocr_extracted jsonb,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_renewal_notified_at timestamptz;

-- Identity: expiration
ALTER TABLE public.identity_verifications
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_renewal_notified_at timestamptz;

-- Set expiration on approval
CREATE OR REPLACE FUNCTION public.set_verification_expiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    NEW.expires_at := COALESCE(NEW.expires_at, now() + interval '1 year');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_identity_verif_expiry ON public.identity_verifications;
CREATE TRIGGER trg_identity_verif_expiry
BEFORE UPDATE ON public.identity_verifications
FOR EACH ROW EXECUTE FUNCTION public.set_verification_expiry();

CREATE OR REPLACE FUNCTION public.set_cps_expiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'verified' AND (OLD.status IS DISTINCT FROM 'verified') THEN
    NEW.expires_at := COALESCE(NEW.expires_at, now() + interval '1 year');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cps_expiry ON public.cps_credentials;
CREATE TRIGGER trg_cps_expiry
BEFORE UPDATE ON public.cps_credentials
FOR EACH ROW EXECUTE FUNCTION public.set_cps_expiry();

-- Storage policies for cps/ folder in verification-docs bucket
CREATE POLICY "Users upload their CPS scan"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'verification-docs'
  AND (storage.foldername(name))[1] = 'cps'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Users read their CPS scan"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'verification-docs'
  AND (storage.foldername(name))[1] = 'cps'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Users update their CPS scan"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'verification-docs'
  AND (storage.foldername(name))[1] = 'cps'
  AND (storage.foldername(name))[2] = auth.uid()::text
);
