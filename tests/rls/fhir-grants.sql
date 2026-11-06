-- P1 / S2 (migration 20261106100000_fhir_patient_grants.sql): only the
-- patient gives, reads and withdraws a FHIR consent; neither another patient,
-- the doctor nor the platform admin can read or forge one. Self-contained:
-- creates its own accounts and partner inside a transaction that is rolled
-- back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('f0000000-0000-4000-8000-0000000000a1', 'patient-a@fhir.test'),
  ('f0000000-0000-4000-8000-0000000000a2', 'patient-b@fhir.test'),
  ('f0000000-0000-4000-8000-0000000000d1', 'doctor@fhir.test'),
  ('f0000000-0000-4000-8000-0000000000e1', 'admin@fhir.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('f0000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('f0000000-0000-4000-8000-0000000000e1', 'platform_admin');
INSERT INTO public.fhir_partners (id, name, api_key_hash, api_key_prefix, scopes) VALUES
  ('f0000000-0000-4000-8000-0000000000f1', 'Partenaire RLS', 'hash-fhir-rls', 'fhir_rls',
   ARRAY['Patient.read', 'Encounter.read']);

-- ---------- Patient A: grants, sees the partner name, narrows, withdraws ----------
SELECT set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.list_fhir_partners_for_consent() WHERE name = 'Partenaire RLS') THEN
    RAISE EXCEPTION 'FAIL patient: active partner not listed for consent';
  END IF;
  INSERT INTO public.fhir_patient_grants (patient_user_id, partner_id, scopes)
  VALUES (auth.uid(), 'f0000000-0000-4000-8000-0000000000f1', ARRAY['Patient.read', 'Encounter.read']);
  UPDATE public.fhir_patient_grants SET revoked_at = now() WHERE partner_id = 'f0000000-0000-4000-8000-0000000000f1';
  IF (SELECT count(*) FROM public.fhir_patient_grants WHERE revoked_at IS NOT NULL) <> 1 THEN
    RAISE EXCEPTION 'FAIL patient: cannot withdraw own consent';
  END IF;
  UPDATE public.fhir_patient_grants SET revoked_at = NULL;
  RAISE NOTICE 'PASS patient: lists partners, grants, withdraws and grants again';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.fhir_patient_grants (patient_user_id, partner_id)
    VALUES ('f0000000-0000-4000-8000-0000000000a2', 'f0000000-0000-4000-8000-0000000000f1');
    RAISE EXCEPTION 'FAIL patient A: granted in the name of patient B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.fhir_patient_grants SET scopes = ARRAY['Encounter.read'];
    RAISE EXCEPTION 'FAIL patient: consent without Patient.read accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS patient A: cannot consent for someone else, Patient.read always kept';
END $$;

-- ---------- Patient B, doctor, platform admin: nothing visible, nothing writable ----------
DO $$
DECLARE who text;
BEGIN
  FOREACH who IN ARRAY ARRAY['f0000000-0000-4000-8000-0000000000a2', 'f0000000-0000-4000-8000-0000000000d1',
                             'f0000000-0000-4000-8000-0000000000e1'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
    IF (SELECT count(*) FROM public.fhir_patient_grants) <> 0 THEN
      RAISE EXCEPTION 'FAIL %: reads the consent of patient A', who;
    END IF;
    UPDATE public.fhir_patient_grants SET revoked_at = now();
    DELETE FROM public.fhir_patient_grants;
  END LOOP;
  PERFORM set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
  IF (SELECT count(*) FROM public.fhir_patient_grants WHERE revoked_at IS NULL) <> 1 THEN
    RAISE EXCEPTION 'FAIL others: changed or removed the consent of patient A';
  END IF;
  RAISE NOTICE 'PASS other patient, doctor, admin: no read, no change of the consent';
END $$;

-- ---------- Anonymous: the partner list is not public ----------
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM public.list_fhir_partners_for_consent();
    RAISE EXCEPTION 'FAIL anon: lists the FHIR partners';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS anon: no access to the partner list';
END $$;

ROLLBACK;
