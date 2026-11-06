-- P1 / S10 and S5 (migrations 20261106120000_rate_limits.sql and
-- 20261106130000_phone_verification.sql): a user cannot mark their own number
-- as verified, read the pending SMS codes nor use the rate counter; only the
-- server does. Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- On an empty base the first account created becomes platform admin (bootstrap
-- trigger), and an admin may edit these columns: create that account first.
INSERT INTO auth.users (id, email) VALUES ('f0000000-0000-4000-8000-0000000000ff', 'bootstrap-admin@guard.test');

INSERT INTO auth.users (id, email) VALUES ('d0000000-0000-4000-8000-0000000000a1', 'phone@verif.test');
INSERT INTO public.profiles (id, full_name, phone) VALUES ('d0000000-0000-4000-8000-0000000000a1', 'Essai', '0661998877')
ON CONFLICT (id) DO UPDATE SET phone = '0661998877', phone_verified = NULL, phone_verified_at = NULL;
INSERT INTO public.phone_verification_codes (user_id, phone, code_hash, expires_at)
VALUES ('d0000000-0000-4000-8000-0000000000a1', '+213661998877', 'hash', now() + interval '10 minutes');

SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

UPDATE public.profiles SET phone_verified = '+213661998877', phone_verified_at = now() WHERE id = auth.uid();
DO $$ BEGIN
  IF (SELECT phone_verified FROM public.profiles WHERE id = auth.uid()) IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL user: marked their own number as verified';
  END IF;
  IF (SELECT count(*) FROM public.phone_verification_codes) <> 0 THEN
    RAISE EXCEPTION 'FAIL user: reads the pending SMS codes';
  END IF;
  BEGIN
    PERFORM public.hit_rate_limit('x', 60, 1);
    RAISE EXCEPTION 'FAIL user: calls the rate counter';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS user: no self-verified number, no access to codes nor to the rate counter';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
DO $$ BEGIN
  IF NOT public.hit_rate_limit('test:rls', 60, 2) OR NOT public.hit_rate_limit('test:rls', 60, 2)
     OR public.hit_rate_limit('test:rls', 60, 2) THEN
    RAISE EXCEPTION 'FAIL rate counter: third hit of a limit of 2 not refused';
  END IF;
  UPDATE public.profiles SET phone_verified = '+213661998877' WHERE id = 'd0000000-0000-4000-8000-0000000000a1';
  IF (SELECT phone_verified FROM public.profiles WHERE id = 'd0000000-0000-4000-8000-0000000000a1') IS NULL THEN
    RAISE EXCEPTION 'FAIL service role: cannot record a verified number';
  END IF;
  RAISE NOTICE 'PASS server: counts hits (2 allowed, third refused) and records a verified number';
END $$;

ROLLBACK;
