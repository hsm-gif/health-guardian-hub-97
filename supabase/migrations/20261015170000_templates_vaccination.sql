-- É5 / 3.8 — Personal consultation templates and the vaccination record.
--
-- Vaccination calendar: Algerian mandatory calendar, arrêté of 3 July 2018
-- (JO n° 49 of 8 August 2018), completed by the arrêté of 28 April 2026 (oral
-- polio from 2 months, HPV at 11-13 years for pupils). Rows are data: a doctor
-- must validate them before going live, and they can be corrected without a
-- code change. Built-in consultation templates live in
-- src/lib/consultation-templates.ts.

-- 1. Personal consultation templates (one doctor, private).
CREATE TABLE IF NOT EXISTS public.consultation_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  symptoms text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consultation_templates_doctor ON public.consultation_templates(doctor_id);
ALTER TABLE public.consultation_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages own templates" ON public.consultation_templates FOR ALL TO authenticated
  USING (doctor_id = auth.uid()) WITH CHECK (doctor_id = auth.uid());

-- 2. National calendar: one row per dose.
CREATE TABLE IF NOT EXISTS public.vaccine_calendar (
  code text PRIMARY KEY,
  sort int NOT NULL,
  age_months int NOT NULL,
  vaccine text NOT NULL,
  name_fr text NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  -- Booster repeated every N months (adult dT), otherwise null.
  repeat_months int,
  source text NOT NULL
);
ALTER TABLE public.vaccine_calendar ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Calendar readable" ON public.vaccine_calendar FOR SELECT TO authenticated USING (true);

INSERT INTO public.vaccine_calendar (code, sort, age_months, vaccine, name_fr, name_ar, name_en, repeat_months, source) VALUES
  ('birth_bcg', 10, 0, 'BCG', 'BCG (tuberculose)', 'BCG (السل)', 'BCG (tuberculosis)', NULL, 'arrêté 2018'),
  ('birth_hvb', 11, 0, 'HVB', 'Hépatite B', 'التهاب الكبد ب', 'Hepatitis B', NULL, 'arrêté 2018'),
  ('m2_hexa', 20, 2, 'DTCa-Hib-VPI-HVB', 'Hexavalent (diphtérie, tétanos, coqueluche, Hib, polio injectable, hépatite B)', 'السداسي (الخناق، الكزاز، السعال الديكي، المستدمية النزلية، شلل الأطفال بالحقن، التهاب الكبد ب)', 'Hexavalent (diphtheria, tetanus, pertussis, Hib, inactivated polio, hepatitis B)', NULL, 'arrêté 2018'),
  ('m2_pneumo', 21, 2, 'Pneumo', 'Pneumocoque (vaccin conjugué)', 'المكورات الرئوية (لقاح مقترن)', 'Pneumococcal (conjugate vaccine)', NULL, 'arrêté 2018 (valence révisée en 2026)'),
  ('m2_vpo', 22, 2, 'VPO', 'Polio oral', 'شلل الأطفال الفموي', 'Oral polio', NULL, 'arrêté du 28 avril 2026'),
  ('m4_hexa', 30, 4, 'DTCa-Hib-VPI-HVB', 'Hexavalent (diphtérie, tétanos, coqueluche, Hib, polio injectable, hépatite B)', 'السداسي (الخناق، الكزاز، السعال الديكي، المستدمية النزلية، شلل الأطفال بالحقن، التهاب الكبد ب)', 'Hexavalent (diphtheria, tetanus, pertussis, Hib, inactivated polio, hepatitis B)', NULL, 'arrêté 2018'),
  ('m4_pneumo', 31, 4, 'Pneumo', 'Pneumocoque (vaccin conjugué)', 'المكورات الرئوية (لقاح مقترن)', 'Pneumococcal (conjugate vaccine)', NULL, 'arrêté 2018 (valence révisée en 2026)'),
  ('m4_vpo', 32, 4, 'VPO', 'Polio oral', 'شلل الأطفال الفموي', 'Oral polio', NULL, 'arrêté 2018'),
  ('m11_ror', 40, 11, 'ROR', 'Rougeole, oreillons, rubéole', 'الحصبة، النكاف، الحصبة الألمانية', 'Measles, mumps, rubella', NULL, 'arrêté 2018'),
  ('m12_hexa', 50, 12, 'DTCa-Hib-VPI-HVB', 'Hexavalent (rappel)', 'السداسي (جرعة معززة)', 'Hexavalent (booster)', NULL, 'arrêté 2018'),
  ('m12_pneumo', 51, 12, 'Pneumo', 'Pneumocoque (rappel)', 'المكورات الرئوية (جرعة معززة)', 'Pneumococcal (booster)', NULL, 'arrêté 2018 (valence révisée en 2026)'),
  ('m12_vpo', 52, 12, 'VPO', 'Polio oral', 'شلل الأطفال الفموي', 'Oral polio', NULL, 'arrêté 2018'),
  ('m18_ror', 60, 18, 'ROR', 'Rougeole, oreillons, rubéole (2e dose)', 'الحصبة، النكاف، الحصبة الألمانية (الجرعة الثانية)', 'Measles, mumps, rubella (2nd dose)', NULL, 'arrêté 2018'),
  ('y6_dtca', 70, 72, 'DTCa', 'Diphtérie, tétanos, coqueluche (enfant)', 'الخناق، الكزاز، السعال الديكي (طفل)', 'Diphtheria, tetanus, pertussis (child)', NULL, 'arrêté 2018'),
  ('y6_vpi', 71, 72, 'VPI', 'Polio injectable', 'شلل الأطفال بالحقن', 'Inactivated polio', NULL, 'arrêté 2018'),
  ('y11_dt', 80, 132, 'dT', 'Diphtérie, tétanos (adulte)', 'الخناق، الكزاز (بالغ)', 'Diphtheria, tetanus (adult)', NULL, 'arrêté 2018'),
  ('y11_hpv', 81, 132, 'VPH', 'Papillomavirus (élèves de 11 à 13 ans)', 'فيروس الورم الحليمي (التلاميذ من 11 إلى 13 سنة)', 'Papillomavirus (pupils aged 11 to 13)', NULL, 'arrêté du 28 avril 2026'),
  ('y16_dt', 90, 192, 'dT', 'Diphtérie, tétanos (adulte)', 'الخناق، الكزاز (بالغ)', 'Diphtheria, tetanus (adult)', NULL, 'arrêté 2018'),
  ('adult_dt', 100, 216, 'dT', 'Diphtérie, tétanos (adulte), tous les 10 ans', 'الخناق، الكزاز (بالغ)، كل 10 سنوات', 'Diphtheria, tetanus (adult), every 10 years', 120, 'arrêté 2018')
