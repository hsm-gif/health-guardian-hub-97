-- P1 / S9 (migration 20261106110000_profile_privileged_columns.sql): a user
-- cannot verify themselves, award themselves the badge, unfreeze their
-- account nor extend their trial; they may move their verification to
-- 'pending' and edit their ordinary fields; the service role and the
-- trial trigger keep control. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- On an empty base the first account created becomes platform admin (bootstrap
-- trigger), and an admin may edit these columns: create that account first.
INSERT INTO auth.users (id, email) VALUES ('f0000000-0000-4000-8000-0000000000ff', 'bootstrap-admin@guard.test');

INSERT INTO auth.users (id, email) VALUES
  ('e0000000-0000-4000-8000-0000000000d1', 'doc-unverified@guard.test');
INSERT INTO public.profiles (id, full_name, verification_status, account_status, trial_ends_at)
VALUES ('e0000000-0000-4000-8000-0000000000d1', 'Dr Essai', 'unverified', 'frozen', now() - interval '1 day')
ON CONFLICT (id) DO UPDATE SET verification_status = 'unverified', account_status = 'frozen',
  trial_ends_at = now() - interval '1 day', verified_badge = false;

-- ---------- The user on their own profile ----------
SELECT set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

UPDATE public.profiles
   SET verification_status = 'verified', verified_badge = true, verified_at = now(),
       account_status = 'active', trial_ends_at = now() + interval '10 years', full_name = 'Dr Essai Modifié'
 WHERE id = auth.uid();

DO $$
DECLARE p record;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id = auth.uid();
  IF p.verification_status <> 'unverified' OR p.verified_badge OR p.verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL user: verified themselves (%, badge %)', p.verification_status, p.verified_badge;
  END IF;
  IF p.account_status <> 'frozen' OR p.trial_ends_at > now() THEN
    RAISE EXCEPTION 'FAIL user: unfroze the account or extended the trial';
  END IF;
  IF p.full_name <> 'Dr Essai Modifié' THEN
    RAISE EXCEPTION 'FAIL user: ordinary field no longer editable';
  END IF;
  RAISE NOTICE 'PASS user: no self-verification, badge, unfreezing or trial extension; name editable';
END $$;

UPDATE public.profiles SET verification_status = 'pending' WHERE id = auth.uid();
DO $$ BEGIN
  IF (SELECT verification_status FROM public.profiles WHERE id = auth.uid()) <> 'pending' THEN
    RAISE EXCEPTION 'FAIL user: cannot submit their verification (pending)';
  END IF;
  RAISE NOTICE 'PASS user: moves their verification to pending';
END $$;

-- ---------- Trial trigger, fired in the user's session ----------
-- A role granted while the user's JWT is active: start_trial_if_pro updates
-- the profile from inside a trigger, which the guard lets through.
RESET ROLE;
INSERT INTO auth.users (id, email) VALUES ('e0000000-0000-4000-8000-0000000000d2', 'doc-new@guard.test');
INSERT INTO public.profiles (id, full_name) VALUES ('e0000000-0000-4000-8000-0000000000d2', 'Dr Nouveau')
ON CONFLICT (id) DO UPDATE SET trial_started_at = NULL, trial_ends_at = NULL, account_status = 'active';
SELECT set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
INSERT INTO public.user_roles (user_id, role) VALUES ('e0000000-0000-4000-8000-0000000000d2', 'doctor');
DO $$ BEGIN
  IF (SELECT trial_ends_at FROM public.profiles WHERE id = 'e0000000-0000-4000-8000-0000000000d2') IS NULL THEN
    RAISE EXCEPTION 'FAIL trial trigger: blocked by the guard';
  END IF;
  RAISE NOTICE 'PASS trial trigger: starts the trial of a new professional';
END $$;

-- ---------- Service role (no auth.uid) ----------
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
UPDATE public.profiles SET verification_status = 'verified', verified_badge = true
 WHERE id = 'e0000000-0000-4000-8000-0000000000d1';
DO $$ BEGIN
  IF (SELECT verification_status FROM public.profiles WHERE id = 'e0000000-0000-4000-8000-0000000000d1') <> 'verified' THEN
    RAISE EXCEPTION 'FAIL service role: cannot verify an account';
  END IF;
  RAISE NOTICE 'PASS service role: verifies an account';
END $$;

ROLLBACK;
