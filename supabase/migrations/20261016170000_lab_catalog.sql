-- Laboratory, step L2 (docs/LABORATOIRE-PLAN.md): test catalogue, tests
-- requested per sample, and the code each analyzer uses for a test.
-- Everything belongs to one lab (clinic_id) and stays within it.

-- ============ CATALOGUE ============
CREATE TABLE IF NOT EXISTS public.lab_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{1,20}$'),
  name_fr text NOT NULL,
  name_ar text,
  name_en text,
  loinc_code text CHECK (loinc_code IS NULL OR loinc_code ~ '^[0-9]{1,7}-[0-9]$'),
  section text NOT NULL DEFAULT 'biochemistry'
    CHECK (section IN ('biochemistry', 'hematology', 'immunology', 'serology', 'hormonology',
                       'microbiology', 'immunohematology', 'molecular', 'urine', 'other')),
  tube_type text NOT NULL DEFAULT 'dry'
    CHECK (tube_type IN ('dry', 'edta', 'heparin', 'citrate', 'fluoride', 'urine', 'stool', 'swab', 'other')),
  unit text,
  decimals smallint NOT NULL DEFAULT 2 CHECK (decimals BETWEEN 0 AND 6),
  -- Reference interval of the lab's own method (reagent and analyzer dependent).
  ref_low numeric,
  ref_high numeric,
  ref_text text,
  -- Critical values: alert the prescriber (step L7).
  critical_low numeric,
  critical_high numeric,
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  turnaround_hours integer CHECK (turnaround_hours IS NULL OR turnaround_hours > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, code),
  CHECK (ref_low IS NULL OR ref_high IS NULL OR ref_low <= ref_high)
);
ALTER TABLE public.lab_tests ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_lab_tests_updated BEFORE UPDATE ON public.lab_tests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Lab staff manage their catalogue" ON public.lab_tests FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

-- ============ TESTS REQUESTED PER SAMPLE ============
CREATE TABLE IF NOT EXISTS public.lab_sample_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.lab_tests(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'sent', 'resulted', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sample_id, test_id)
);
ALTER TABLE public.lab_sample_tests ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_sample_tests_sample ON public.lab_sample_tests(sample_id);

-- The test must come from the catalogue of the sample's own lab.
CREATE OR REPLACE FUNCTION public.lab_test_matches_sample(_test_id uuid, _sample_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lab_tests t JOIN public.lab_samples s ON s.clinic_id = t.clinic_id
    WHERE t.id = _test_id AND s.id = _sample_id
  );
$$;
REVOKE ALL ON FUNCTION public.lab_test_matches_sample(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_test_matches_sample(uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff manage requested tests in scope" ON public.lab_sample_tests FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid())
              AND public.lab_test_matches_sample(test_id, sample_id));

-- The treating doctor and doctors sharing the record see what was requested.
CREATE POLICY "Doctor reads requested tests of their patients" ON public.lab_sample_tests FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.lab_samples s
                 WHERE s.id = lab_sample_tests.sample_id AND s.patient_id IS NOT NULL
                   AND (public.is_treating_doctor(s.patient_id, auth.uid())
                        OR public.has_record_share(s.patient_id, auth.uid()))));

-- ============ ANALYZER TEST CODES ============
CREATE TABLE IF NOT EXISTS public.lab_analyzer_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analyzer_id uuid NOT NULL REFERENCES public.lab_analyzers(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.lab_tests(id) ON DELETE CASCADE,
  analyzer_code text NOT NULL CHECK (length(analyzer_code) BETWEEN 1 AND 40),
  -- Results arrive in this unit and are multiplied by factor (e.g. mmol/L -> g/L).
  factor numeric NOT NULL DEFAULT 1 CHECK (factor > 0),
  send_orders boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (analyzer_id, analyzer_code),
  UNIQUE (analyzer_id, test_id)
);
ALTER TABLE public.lab_analyzer_tests ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.lab_analyzer_test_in_scope(_analyzer_id uuid, _test_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lab_analyzers a JOIN public.lab_tests t ON t.clinic_id = a.clinic_id
    WHERE a.id = _analyzer_id AND t.id = _test_id AND public.is_lab_staff_of(a.clinic_id, _user_id)
  );
$$;
REVOKE ALL ON FUNCTION public.lab_analyzer_test_in_scope(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_analyzer_test_in_scope(uuid, uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff manage analyzer codes in scope" ON public.lab_analyzer_tests FOR ALL TO authenticated
  USING (public.lab_analyzer_test_in_scope(analyzer_id, test_id, auth.uid()))
  WITH CHECK (public.lab_analyzer_test_in_scope(analyzer_id, test_id, auth.uid()));

-- ============ LINKS ============
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS test_id uuid REFERENCES public.lab_tests(id) ON DELETE SET NULL;
ALTER TABLE public.lab_samples
  ADD COLUMN IF NOT EXISTS received_at timestamptz;
ALTER TABLE public.lab_analyzer_messages
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'in' CHECK (direction IN ('in', 'out')),
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'results' CHECK (kind IN ('results', 'query', 'worklist', 'ack', 'other'));
