-- Hardening of 11 Nov. 2026 (docs/PLAN-RENFORCEMENT.md, R7 and R8).
--
-- R7. Public booking (/book/<doctor>) inserts the appointment request from
-- the browser, without an account: nothing limited how many requests one
-- visitor could send, straight to the API, to fill a doctor's agenda with
-- false requests. Requests of visitors without an account are now counted:
-- per address (10 per hour, 30 per day) and per phone number for one doctor
-- (3 per day). Signed-in accounts and the server are not concerned.
--
-- R8. Promo codes: every active code was readable by anyone, account or not
-- (rule "Public reads active valid promo codes"), so the whole list could be
-- downloaded. A code is checked by the server (validatePromo), which needs
-- no public rule; owners and the platform admin keep reading their own.
-- Redemptions are written by the server only: the rule that let an account
-- insert its own (false statistics for the seller) goes too.

CREATE OR REPLACE FUNCTION public.throttle_public_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  _headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  _ip text;
  _phone text;
BEGIN
  -- Only a request of the API made without an account.
  IF auth.uid() IS NOT NULL OR coalesce(_claims ->> 'role', '') <> 'anon' THEN
    RETURN NEW;
  END IF;

  _ip := nullif(btrim(coalesce(_headers ->> 'cf-connecting-ip',
                               split_part(coalesce(_headers ->> 'x-forwarded-for', ''), ',', 1))), '');
  IF _ip IS NOT NULL THEN
    IF NOT public.hit_rate_limit('booking:ip:' || _ip, 3600, 10)
       OR NOT public.hit_rate_limit('booking:ip-day:' || _ip, 86400, 30) THEN
      RAISE EXCEPTION 'err_rate_limited' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  _phone := regexp_replace(coalesce(NEW.patient_phone, ''), '\D', '', 'g');
  IF _phone <> '' THEN
    IF NOT public.hit_rate_limit('booking:phone:' || NEW.doctor_id || ':' || md5(_phone), 86400, 3) THEN
      RAISE EXCEPTION 'err_rate_limited' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.throttle_public_booking() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_appointments_throttle_public ON public.appointments;
CREATE TRIGGER trg_appointments_throttle_public
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.throttle_public_booking();

DROP POLICY IF EXISTS "Public reads active valid promo codes" ON public.promo_codes;
DROP POLICY IF EXISTS "Service writes redemptions" ON public.promo_redemptions;
