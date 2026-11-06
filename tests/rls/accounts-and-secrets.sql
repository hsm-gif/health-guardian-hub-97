-- P2 / S6 lot 2 (docs/PLAN-PERFECTIONNEMENT.md): identity verifications,
-- CPS cards, API keys, audit log, payment provider secrets, consents and
-- lab result access tokens. Each account sees its own rows; the platform
-- admin reviews verifications and manages payment secrets; nobody can
-- approve their own verification nor forge its analysis (migration
-- 20261107120000_verification_review_columns.sql).
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('f6000000-0000-4000-8000-0000000000ad', 'admin@accounts.test'),
  ('f6000000-0000-4000-8000-0000000000d1', 'doctor@accounts.test'),
  ('f6000000-0000-4000-8000-0000000000d2', 'other@accounts.test'),
  ('f6000000-0000-4000-8000-0000000000c1', 'labtech@accounts.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('f6000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('f6000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('f6000000-0000-4000-8000-0000000000d2', 'doctor'),
  ('f6000000-0000-4000-8000-0000000000c1', 'lab_technician')
ON CONFLICT DO NOTHING;

INSERT INTO public.payment_providers (code, label) VALUES ('rls_test_provider', 'Test RLS')
ON CONFLICT (code) DO NOTHING;
INSERT INTO public.payment_provider_secrets (provider_code, key_name, value_encrypted)
VALUES ('rls_test_provider', 'api_key', 'chiffré');
INSERT INTO public.api_keys (owner_user_id, name, key_prefix, key_hash) VALUES
  ('f6000000-0000-4000-8000-0000000000d1', 'Clé RLS', 'rls_', 'hash-rls');
INSERT INTO public.audit_log (user_id, action) VALUES
  ('f6000000-0000-4000-8000-0000000000d1', 'rls_test_action');
INSERT INTO public.user_consents (user_id, purpose, granted) VALUES
  ('f6000000-0000-4000-8000-0000000000d1', 'research', true);

-- ---------- The doctor on their own verification ----------
SELECT set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

INSERT INTO public.identity_verifications (id, user_id, role_at_submission, id_document_type, status,
  ai_recommendation, face_match_score, ordre_match_status, reviewed_at)
VALUES ('f7000000-0000-4000-8000-000000000001', auth.uid(), 'doctor', 'cni', 'approved',
  'approve', 0.99, 'matched', now());
INSERT INTO public.cps_credentials (id, user_id, rpps, cps_serial, status, verified_at)
VALUES ('f7000000-0000-4000-8000-000000000002', auth.uid(), '10001', 'SERIAL-RLS', 'verified', now());

DO $$
DECLARE v record; c record;
BEGIN
  SELECT * INTO v FROM public.identity_verifications WHERE id = 'f7000000-0000-4000-8000-000000000001';
  IF v.status <> 'pending' OR v.ai_recommendation IS NOT NULL OR v.face_match_score IS NOT NULL
     OR v.ordre_match_status IS NOT NULL OR v.reviewed_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL doctor: submitted a verification already approved or analysed (%, %)',
      v.status, v.ai_recommendation;
  END IF;
  SELECT * INTO c FROM public.cps_credentials WHERE id = 'f7000000-0000-4000-8000-000000000002';
  IF c.status <> 'pending' OR c.verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL doctor: registered a CPS card already verified';
  END IF;

  UPDATE public.identity_verifications
     SET status = 'approved', ai_recommendation = 'approve', face_match_score = 0.99,
         id_document_front_path = 'verification-docs/new-front.jpg'
   WHERE id = 'f7000000-0000-4000-8000-000000000001';
  SELECT * INTO v FROM public.identity_verifications WHERE id = 'f7000000-0000-4000-8000-000000000001';
  IF v.status <> 'pending' OR v.ai_recommendation IS NOT NULL OR v.face_match_score IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL doctor: approved their own verification or forged its analysis';
  END IF;
  IF v.id_document_front_path IS DISTINCT FROM 'verification-docs/new-front.jpg' THEN
    RAISE EXCEPTION 'FAIL doctor: can no longer replace their documents';
  END IF;
  RAISE NOTICE 'PASS doctor: submits and completes their verification, cannot approve it nor forge its analysis or a CPS status';
END $$;

-- Their own rows: keys, audit entries, consents; never the payment secrets.
DO $$ BEGIN
  IF (SELECT count(*) FROM public.api_keys WHERE key_prefix = 'rls_') <> 1
     OR (SELECT count(*) FROM public.audit_log WHERE action = 'rls_test_action') <> 1
     OR (SELECT count(*) FROM public.user_consents WHERE user_id = auth.uid()) <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: does not see their own keys, audit entries or consents';
  END IF;
  IF (SELECT count(*) FROM public.payment_provider_secrets WHERE provider_code = 'rls_test_provider') <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: reads payment provider secrets';
  END IF;
  RAISE NOTICE 'PASS doctor: own keys, audit entries and consents; no payment secret';
END $$;

-- ---------- Another doctor ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.identity_verifications WHERE id = 'f7000000-0000-4000-8000-000000000001') <> 0
     OR (SELECT count(*) FROM public.cps_credentials WHERE id = 'f7000000-0000-4000-8000-000000000002') <> 0
     OR (SELECT count(*) FROM public.api_keys WHERE key_prefix = 'rls_') <> 0
     OR (SELECT count(*) FROM public.audit_log WHERE action = 'rls_test_action') <> 0
     OR (SELECT count(*) FROM public.user_consents WHERE user_id = 'f6000000-0000-4000-8000-0000000000d1') <> 0
     OR (SELECT count(*) FROM public.payment_provider_secrets WHERE provider_code = 'rls_test_provider') <> 0
     OR (SELECT count(*) FROM public.lab_result_access) <> 0 THEN
    RAISE EXCEPTION 'FAIL other doctor: sees the verification, CPS, keys, audit, consents or secrets of someone else';
  END IF;
  UPDATE public.identity_verifications SET status = 'rejected' WHERE id = 'f7000000-0000-4000-8000-000000000001';
  RAISE NOTICE 'PASS other doctor: nothing of another account, no result access token';
END $$;

-- ---------- Platform admin: reviews ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT status FROM public.identity_verifications WHERE id = 'f7000000-0000-4000-8000-000000000001') <> 'pending' THEN
    RAISE EXCEPTION 'FAIL other doctor: changed the verification of someone else';
  END IF;
  UPDATE public.identity_verifications SET status = 'approved', reviewer_id = auth.uid(), reviewed_at = now()
   WHERE id = 'f7000000-0000-4000-8000-000000000001';
  UPDATE public.cps_credentials SET status = 'verified', verified_by = auth.uid(), verified_at = now()
   WHERE id = 'f7000000-0000-4000-8000-000000000002';
  IF (SELECT status FROM public.identity_verifications WHERE id = 'f7000000-0000-4000-8000-000000000001') <> 'approved'
     OR (SELECT status FROM public.cps_credentials WHERE id = 'f7000000-0000-4000-8000-000000000002') <> 'verified' THEN
    RAISE EXCEPTION 'FAIL admin: cannot approve a verification or a CPS card';
  END IF;
  IF (SELECT count(*) FROM public.payment_provider_secrets WHERE provider_code = 'rls_test_provider') <> 1 THEN
    RAISE EXCEPTION 'FAIL admin: cannot manage payment provider secrets';
  END IF;
  RAISE NOTICE 'PASS admin: approves verifications and CPS cards, manages payment secrets';
END $$;

-- ---------- The doctor after approval: cannot reopen it as approved forever ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  UPDATE public.cps_credentials SET cps_serial = 'AUTRE' WHERE id = 'f7000000-0000-4000-8000-000000000002';
  IF (SELECT cps_serial FROM public.cps_credentials WHERE id = 'f7000000-0000-4000-8000-000000000002') <> 'SERIAL-RLS' THEN
    RAISE EXCEPTION 'FAIL doctor: changed a CPS card once verified';
  END IF;
  RAISE NOTICE 'PASS doctor: a verified CPS card can no longer be changed by its owner';
END $$;

ROLLBACK;
