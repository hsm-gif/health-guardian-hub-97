-- P2 / S6 (migration 20261107110000_definer_functions_server_only.sql):
-- SECURITY DEFINER functions that check neither the caller nor their role
-- are reserved to the server. A signed-in account can no longer read the
-- platform's diagnoses by age and sex, look up an account by e-mail nor run
-- maintenance jobs; the server (service role) still can.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('f5000000-0000-4000-8000-0000000000ad', 'admin@definer.test'),
  ('f5000000-0000-4000-8000-0000000000b1', 'patient@definer.test');

SELECT set_config('request.jwt.claims', '{"sub":"f5000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  calls text[] := ARRAY[
    'SELECT * FROM public.epi_diagnoses_by_demographic(now() - interval ''1 day'', now())',
    'SELECT * FROM public.epi_top_medications(now() - interval ''1 day'', now(), 5)',
    'SELECT * FROM public.epi_seasonal_trend(gen_random_uuid(), 4)',
    'SELECT * FROM public.epi_treatment_failure(14)',
    'SELECT public.epi_detect_anomalies()',
    'SELECT public.find_user_id_by_email(''admin@definer.test'')',
    'SELECT public.refresh_trending_posts()',
    'SELECT public.recompute_inventory_quantity(gen_random_uuid())',
    'SELECT public.compute_waitlist_priority(gen_random_uuid())'];
  c text;
BEGIN
  FOREACH c IN ARRAY calls LOOP
    BEGIN
      EXECUTE c;
      RAISE EXCEPTION 'FAIL signed-in account: % is allowed', c;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
  RAISE NOTICE 'PASS signed-in account: no epidemiology, no account lookup by e-mail, no maintenance job';
END $$;

RESET ROLE;
SET LOCAL ROLE service_role;
DO $$ BEGIN
  PERFORM * FROM public.epi_diagnoses_by_demographic(now() - interval '1 day', now());
  IF public.find_user_id_by_email('admin@definer.test') IS DISTINCT FROM 'f5000000-0000-4000-8000-0000000000ad' THEN
    RAISE EXCEPTION 'FAIL server: account lookup by e-mail broken';
  END IF;
  RAISE NOTICE 'PASS server: epidemiology and account lookup still available';
END $$;

ROLLBACK;
