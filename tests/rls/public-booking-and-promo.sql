-- Hardening of 11 Nov. 2026 (migration
-- 20261111120000_booking_throttle_promo_private.sql): appointment requests
-- of visitors without an account are limited per address and per phone
-- number; promo codes are not listable and redemptions are written by the
-- server only.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('fb000000-0000-4000-8000-0000000000ad', 'admin@booking.test'),
  ('fb000000-0000-4000-8000-0000000000d1', 'doctor@booking.test'),
  ('fb000000-0000-4000-8000-0000000000b1', 'patient@booking.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('fb000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('fb000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('fb000000-0000-4000-8000-0000000000b1', 'patient')
ON CONFLICT DO NOTHING;
INSERT INTO public.promo_codes (id, code, discount_type, discount_value, owner_id) VALUES
  ('fb100000-0000-4000-8000-000000000001', 'RLS-SECRET-10', 'percent', 10, 'fb000000-0000-4000-8000-0000000000ad');

-- ---------- Visitor without an account ----------
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT set_config('request.headers', '{"x-forwarded-for":"203.0.113.77, 10.0.0.1"}', true);
SET LOCAL ROLE anon;

DO $$
DECLARE
  i int;
BEGIN
  -- Same phone, same doctor: three requests a day, not four.
  FOR i IN 1..3 LOOP
    INSERT INTO public.appointments (doctor_id, patient_name, patient_phone, requested_at, status, service_type)
    VALUES ('fb000000-0000-4000-8000-0000000000d1', 'Visiteur', '0661 00 00 01',
            date_trunc('day', now()) + make_interval(days => 30 + i, hours => 9), 'pending', 'home_visit');
  END LOOP;
  BEGIN
    INSERT INTO public.appointments (doctor_id, patient_name, patient_phone, requested_at, status, service_type)
    VALUES ('fb000000-0000-4000-8000-0000000000d1', 'Visiteur', '0661000001',
            date_trunc('day', now()) + make_interval(days => 40, hours => 9), 'pending', 'home_visit');
    RAISE EXCEPTION 'FAIL visitor: a fourth request with the same phone number is accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'err_rate_limited' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS visitor: three requests per phone number and doctor a day';

  -- Other phone numbers from the same address: ten requests an hour in all.
  FOR i IN 4..10 LOOP
    INSERT INTO public.appointments (doctor_id, patient_name, patient_phone, requested_at, status, service_type)
    VALUES ('fb000000-0000-4000-8000-0000000000d1', 'Visiteur', '06610001' || lpad(i::text, 2, '0'),
            date_trunc('day', now()) + make_interval(days => 50 + i, hours => 9), 'pending', 'home_visit');
  END LOOP;
  BEGIN
    INSERT INTO public.appointments (doctor_id, patient_name, patient_phone, requested_at, status, service_type)
    VALUES ('fb000000-0000-4000-8000-0000000000d1', 'Visiteur', '0661999999',
            date_trunc('day', now()) + make_interval(days => 70, hours => 9), 'pending', 'home_visit');
    RAISE EXCEPTION 'FAIL visitor: an eleventh request from the same address is accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'err_rate_limited' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS visitor: ten requests per address an hour';

  IF EXISTS (SELECT 1 FROM public.promo_codes) THEN
    RAISE EXCEPTION 'FAIL visitor: promo codes are listable';
  END IF;
  RAISE NOTICE 'PASS visitor: promo codes are not listable';
END $$;

-- ---------- Signed-in patient: not throttled, no promo list, no false redemption ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fb000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  i int;
BEGIN
  FOR i IN 1..4 LOOP
    INSERT INTO public.appointments (doctor_id, patient_name, patient_phone, requested_at, status, service_type)
    VALUES ('fb000000-0000-4000-8000-0000000000d1', 'Patient', '0661000001',
            date_trunc('day', now()) + make_interval(days => 80 + i, hours => 9), 'pending', 'home_visit');
  END LOOP;
  RAISE NOTICE 'PASS signed-in account: booking is not limited by the visitor counters';

  IF EXISTS (SELECT 1 FROM public.promo_codes) THEN
    RAISE EXCEPTION 'FAIL signed-in account: promo codes of others are listable';
  END IF;
  BEGIN
    INSERT INTO public.promo_redemptions (promo_code_id, user_id, order_id, order_kind, discount_cents)
    VALUES ('fb100000-0000-4000-8000-000000000001', auth.uid(), gen_random_uuid(), 'storefront', 100);
    RAISE EXCEPTION 'FAIL signed-in account: a redemption can be inserted from the browser';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS signed-in account: no promo list, no redemption written from the browser';
END $$;

-- ---------- Owner of the code ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fb000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.promo_codes WHERE code = 'RLS-SECRET-10') THEN
    RAISE EXCEPTION 'FAIL owner: own promo code no longer readable';
  END IF;
  RAISE NOTICE 'PASS owner: reads their own promo codes';
END $$;

ROLLBACK;
