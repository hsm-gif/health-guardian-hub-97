-- P3 / E1 (migration 20261107150000_error_events_platform_health.sql): the
-- error reports and the platform health are for the platform admin only, and
-- the health summary carries counts and dates, never a patient.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('fc000000-0000-4000-8000-0000000000ad', 'admin@monitoring.test'),
  ('fc000000-0000-4000-8000-0000000000d1', 'doctor@monitoring.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('fc000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('fc000000-0000-4000-8000-0000000000d1', 'doctor')
ON CONFLICT DO NOTHING;
INSERT INTO public.error_events (source, route, message, fingerprint) VALUES
  ('server', '/patients/:id', 'TypeError: test RLS', 'server|/patients/:id|TypeError: test RLS');

-- ---------- A doctor ----------
SELECT set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.error_events WHERE message = 'TypeError: test RLS') <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor: reads the error reports';
  END IF;
  BEGIN
    INSERT INTO public.error_events (source, message, fingerprint) VALUES ('client', 'fake', 'x');
    RAISE EXCEPTION 'FAIL doctor: writes an error report directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.platform_health();
    RAISE EXCEPTION 'FAIL doctor: reads the platform health';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor: no error report, no platform health';
END $$;

-- ---------- The platform admin ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fc000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE h jsonb;
BEGIN
  IF (SELECT count(*) FROM public.error_events WHERE message = 'TypeError: test RLS') <> 1 THEN
    RAISE EXCEPTION 'FAIL admin: does not read the error reports';
  END IF;
  h := public.platform_health();
  IF (h -> 'errors' ->> 'last_24h')::int < 1 OR h -> 'lab' IS NULL OR h -> 'sms' IS NULL THEN
    RAISE EXCEPTION 'FAIL admin: incomplete platform health %', h;
  END IF;
  -- Counts and dates only: no patient name, phone or record in the summary.
  IF h::text ~* '(full_name|patient_name|phone|diagnos|prescription)' THEN
    RAISE EXCEPTION 'FAIL admin: the platform health names patient data %', h;
  END IF;
  RAISE NOTICE 'PASS admin: reads the error reports and the platform health (counts only)';
END $$;

ROLLBACK;
