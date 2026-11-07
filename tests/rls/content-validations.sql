-- P4 / M5 (migration 20261107200000_content_validations.sql): who may
-- validate medical content, with an unforgeable signature, append-only.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('fd000000-0000-4000-8000-0000000000ad', 'admin@validation.test'),
  ('fd000000-0000-4000-8000-0000000000d1', 'verified-doctor@validation.test'),
  ('fd000000-0000-4000-8000-0000000000d2', 'unverified-doctor@validation.test'),
  ('fd000000-0000-4000-8000-0000000000c1', 'biologist-a@validation.test'),
  ('fd000000-0000-4000-8000-0000000000b1', 'patient@validation.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('fd000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('fd000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('fd000000-0000-4000-8000-0000000000d2', 'doctor'),
  ('fd000000-0000-4000-8000-0000000000c1', 'lab_biologist'),
  ('fd000000-0000-4000-8000-0000000000b1', 'patient')
ON CONFLICT DO NOTHING;
INSERT INTO public.profiles (id, full_name) VALUES
  ('fd000000-0000-4000-8000-0000000000d1', 'Dr Vérifiée'),
  ('fd000000-0000-4000-8000-0000000000d2', 'Dr Non vérifié'),
  ('fd000000-0000-4000-8000-0000000000c1', 'Biologiste A')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;
UPDATE public.profiles SET verification_status = 'verified' WHERE id = 'fd000000-0000-4000-8000-0000000000d1';
UPDATE public.profiles SET verification_status = 'unverified' WHERE id = 'fd000000-0000-4000-8000-0000000000d2';
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('fe000000-0000-4000-8000-00000000000a', 'labo-a-validation', 'fd000000-0000-4000-8000-0000000000c1', 'Labo A'),
  ('fe000000-0000-4000-8000-00000000000b', 'labo-b-validation', 'fd000000-0000-4000-8000-0000000000ad', 'Labo B');
INSERT INTO public.clinic_members (clinic_id, user_id, role) VALUES
  ('fe000000-0000-4000-8000-00000000000a', 'fd000000-0000-4000-8000-0000000000c1', 'admin')
ON CONFLICT DO NOTHING;

-- ---------- Verified doctor ----------
SELECT set_config('request.jwt.claims', '{"sub":"fd000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
INSERT INTO public.content_validations (content_key, version, validated_by, validator_name, validator_role)
VALUES ('vaccine_calendar', '2026-04-28', auth.uid(), 'Pr Faux Nom', 'platform_admin');
DO $$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM public.content_validations WHERE content_key = 'vaccine_calendar' AND version = '2026-04-28';
  IF v.validator_name <> 'Dr Vérifiée' OR v.validator_role <> 'doctor' THEN
    RAISE EXCEPTION 'FAIL verified doctor: signature forged (%, %)', v.validator_name, v.validator_role;
  END IF;
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('lab_catalog:fe000000-0000-4000-8000-00000000000a', 'L12', auth.uid());
    RAISE EXCEPTION 'FAIL verified doctor: validated a laboratory catalogue';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.content_validations SET version = 'autre' WHERE content_key = 'vaccine_calendar';
  DELETE FROM public.content_validations WHERE content_key = 'vaccine_calendar';
  RAISE NOTICE 'PASS verified doctor: validates platform content, signed by the profile';
END $$;

-- ---------- Unverified doctor, patient ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fd000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('vaccine_calendar', '2026-04-28', auth.uid());
    RAISE EXCEPTION 'FAIL unverified doctor: validated medical content';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('vaccine_calendar', '2026-04-29', 'fd000000-0000-4000-8000-0000000000d1');
    RAISE EXCEPTION 'FAIL unverified doctor: validated in the name of another doctor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS unverified doctor: cannot validate, nor in the name of someone else';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fd000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('vaccine_calendar', '2026-04-28', auth.uid());
    RAISE EXCEPTION 'FAIL patient: validated medical content';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT count(*) FROM public.content_validations WHERE content_key = 'vaccine_calendar') <> 1 THEN
    RAISE EXCEPTION 'FAIL patient: does not see the validation, or it was changed';
  END IF;
  RAISE NOTICE 'PASS patient: reads the validation, cannot validate; the validation was neither changed nor deleted';
END $$;

-- ---------- Biologist ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fd000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.content_validations (content_key, version, validated_by)
  VALUES ('lab_catalog:fe000000-0000-4000-8000-00000000000a', 'L12', auth.uid());
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('lab_catalog:fe000000-0000-4000-8000-00000000000b', 'L12', auth.uid());
    RAISE EXCEPTION 'FAIL biologist: validated the catalogue of another laboratory';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.content_validations (content_key, version, validated_by)
    VALUES ('vaccine_calendar', '2026-04-28', auth.uid());
    RAISE EXCEPTION 'FAIL biologist: validated the vaccination calendar';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS biologist: validates the catalogue of their laboratory only';
END $$;

ROLLBACK;
