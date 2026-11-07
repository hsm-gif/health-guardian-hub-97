-- P4 / M5 (docs/PLAN-PERFECTIONNEMENT.md): traceability of the validation of
-- medical content. The vaccination calendar, the laboratory catalogue (and
-- later the templates) carried "to be validated by a doctor" without any
-- record of who validated what, when, in which version.
--
-- content_validations is append-only: a validation is never edited nor
-- deleted, a new version needs a new validation. The validator's name and
-- role are taken from their profile by the database (not from the browser).
-- - platform content (content_key without ":"): a verified doctor;
-- - a laboratory's catalogue ("lab_catalog:<clinic id>"): a biologist of
--   that laboratory.

CREATE TABLE IF NOT EXISTS public.content_validations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_key text NOT NULL CHECK (content_key ~ '^[a-z_]+(:[0-9a-f-]{36})?$'),
  version text NOT NULL CHECK (length(version) BETWEEN 1 AND 60),
  validated_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  validator_name text NOT NULL DEFAULT '',
  validator_role text NOT NULL DEFAULT '',
  note text CHECK (note IS NULL OR length(note) <= 500),
  validated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (content_key, version, validated_by)
);
CREATE INDEX IF NOT EXISTS idx_content_validations_key
  ON public.content_validations (content_key, validated_at DESC);
ALTER TABLE public.content_validations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Validations are readable" ON public.content_validations
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Qualified professionals validate" ON public.content_validations
  FOR INSERT TO authenticated
  WITH CHECK (
    validated_by = auth.uid()
    AND (
      (content_key NOT LIKE '%:%'
       AND public.has_role(auth.uid(), 'doctor')
       AND EXISTS (SELECT 1 FROM public.profiles p
                   WHERE p.id = auth.uid() AND p.verification_status = 'verified'))
      OR (content_key LIKE 'lab_catalog:%'
          AND public.has_role(auth.uid(), 'lab_biologist')
          AND public.is_lab_staff_of(split_part(content_key, ':', 2)::uuid, auth.uid()))
    )
  );

-- Name and role from the profile, whatever the browser sends.
CREATE OR REPLACE FUNCTION public.content_validation_signer()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.validator_name := coalesce((SELECT full_name FROM public.profiles WHERE id = NEW.validated_by), '');
  NEW.validator_role := CASE
    WHEN NEW.content_key LIKE 'lab_catalog:%' THEN 'lab_biologist'
    ELSE 'doctor' END;
  NEW.validated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_content_validation_signer ON public.content_validations;
CREATE TRIGGER trg_content_validation_signer
  BEFORE INSERT ON public.content_validations
  FOR EACH ROW EXECUTE FUNCTION public.content_validation_signer();
