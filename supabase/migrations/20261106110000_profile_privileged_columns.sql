-- P1 (docs/PLAN-PERFECTIONNEMENT.md, S9): the "Users update own profile"
-- policy let anyone change every column of their own profile from the
-- browser, including verification_status, verified_badge, account_status and
-- the trial dates (a doctor or pharmacist could declare themselves verified,
-- a frozen account unfreeze itself, a trial last ten years).
--
-- From now on these columns only change through the service role (server
-- functions, scheduled jobs) or a platform admin. A user may still move their
-- own verification to 'pending' after sending their documents. Silent
-- restore rather than an error: forms that send back the loaded profile keep
-- working.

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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_columns();