ON CONFLICT (code) DO NOTHING;

-- 3. Doses given to a patient. Same secrecy as the record: treating doctor
-- writes; treating doctor, doctors the record is shared with and the patient read.
CREATE TABLE IF NOT EXISTS public.vaccinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  calendar_code text REFERENCES public.vaccine_calendar(code) ON DELETE SET NULL,
  vaccine text NOT NULL CHECK (length(trim(vaccine)) BETWEEN 1 AND 200),
  administered_on date NOT NULL,
  lot_number text,
  notes text,
  recorded_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vaccinations_patient ON public.vaccinations(patient_id, administered_on DESC);
ALTER TABLE public.vaccinations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Treating doctor manages vaccinations" ON public.vaccinations FOR ALL TO authenticated
  USING (public.is_treating_doctor(patient_id, auth.uid()))
  WITH CHECK (public.is_treating_doctor(patient_id, auth.uid()) AND recorded_by = auth.uid());
CREATE POLICY "Shared doctor reads vaccinations" ON public.vaccinations FOR SELECT TO authenticated
  USING (public.has_record_share(patient_id, auth.uid()));
CREATE POLICY "Patient reads own vaccinations" ON public.vaccinations FOR SELECT TO authenticated
  USING (public.is_patient_owner(patient_id));

-- 4. Reminders: once per patient and dose, to the treating doctor and to the
-- patient's account, when a dose is due within 7 days or late by up to 30 days.
CREATE TABLE IF NOT EXISTS public.vaccination_reminders (
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  calendar_code text NOT NULL REFERENCES public.vaccine_calendar(code) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (patient_id, calendar_code)
);
ALTER TABLE public.vaccination_reminders ENABLE ROW LEVEL SECURITY;
-- No policy: written and read by send_vaccination_reminders only.

CREATE OR REPLACE FUNCTION public.send_vaccination_reminders(_today date DEFAULT current_date)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _count integer := 0;
  r record;
BEGIN
  FOR r IN
    SELECT p.id AS patient_id, p.doctor_id, p.user_id, p.full_name, c.code, c.name_fr,
           (p.date_of_birth + make_interval(months => c.age_months))::date AS due_on
    FROM public.patients p
    JOIN public.vaccine_calendar c ON c.repeat_months IS NULL
    WHERE p.date_of_birth IS NOT NULL
      AND (p.date_of_birth + make_interval(months => c.age_months))::date
          BETWEEN _today - 30 AND _today + 7
      AND NOT EXISTS (SELECT 1 FROM public.vaccinations v WHERE v.patient_id = p.id AND v.calendar_code = c.code)
      AND NOT EXISTS (SELECT 1 FROM public.vaccination_reminders x WHERE x.patient_id = p.id AND x.calendar_code = c.code)
  LOOP
    INSERT INTO public.vaccination_reminders (patient_id, calendar_code) VALUES (r.patient_id, r.code);
    INSERT INTO public.notifications (user_id, kind, title, body, link)
    VALUES (r.doctor_id, 'vaccination', 'Vaccination à prévoir',
            r.full_name || ' : ' || r.name_fr || ' (prévu le ' || to_char(r.due_on, 'DD/MM/YYYY') || ')',
            '/patients/' || r.patient_id || '?tab=vaccinations');
    IF r.user_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, kind, title, body, link)
      VALUES (r.user_id, 'vaccination', 'Vaccination à prévoir',
              r.name_fr || ' (prévu le ' || to_char(r.due_on, 'DD/MM/YYYY') || ')', '/patient/vaccinations');
    END IF;
    _count := _count + 1;
  END LOOP;
  RETURN _count;
END;
$$;
REVOKE ALL ON FUNCTION public.send_vaccination_reminders(date) FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('vaccination-reminders', '0 7 * * *',
      $cron$ SELECT public.send_vaccination_reminders(); $cron$);
  END IF;
END
$do$;
