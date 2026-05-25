
-- =========================
-- Standard dictionaries
-- =========================
CREATE TABLE public.standard_diseases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  icd10_code text NOT NULL UNIQUE,
  name_fr text NOT NULL,
  name_ar text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  is_notifiable boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_std_diseases_active ON public.standard_diseases(active);
CREATE INDEX idx_std_diseases_category ON public.standard_diseases(category);
CREATE INDEX idx_std_diseases_name_fr_trgm ON public.standard_diseases USING gin (name_fr gin_trgm_ops);

ALTER TABLE public.standard_diseases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "std diseases public read"
  ON public.standard_diseases FOR SELECT
  USING (active OR has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "std diseases admin write"
  ON public.standard_diseases FOR ALL
  USING (has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_std_diseases_updated_at
  BEFORE UPDATE ON public.standard_diseases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE public.standard_medications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,        -- RxNorm or national code
  generic_name text NOT NULL,
  brand_name text,
  atc_class text,
  form text,                         -- tablet, syrup, injection...
  strength text,                     -- 500mg, 10mg/ml...
  requires_prescription boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_std_meds_active ON public.standard_medications(active);
CREATE INDEX idx_std_meds_generic_trgm ON public.standard_medications USING gin (generic_name gin_trgm_ops);
CREATE INDEX idx_std_meds_brand_trgm ON public.standard_medications USING gin (brand_name gin_trgm_ops);

ALTER TABLE public.standard_medications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "std meds public read"
  ON public.standard_medications FOR SELECT
  USING (active OR has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "std meds admin write"
  ON public.standard_medications FOR ALL
  USING (has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_std_meds_updated_at
  BEFORE UPDATE ON public.standard_medications
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- Structured clinical records
-- =========================
CREATE TABLE public.diagnoses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL REFERENCES public.visits(id) ON DELETE CASCADE,
  disease_id uuid NOT NULL REFERENCES public.standard_diseases(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT true,
  certainty text NOT NULL DEFAULT 'confirmed', -- suspected | probable | confirmed
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_diagnoses_visit ON public.diagnoses(visit_id);
CREATE INDEX idx_diagnoses_disease ON public.diagnoses(disease_id);
CREATE INDEX idx_diagnoses_patient ON public.diagnoses(patient_id);
CREATE INDEX idx_diagnoses_created ON public.diagnoses(created_at DESC);

ALTER TABLE public.diagnoses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages own diagnoses"
  ON public.diagnoses FOR ALL
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);
CREATE POLICY "Patient can view own diagnoses"
  ON public.diagnoses FOR SELECT
  USING (is_patient_owner(patient_id));

CREATE TABLE public.prescription_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL REFERENCES public.visits(id) ON DELETE CASCADE,
  prescription_id uuid REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  medication_id uuid NOT NULL REFERENCES public.standard_medications(id) ON DELETE RESTRICT,
  doctor_id uuid NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  dosage text,
  frequency text,
  duration_days integer,
  quantity integer,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_rx_items_visit ON public.prescription_items(visit_id);
CREATE INDEX idx_rx_items_med ON public.prescription_items(medication_id);
CREATE INDEX idx_rx_items_patient ON public.prescription_items(patient_id);
CREATE INDEX idx_rx_items_created ON public.prescription_items(created_at DESC);

ALTER TABLE public.prescription_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages own rx items"
  ON public.prescription_items FOR ALL
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);
CREATE POLICY "Patient can view own rx items"
  ON public.prescription_items FOR SELECT
  USING (is_patient_owner(patient_id));

-- =========================
-- Anomaly alerts
-- =========================
CREATE TABLE public.epi_alert_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_id uuid NOT NULL REFERENCES public.standard_diseases(id) ON DELETE CASCADE,
  window_days integer NOT NULL DEFAULT 7,
  min_cases integer NOT NULL DEFAULT 10,
  pct_spike numeric NOT NULL DEFAULT 30,
  scope text NOT NULL DEFAULT 'national', -- clinic | region | national
  notify_authority boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.epi_alert_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage epi rules"
  ON public.epi_alert_rules FOR ALL
  USING (has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_epi_rules_updated_at
  BEFORE UPDATE ON public.epi_alert_rules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE public.epi_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid REFERENCES public.epi_alert_rules(id) ON DELETE SET NULL,
  disease_id uuid NOT NULL REFERENCES public.standard_diseases(id) ON DELETE CASCADE,
  detected_at timestamptz NOT NULL DEFAULT now(),
  case_count integer NOT NULL,
  baseline numeric,
  pct_change numeric,
  demographic jsonb,
  status text NOT NULL DEFAULT 'open', -- open | acknowledged | reported | dismissed
  report_payload jsonb,
  reported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_epi_alerts_status ON public.epi_alerts(status);
CREATE INDEX idx_epi_alerts_detected ON public.epi_alerts(detected_at DESC);
ALTER TABLE public.epi_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage epi alerts"
  ON public.epi_alerts FOR ALL
  USING (has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'));

-- =========================
-- Aggregation RPCs (counts only, never PII)
-- =========================
CREATE OR REPLACE FUNCTION public.epi_diagnoses_by_demographic(
  _from timestamptz,
  _to   timestamptz
)
RETURNS TABLE(
  disease_id uuid,
  disease_name text,
  age_bucket text,
  sex text,
  case_count bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    d.disease_id,
    sd.name_fr AS disease_name,
    CASE
      WHEN p.date_of_birth IS NULL THEN 'unknown'
      WHEN extract(year from age(p.date_of_birth)) < 10 THEN '0-9'
      WHEN extract(year from age(p.date_of_birth)) < 19 THEN '10-18'
      WHEN extract(year from age(p.date_of_birth)) < 40 THEN '19-39'
      WHEN extract(year from age(p.date_of_birth)) < 65 THEN '40-64'
      ELSE '65+'
    END AS age_bucket,
    COALESCE(p.gender, 'unknown') AS sex,
    count(*)::bigint AS case_count
  FROM public.diagnoses d
  JOIN public.patients p ON p.id = d.patient_id
  JOIN public.standard_diseases sd ON sd.id = d.disease_id
  WHERE d.created_at >= _from AND d.created_at < _to
  GROUP BY 1,2,3,4
  ORDER BY case_count DESC;
$$;

CREATE OR REPLACE FUNCTION public.epi_top_medications(
  _from timestamptz,
  _to   timestamptz,
  _limit integer DEFAULT 5
)
RETURNS TABLE(medication_id uuid, generic_name text, brand_name text, case_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT pi.medication_id, sm.generic_name, sm.brand_name, count(*)::bigint
  FROM public.prescription_items pi
  JOIN public.standard_medications sm ON sm.id = pi.medication_id
  WHERE pi.created_at >= _from AND pi.created_at < _to
  GROUP BY 1,2,3
  ORDER BY 4 DESC
  LIMIT _limit;
$$;

CREATE OR REPLACE FUNCTION public.epi_seasonal_trend(
  _disease_id uuid,
  _weeks integer DEFAULT 12
)
RETURNS TABLE(week_start date, current_year_count bigint, last_year_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH weeks AS (
    SELECT generate_series(
      date_trunc('week', now())::date - ((_weeks - 1) || ' weeks')::interval,
      date_trunc('week', now())::date,
      '1 week'
    )::date AS week_start
  )
  SELECT
    w.week_start,
    COALESCE(c.cnt, 0)::bigint,
    COALESCE(l.cnt, 0)::bigint
  FROM weeks w
  LEFT JOIN (
    SELECT date_trunc('week', created_at)::date AS wk, count(*) AS cnt
    FROM public.diagnoses
    WHERE disease_id = _disease_id
    GROUP BY 1
  ) c ON c.wk = w.week_start
  LEFT JOIN (
    SELECT (date_trunc('week', created_at) + interval '1 year')::date AS wk, count(*) AS cnt
    FROM public.diagnoses
    WHERE disease_id = _disease_id
    GROUP BY 1
  ) l ON l.wk = w.week_start
  ORDER BY w.week_start;
$$;

CREATE OR REPLACE FUNCTION public.epi_treatment_failure(
  _window_days integer DEFAULT 14
)
RETURNS TABLE(disease_id uuid, disease_name text, total_cases bigint, recurrent_cases bigint, failure_pct numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ordered AS (
    SELECT
      d.disease_id,
      d.patient_id,
      d.created_at,
      lag(d.created_at) OVER (PARTITION BY d.patient_id, d.disease_id ORDER BY d.created_at) AS prev
    FROM public.diagnoses d
    WHERE d.created_at >= now() - interval '180 days'
  )
  SELECT
    o.disease_id,
    sd.name_fr,
    count(*)::bigint AS total_cases,
    count(*) FILTER (
      WHERE o.prev IS NOT NULL
        AND o.created_at - o.prev <= (_window_days || ' days')::interval
    )::bigint AS recurrent_cases,
    ROUND(
      100.0 * count(*) FILTER (
        WHERE o.prev IS NOT NULL
          AND o.created_at - o.prev <= (_window_days || ' days')::interval
      )::numeric / NULLIF(count(*), 0),
      1
    ) AS failure_pct
  FROM ordered o
  JOIN public.standard_diseases sd ON sd.id = o.disease_id
  GROUP BY 1, 2
  HAVING count(*) >= 3
  ORDER BY failure_pct DESC NULLS LAST
  LIMIT 20;
$$;

CREATE OR REPLACE FUNCTION public.epi_detect_anomalies()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
  curr integer;
  baseline numeric;
  pct numeric;
  inserted integer := 0;
BEGIN
  FOR r IN SELECT * FROM public.epi_alert_rules WHERE active LOOP
    SELECT count(*) INTO curr
    FROM public.diagnoses
    WHERE disease_id = r.disease_id
      AND created_at >= now() - (r.window_days || ' days')::interval;

    SELECT count(*)::numeric / GREATEST(3, 1)
    INTO baseline
    FROM public.diagnoses
    WHERE disease_id = r.disease_id
      AND created_at >= now() - ((r.window_days * 4) || ' days')::interval
      AND created_at <  now() - (r.window_days || ' days')::interval;

    pct := CASE WHEN baseline > 0 THEN ROUND(100.0 * (curr - baseline) / baseline, 1) ELSE NULL END;

    IF curr >= r.min_cases AND (baseline IS NULL OR pct >= r.pct_spike) THEN
      -- avoid duplicate open alerts for same rule
      IF NOT EXISTS (
        SELECT 1 FROM public.epi_alerts
        WHERE rule_id = r.id AND status = 'open'
      ) THEN
        INSERT INTO public.epi_alerts (rule_id, disease_id, case_count, baseline, pct_change, demographic)
        VALUES (
          r.id, r.disease_id, curr, baseline, pct,
          (SELECT jsonb_agg(row_to_json(t))
           FROM (
             SELECT * FROM public.epi_diagnoses_by_demographic(
               now() - (r.window_days || ' days')::interval, now()
             ) WHERE disease_id = r.disease_id
           ) t)
        );
        inserted := inserted + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN inserted;
END;
$$;

-- =========================
-- Seed standard diseases
-- =========================
INSERT INTO public.standard_diseases (icd10_code, name_fr, name_ar, category, is_notifiable) VALUES
  ('A09', 'Gastro-entérite infectieuse', 'التهاب المعدة والأمعاء', 'infectious', true),
  ('A15', 'Tuberculose respiratoire', 'السل الرئوي', 'infectious', true),
  ('B01', 'Varicelle', 'جدري الماء', 'infectious', true),
  ('B05', 'Rougeole', 'الحصبة', 'infectious', true),
  ('B19', 'Hépatite virale', 'التهاب الكبد الفيروسي', 'infectious', true),
  ('B34', 'Infection virale non précisée', 'عدوى فيروسية غير محددة', 'infectious', false),
  ('B50', 'Paludisme à Plasmodium falciparum', 'الملاريا', 'infectious', true),
  ('U07.1', 'COVID-19', 'كوفيد-19', 'infectious', true),
  ('J00', 'Rhinopharyngite aiguë', 'التهاب البلعوم الأنفي', 'infectious', false),
  ('J03', 'Amygdalite aiguë', 'التهاب اللوزتين', 'infectious', false),
  ('J06', 'Infection aiguë voies respiratoires sup.', 'عدوى الجهاز التنفسي العلوي', 'infectious', false),
  ('J11', 'Grippe', 'الإنفلونزا', 'infectious', true),
  ('J18', 'Pneumonie', 'الالتهاب الرئوي', 'infectious', true),
  ('J20', 'Bronchite aiguë', 'التهاب الشعب الهوائية', 'infectious', false),
  ('J45', 'Asthme', 'الربو', 'chronic', false),
  ('N39.0', 'Infection urinaire', 'التهاب المسالك البولية', 'infectious', false),
  ('I10', 'Hypertension essentielle', 'ارتفاع ضغط الدم', 'chronic', false),
  ('I20', 'Angine de poitrine', 'الذبحة الصدرية', 'chronic', false),
  ('I21', 'Infarctus du myocarde', 'احتشاء عضلة القلب', 'chronic', true),
  ('I63', 'Accident vasculaire cérébral', 'السكتة الدماغية', 'chronic', true),
  ('E10', 'Diabète type 1', 'السكري النوع الأول', 'chronic', false),
  ('E11', 'Diabète type 2', 'السكري النوع الثاني', 'chronic', false),
  ('E66', 'Obésité', 'السمنة', 'chronic', false),
  ('E78', 'Dyslipidémie', 'اضطراب الدهون', 'chronic', false),
  ('F32', 'Épisode dépressif', 'نوبة اكتئاب', 'mental', false),
  ('F41', 'Trouble anxieux', 'اضطراب القلق', 'mental', false),
  ('G43', 'Migraine', 'الصداع النصفي', 'neurological', false),
  ('K29', 'Gastrite', 'التهاب المعدة', 'digestive', false),
  ('K59', 'Constipation', 'الإمساك', 'digestive', false),
  ('L20', 'Dermatite atopique', 'الأكزيما', 'dermatological', false),
  ('M54', 'Lombalgie', 'ألم أسفل الظهر', 'musculoskeletal', false),
  ('S06', 'Traumatisme intracrânien', 'إصابة الرأس', 'trauma', true);

-- =========================
-- Seed standard medications
-- =========================
INSERT INTO public.standard_medications (code, generic_name, brand_name, atc_class, form, strength, requires_prescription) VALUES
  ('RX-001', 'Paracétamol', 'Doliprane', 'N02BE01', 'comprimé', '500 mg', false),
  ('RX-002', 'Ibuprofène', 'Brufen', 'M01AE01', 'comprimé', '400 mg', false),
  ('RX-003', 'Amoxicilline', 'Clamoxyl', 'J01CA04', 'gélule', '500 mg', true),
  ('RX-004', 'Amoxicilline + Acide clavulanique', 'Augmentin', 'J01CR02', 'comprimé', '1 g', true),
  ('RX-005', 'Azithromycine', 'Zithromax', 'J01FA10', 'comprimé', '500 mg', true),
  ('RX-006', 'Ciprofloxacine', 'Ciflox', 'J01MA02', 'comprimé', '500 mg', true),
  ('RX-007', 'Métronidazole', 'Flagyl', 'J01XD01', 'comprimé', '500 mg', true),
  ('RX-008', 'Oméprazole', 'Mopral', 'A02BC01', 'gélule', '20 mg', true),
  ('RX-009', 'Loratadine', 'Clarityne', 'R06AX13', 'comprimé', '10 mg', false),
  ('RX-010', 'Salbutamol', 'Ventoline', 'R03AC02', 'inhalateur', '100 µg', true),
  ('RX-011', 'Budésonide', 'Pulmicort', 'R03BA02', 'inhalateur', '200 µg', true),
  ('RX-012', 'Metformine', 'Glucophage', 'A10BA02', 'comprimé', '850 mg', true),
  ('RX-013', 'Insuline glargine', 'Lantus', 'A10AE04', 'stylo', '100 UI/ml', true),
  ('RX-014', 'Amlodipine', 'Amlor', 'C08CA01', 'comprimé', '5 mg', true),
  ('RX-015', 'Périndopril', 'Coversyl', 'C09AA04', 'comprimé', '5 mg', true),
  ('RX-016', 'Bisoprolol', 'Cardensiel', 'C07AB07', 'comprimé', '5 mg', true),
  ('RX-017', 'Atorvastatine', 'Tahor', 'C10AA05', 'comprimé', '20 mg', true),
  ('RX-018', 'Aspirine', 'Aspegic', 'B01AC06', 'sachet', '100 mg', false),
  ('RX-019', 'Clopidogrel', 'Plavix', 'B01AC04', 'comprimé', '75 mg', true),
  ('RX-020', 'Sertraline', 'Zoloft', 'N06AB06', 'comprimé', '50 mg', true),
  ('RX-021', 'Diazépam', 'Valium', 'N05BA01', 'comprimé', '5 mg', true),
  ('RX-022', 'Lévothyroxine', 'Levothyrox', 'H03AA01', 'comprimé', '50 µg', true),
  ('RX-023', 'Furosémide', 'Lasix', 'C03CA01', 'comprimé', '40 mg', true),
  ('RX-024', 'Hydroxychloroquine', 'Plaquénil', 'P01BA02', 'comprimé', '200 mg', true),
  ('RX-025', 'Sels de réhydratation orale', 'SRO', 'A07CA', 'sachet', '—', false);
