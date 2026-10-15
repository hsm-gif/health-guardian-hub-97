-- Notification preferences (migration 20261015180000_notification_preferences.sql):
-- a muted category is not delivered, platform notices always are, and
-- nobody edits someone else's preferences. LOCAL database, seeded accounts,
-- rolled-back transaction.
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true);

-- ---------- The patient mutes health notifications ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.notification_preferences (muted) VALUES (ARRAY['health']);
  BEGIN
    UPDATE public.notification_preferences SET muted = ARRAY['platform'];
    RAISE EXCEPTION 'FAIL patient: muted platform notices';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: mutes a category, cannot mute platform notices';
END $$;
RESET ROLE;

-- ---------- The doctor cannot read or change them ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.notification_preferences WHERE user_id = current_setting('t.pat')::uuid) THEN
    RAISE EXCEPTION 'FAIL doctor: reads the patient''s preferences';
  END IF;
  UPDATE public.notification_preferences SET muted = '{}' WHERE user_id = current_setting('t.pat')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL doctor: changed the patient''s preferences'; END IF;
  RAISE NOTICE 'PASS doctor: no access to another account''s preferences';
END $$;
RESET ROLE;

-- ---------- Delivery ----------
DO $$
DECLARE before int;
BEGIN
  before := (SELECT count(*) FROM public.notifications WHERE user_id = current_setting('t.pat')::uuid);
  INSERT INTO public.notifications (user_id, kind, title) VALUES
    (current_setting('t.pat')::uuid, 'lab_result', 'Résultat disponible'),
    (current_setting('t.pat')::uuid, 'warning', 'Nouvelle connexion'),
    (current_setting('t.doc')::uuid, 'lab_result', 'Résultat disponible');
  IF (SELECT count(*) FROM public.notifications WHERE user_id = current_setting('t.pat')::uuid) <> before + 1 THEN
    RAISE EXCEPTION 'FAIL delivery: muted category delivered or platform notice dropped';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = current_setting('t.doc')::uuid AND kind = 'lab_result') THEN
    RAISE EXCEPTION 'FAIL delivery: another user''s preference applied to the doctor';
  END IF;
  RAISE NOTICE 'PASS delivery: muted category dropped, platform notice kept, other users unaffected';
END $$;

ROLLBACK;
