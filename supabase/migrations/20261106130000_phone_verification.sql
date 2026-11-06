-- P1 (docs/PLAN-PERFECTIONNEMENT.md, S10): patient records were linked to a
-- new account by phone number, at sign-up and on every visit of the patient
-- portal, without any proof that the number belonged to the account. Typing
-- someone else's number in one's profile was enough to receive their medical
-- records and appointments.
--
-- From now on a number is "verified" only after the code sent to it by SMS is
-- entered (server functions in src/lib/phone-verification.functions.ts), and
-- records are linked to that verified number only.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_verified text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz;
COMMENT ON COLUMN public.profiles.phone_verified IS
  'Number (E.164) whose SMS code the account entered; records are linked to it only.';

-- One pending code per account, hashed; server only (no policy).
CREATE TABLE IF NOT EXISTS public.phone_verification_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_verification_codes ENABLE ROW LEVEL SECURITY;

-- The guard of migration 20261106110000 now also keeps phone_verified and
-- phone_verified_at out of the user's reach.
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Service role and direct SQL have no auth.uid(): full control. Updates
  -- made by another trigger (start_trial_if_pro when a role is granted) run in
  -- the user's session but are the platform's own: allowed too.
  IF auth.uid() IS NULL OR pg_trigger_depth() > 1
     OR public.has_role(auth.uid(), 'platform_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.verification_status := 'unverified';
    NEW.verified_badge := false;
    NEW.verified_at := NULL;
    NEW.account_status := 'active';
    NEW.trial_started_at := NULL;
    NEW.trial_ends_at := NULL;
    NEW.phone_verified := NULL;
    NEW.phone_verified_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
     AND NEW.verification_status IS DISTINCT FROM 'pending' THEN
    NEW.verification_status := OLD.verification_status;
  END IF;
  NEW.verified_badge := OLD.verified_badge;
  NEW.verified_at := OLD.verified_at;
  NEW.account_status := OLD.account_status;
  NEW.trial_started_at := OLD.trial_started_at;
  NEW.trial_ends_at := OLD.trial_ends_at;
  NEW.phone_verified := OLD.phone_verified;
  NEW.phone_verified_at := OLD.phone_verified_at;
  RETURN NEW;
END;
$$;

-- Old helper linking records to any number given as an argument: unused (no
-- caller, execution revoked from users in 20260511103719), removed so that it
-- cannot come back into use.
DROP FUNCTION IF EXISTS public.link_patient_records_by_phone(uuid, text);
