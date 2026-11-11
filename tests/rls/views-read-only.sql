-- Hardening of 11 Nov. 2026 (migration 20261111100000_views_read_only.sql).
-- A view of the public schema is never writable by the API roles: a
-- "security_invoker = false" view writes with its owner's rights, without
-- the row level security of the tables. And a visitor without an account
-- only sees professional profiles.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('fa000000-0000-4000-8000-0000000000ad', 'admin@views.test'),
  ('fa000000-0000-4000-8000-0000000000d1', 'doctor@views.test'),
  ('fa000000-0000-4000-8000-0000000000b1', 'patient@views.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('fa000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('fa000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('fa000000-0000-4000-8000-0000000000b1', 'patient')
ON CONFLICT DO NOTHING;
UPDATE public.profiles SET full_name = 'Dr View', verified_badge = false
WHERE id = 'fa000000-0000-4000-8000-0000000000d1';
UPDATE public.profiles SET full_name = 'Patient View' WHERE id = 'fa000000-0000-4000-8000-0000000000b1';

-- ---------- Catalogue: no view writable through the API ----------
DO $$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(format('%s (%s: %s)', c.relname, r.rolname, p.priv), ', ')
  INTO bad
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN (SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) r
  CROSS JOIN unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p(priv)
  WHERE n.nspname = 'public'
    AND c.relkind IN ('v', 'm')
    AND has_table_privilege(r.rolname, c.oid, p.priv);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL views writable through the API: % (add a REVOKE in the migration of the view)', bad;
  END IF;
  RAISE NOTICE 'PASS catalogue: no view of the public schema is writable by anon or authenticated';
END $$;

-- ---------- Visitor without an account ----------
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;

DO $$
DECLARE
  stmts text[] := ARRAY[
    'UPDATE public.public_profiles SET verified_badge = true WHERE id = ''fa000000-0000-4000-8000-0000000000d1''',
    'UPDATE public.public_profiles SET full_name = ''x'' WHERE id = ''fa000000-0000-4000-8000-0000000000b1''',
    'DELETE FROM public.public_profiles WHERE id = ''fa000000-0000-4000-8000-0000000000b1''',
    'INSERT INTO public.public_profiles (id, full_name) VALUES (gen_random_uuid(), ''x'')',
    'UPDATE public.waiting_room_queue_public SET status = ''served''',
    'DELETE FROM public.waiting_room_queue_public',
    'SELECT * FROM public.lab_patients',
    'SELECT * FROM public.staff_prescriptions',
    'SELECT * FROM public.my_dispensations'];
  s text;
BEGIN
  FOREACH s IN ARRAY stmts LOOP
    BEGIN
      EXECUTE s;
      RAISE EXCEPTION 'FAIL visitor: "%" is accepted', s;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
  RAISE NOTICE 'PASS visitor: no write through a view, no read of the reserved views';

  IF NOT EXISTS (SELECT 1 FROM public.public_profiles WHERE id = 'fa000000-0000-4000-8000-0000000000d1') THEN
    RAISE EXCEPTION 'FAIL visitor: the public profile of the doctor is no longer readable';
  END IF;
  IF EXISTS (SELECT 1 FROM public.public_profiles WHERE id = 'fa000000-0000-4000-8000-0000000000b1') THEN
    RAISE EXCEPTION 'FAIL visitor: the profile of a patient is readable';
  END IF;
  PERFORM 1 FROM public.waiting_room_queue_public LIMIT 1;
  RAISE NOTICE 'PASS visitor: professional profiles and waiting room readable, patients invisible';
END $$;

-- ---------- Signed-in account (patient) ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  stmts text[] := ARRAY[
    'UPDATE public.public_profiles SET verified_badge = true WHERE id = auth.uid()',
    'UPDATE public.public_profiles SET full_name = ''x'' WHERE id = ''fa000000-0000-4000-8000-0000000000d1''',
    'DELETE FROM public.public_profiles WHERE id = ''fa000000-0000-4000-8000-0000000000d1''',
    'UPDATE public.lab_patients SET full_name = ''x''',
    'DELETE FROM public.lab_patients',
    'UPDATE public.waiting_room_queue_public SET status = ''served'''];
  s text;
  n int;
BEGIN
  FOREACH s IN ARRAY stmts LOOP
    BEGIN
      EXECUTE s;
      RAISE EXCEPTION 'FAIL signed-in account: "%" is accepted', s;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
  RAISE NOTICE 'PASS signed-in account: no write through a view';

  SELECT count(*) INTO n FROM public.public_profiles
  WHERE id IN ('fa000000-0000-4000-8000-0000000000d1', 'fa000000-0000-4000-8000-0000000000b1');
  IF n <> 2 THEN
    RAISE EXCEPTION 'FAIL signed-in account: % profile(s) readable out of 2 (names of authors and correspondents)', n;
  END IF;
  RAISE NOTICE 'PASS signed-in account: the names of other accounts stay readable';
END $$;

-- The badge did not move.
RESET ROLE;
DO $$ BEGIN
  IF (SELECT verified_badge FROM public.profiles WHERE id = 'fa000000-0000-4000-8000-0000000000d1') THEN
    RAISE EXCEPTION 'FAIL the "verified" badge was set through a view';
  END IF;
  RAISE NOTICE 'PASS profiles unchanged';
END $$;

ROLLBACK;
