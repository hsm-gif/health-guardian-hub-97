-- Vaccination record and consultation templates (migration
-- 20261015170000_templates_vaccination.sql): same secrecy as the record,
-- private templates, reminders sent once. LOCAL database, seeded accounts,
-- rolled-back transaction.
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.sec', (SELECT id::text FROM auth.users WHERE email = 'secretaire@medilink.test'), true),
  set_config('t.admin', (SELECT id::text FROM auth.users WHERE email = 'admin@medilink.test'), true),
  set_config('t.pat', (SELECT id::text FROM auth.users WHERE email = 'patient@medilink.test'), true),
  set_config('t.patient_row', (SELECT p.id::text FROM public.patients p JOIN auth.users u ON u.id = p.user_id
                               WHERE u.email = 'patient@medilink.test' LIMIT 1), true);

-- A baby: the 2-month doses are due today.
UPDATE public.patients SET date_of_birth = (current_date - interval '2 months')::date
 WHERE id = current_setting('t.patient_row')::uuid;

-- ---------- Treating doctor records a dose and a template ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.vaccinations (patient_id, calendar_code, vaccine, administered_on)
  VALUES (current_setting('t.patient_row')::uuid, 'birth_bcg', 'BCG', current_date - 60);
  INSERT INTO public.consultation_templates (name, notes) VALUES ('Mon suivi', 'TA …');
  IF (SELECT count(*) FROM public.vaccine_calendar) < 19 THEN
    RAISE EXCEPTION 'FAIL doctor: national calendar not readable';
  END IF;
  RAISE NOTICE 'PASS doctor: records a dose and a private template, reads the calendar';
END $$;
RESET ROLE;

-- ---------- Others: no access ----------
DO $$
DECLARE who text;
BEGIN
  FOREACH who IN ARRAY ARRAY['t.doc2', 't.sec', 't.admin'] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', current_setting(who), 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    IF EXISTS (SELECT 1 FROM public.vaccinations WHERE patient_id = current_setting('t.patient_row')::uuid) THEN
      RAISE EXCEPTION 'FAIL %: reads the vaccination record', who;
    END IF;
    IF EXISTS (SELECT 1 FROM public.consultation_templates) THEN
      RAISE EXCEPTION 'FAIL %: reads another doctor''s templates', who;
    END IF;
    BEGIN
      INSERT INTO public.vaccinations (patient_id, vaccine, administered_on)
      VALUES (current_setting('t.patient_row')::uuid, 'X', current_date);
      RAISE EXCEPTION 'FAIL %: wrote in the vaccination record', who;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.send_vaccination_reminders();
      RAISE EXCEPTION 'FAIL %: triggered the reminders', who;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RESET ROLE;
  END LOOP;
  RAISE NOTICE 'PASS other doctor, secretary, admin: no read, no write, no reminders';
END $$;

-- ---------- The patient reads their own record ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.pat'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.vaccinations WHERE patient_id = current_setting('t.patient_row')::uuid) THEN
    RAISE EXCEPTION 'FAIL patient: cannot read own vaccinations';
  END IF;
  RAISE NOTICE 'PASS patient: reads own vaccinations';
END $$;
RESET ROLE;

-- ---------- Reminders: due doses only, once ----------
DO $$
DECLARE first int; second int;
BEGIN
  first := public.send_vaccination_reminders();
  second := public.send_vaccination_reminders();
  -- 2-month doses (hexavalent, pneumococcal, oral polio) are due; BCG is done.
  IF first < 3 OR second <> 0 THEN
    RAISE EXCEPTION 'FAIL reminders: % then % sent', first, second;
  END IF;
  IF EXISTS (SELECT 1 FROM public.vaccination_reminders
             WHERE patient_id = current_setting('t.patient_row')::uuid AND calendar_code = 'birth_bcg') THEN
    RAISE EXCEPTION 'FAIL reminders: reminder for a dose already given';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = current_setting('t.doc')::uuid AND kind = 'vaccination')
     OR NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = current_setting('t.pat')::uuid AND kind = 'vaccination') THEN
    RAISE EXCEPTION 'FAIL reminders: doctor or patient not notified';
  END IF;
  RAISE NOTICE 'PASS reminders: due doses only, doctor and patient notified once';
END $$;

ROLLBACK;
