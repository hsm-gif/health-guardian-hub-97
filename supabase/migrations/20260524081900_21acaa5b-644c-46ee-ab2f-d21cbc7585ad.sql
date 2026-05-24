
-- Statut de compte
DO $$ BEGIN
  CREATE TYPE public.account_status_t AS ENUM ('trialing', 'active', 'frozen');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS account_status public.account_status_t NOT NULL DEFAULT 'active';

-- Pour les profils déjà pros existants, on les laisse 'active' (grandfathered).

-- Fonction qui démarre l'essai si l'utilisateur a un rôle pro
CREATE OR REPLACE FUNCTION public.start_trial_if_pro()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_pro boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = NEW.user_id
      AND role IN ('doctor', 'clinic_admin', 'lab_technician', 'supplier')
  ) INTO is_pro;

  IF is_pro THEN
    UPDATE public.profiles
       SET trial_started_at = COALESCE(trial_started_at, now()),
           trial_ends_at    = COALESCE(trial_ends_at, now() + interval '7 days'),
           account_status   = CASE
              WHEN account_status = 'active' AND trial_started_at IS NULL THEN 'trialing'::public.account_status_t
              ELSE account_status
            END
     WHERE id = NEW.user_id
       AND trial_started_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_start_trial_on_role ON public.user_roles;
CREATE TRIGGER trg_start_trial_on_role
AFTER INSERT ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.start_trial_if_pro();

-- Job de gel quotidien (à appeler par cron ou côté app) — fonction utilitaire
CREATE OR REPLACE FUNCTION public.freeze_expired_trials()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  UPDATE public.profiles
     SET account_status = 'frozen'
   WHERE account_status = 'trialing'
     AND trial_ends_at IS NOT NULL
     AND trial_ends_at < now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
