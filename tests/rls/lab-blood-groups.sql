-- Laboratory L6 (migration 20261016190000_lab_blood_groups.sql): blood group
-- determinations and cards. Self-contained, rolled back. Run: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('d1000000-0000-4000-8000-0000000000a1', 'bg-tech@lab.test'),
  ('d1000000-0000-4000-8000-0000000000a2', 'bg-bio@lab.test'),
  ('d1000000-0000-4000-8000-0000000000b1', 'bg-other-lab@lab.test'),
  ('d1000000-0000-4000-8000-0000000000d1', 'bg-doctor@lab.test'),
  ('d1000000-0000-4000-8000-0000000000e1', 'bg-patient@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('d1000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('d1000000-0000-4000-8000-0000000000a2', 'lab_biologist'),
  ('d1000000-0000-4000-8000-0000000000b1', 'lab_biologist'),
  ('d1000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('d1000000-0000-4000-8000-0000000000e1', 'patient');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('d2000000-0000-4000-8000-00000000000a', 'bg-labo-a', 'd1000000-0000-4000-8000-0000000000a2', 'Labo A'),
  ('d2000000-0000-4000-8000-00000000000b', 'bg-labo-b', 'd1000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.clinic_members (clinic_id, user_id, role) VALUES
  ('d2000000-0000-4000-8000-00000000000a', 'd1000000-0000-4000-8000-0000000000a1', 'staff');
INSERT INTO public.patients (id, doctor_id, user_id, full_name, date_of_birth, gender) VALUES
  ('d3000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-0000000000d1',
   'd1000000-0000-4000-8000-0000000000e1', 'Amina Benali', '1985-04-12', 'female');
INSERT INTO public.lab_samples (id, sample_code, patient_id, patient_name, test_type, technician_id, clinic_id) VALUES
  ('d4000000-0000-4000-8000-000000000001', 'BG-SMP-1', 'd3000000-0000-4000-8000-000000000001', 'Amina Benali', 'Immuno',
   'd1000000-0000-4000-8000-0000000000a1', 'd2000000-0000-4000-8000-00000000000a'),
  ('d4000000-0000-4000-8000-000000000002', 'BG-SMP-2', 'd3000000-0000-4000-8000-000000000001', 'Amina Benali', 'Immuno',
   'd1000000-0000-4000-8000-0000000000a1', 'd2000000-0000-4000-8000-00000000000a');

-- ---------- Technician: records, cannot validate ----------
SELECT set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_blood_group_determinations (clinic_id, patient_id, sample_id, abo, rhd, technique)
    VALUES ('d2000000-0000-4000-8000-00000000000a', 'd3000000-0000-4000-8000-000000000001',
            'd4000000-0000-4000-8000-000000000001', 'A', 'pos', 'manual_card');
    RAISE EXCEPTION 'FAIL manual technique accepted without a second reader';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO public.lab_blood_group_determinations
    (id, clinic_id, patient_id, sample_id, abo, rhd, rh_c_upper, rh_c, rh_e_upper, rh_e, kel1, antibody_screen, technique, second_reader_name)
  VALUES ('d5000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-00000000000a', 'd3000000-0000-4000-8000-000000000001',
          'd4000000-0000-4000-8000-000000000001', 'A', 'pos', 'pos', 'pos', 'neg', 'pos', 'neg', 'neg', 'manual_card', 'S. Haddad');
  BEGIN
    PERFORM public.validate_blood_group_determination('d5000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'FAIL a technician validated a determination';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_blood_group_cards (card_number, clinic_id, patient_id, status, determination_ids, abo, rhd, patient_name, issued_by)
    VALUES ('BG-FAKE', 'd2000000-0000-4000-8000-00000000000a', 'd3000000-0000-4000-8000-000000000001', 'definitive',
            ARRAY['d5000000-0000-4000-8000-000000000001']::uuid[], 'O', 'neg', 'X', auth.uid());
    RAISE EXCEPTION 'FAIL a card was written directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS technician: records with two readers, cannot validate nor write a card';
END $$;

-- ---------- Biologist: validates, issues provisional then definitive ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE c1 uuid; c2 uuid; BEGIN
  PERFORM public.validate_blood_group_determination('d5000000-0000-4000-8000-000000000001');
  c1 := public.issue_blood_group_card('d3000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-00000000000a');
  IF (SELECT status FROM public.lab_blood_group_cards WHERE id = c1) <> 'provisional' THEN
    RAISE EXCEPTION 'FAIL one determination should give a provisional card';
  END IF;
  INSERT INTO public.lab_blood_group_determinations (id, clinic_id, patient_id, sample_id, abo, rhd, technique, performed_by)
  VALUES ('d5000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-00000000000a', 'd3000000-0000-4000-8000-000000000001',
          'd4000000-0000-4000-8000-000000000002', 'A', 'pos', 'automated', auth.uid());
  PERFORM public.validate_blood_group_determination('d5000000-0000-4000-8000-000000000002');
  c2 := public.issue_blood_group_card('d3000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-00000000000a');
  IF (SELECT status FROM public.lab_blood_group_cards WHERE id = c2) <> 'definitive'
     OR (SELECT rh_c_upper FROM public.lab_blood_group_cards WHERE id = c2) <> 'pos' THEN
    RAISE EXCEPTION 'FAIL two concordant determinations on two samples should give a definitive card with the phenotype';
  END IF;
  RAISE NOTICE 'PASS biologist: provisional with one determination, definitive with two on distinct samples';
END $$;

DO $$ BEGIN
  INSERT INTO public.lab_blood_group_determinations (id, clinic_id, patient_id, sample_id, abo, rhd, technique, performed_by)
  VALUES ('d5000000-0000-4000-8000-000000000003', 'd2000000-0000-4000-8000-00000000000a', 'd3000000-0000-4000-8000-000000000001',
          'd4000000-0000-4000-8000-000000000002', 'B', 'pos', 'automated', auth.uid());
  PERFORM public.validate_blood_group_determination('d5000000-0000-4000-8000-000000000003');
  BEGIN
    PERFORM public.issue_blood_group_card('d3000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-00000000000a');
    RAISE EXCEPTION 'FAIL a card was issued despite a discordant determination';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.cancel_blood_group_determination('d5000000-0000-4000-8000-000000000003', 'Erreur d''identification du tube');
  RAISE NOTICE 'PASS discordance blocks the card; cancelling the wrong determination is traced';
END $$;

-- ---------- Another lab sees nothing ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_blood_group_determinations) <> 0 OR (SELECT count(*) FROM public.lab_blood_group_cards) <> 0 THEN
    RAISE EXCEPTION 'FAIL another lab sees blood groups';
  END IF;
  BEGIN
    PERFORM public.issue_blood_group_card('d3000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-00000000000a');
    RAISE EXCEPTION 'FAIL a biologist of another lab issued a card';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS another lab: sees and issues nothing';
END $$;

-- ---------- Patient and treating doctor ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_blood_group_cards) <> 2 THEN
    RAISE EXCEPTION 'FAIL patient: expected their 2 cards, sees %', (SELECT count(*) FROM public.lab_blood_group_cards);
  END IF;
  IF EXISTS (SELECT 1 FROM public.lab_blood_group_determinations WHERE status <> 'validated') THEN
    RAISE EXCEPTION 'FAIL patient: sees a draft or cancelled determination';
  END IF;
  RAISE NOTICE 'PASS patient: reads their cards and validated determinations only';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_blood_group_cards) <> 2 THEN
    RAISE EXCEPTION 'FAIL treating doctor: cannot read the cards of their patient';
  END IF;
  RAISE NOTICE 'PASS treating doctor: reads the cards of their patient';
END $$;

ROLLBACK;
