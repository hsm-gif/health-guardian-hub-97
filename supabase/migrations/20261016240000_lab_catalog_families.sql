-- Laboratory, step L11 (docs/LABORATOIRE-PLAN.md): full catalogue.
-- 1. Families of tests as in the lab's report and in market LIS software:
--    biochemistry, hematology, hemostasis, immunohematology, proteins,
--    immunology, autoimmunity, allergy, serology, hormonology, tumour
--    markers, toxicology, blood gases, urine chemistry, microbiology,
--    parasitology, mycology, molecular biology, spermiology, body fluids.
-- 2. Result type of a parameter: numeric, chosen from a list (Négatif /
--    Positif, Absence / Présence, A / B / AB / O…) with the normal answers,
--    or free text (smear, macroscopic aspect…).
-- 3. Panels (bilans, profils): NFS, ionogramme, bilan lipidique, EPS,
--    spermogramme… ordered as one act, each with its own price, and their
--    parameters in the report's order.

ALTER TABLE public.lab_tests DROP CONSTRAINT IF EXISTS lab_tests_section_check;
ALTER TABLE public.lab_tests ADD CONSTRAINT lab_tests_section_check
  CHECK (section IN ('biochemistry', 'hematology', 'hemostasis', 'immunohematology', 'proteins',
                     'immunology', 'autoimmunity', 'allergy', 'serology', 'hormonology',
                     'tumor_markers', 'toxicology', 'blood_gas', 'urine', 'microbiology',
                     'parasitology', 'mycology', 'molecular', 'spermiology', 'fluids', 'other'));

-- Coagulation tests of the starting catalogue move to their own family.
UPDATE public.lab_tests SET section = 'hemostasis'
  WHERE section = 'hematology' AND upper(code) IN ('TP', 'INR', 'TCA');

ALTER TABLE public.lab_tests
  ADD COLUMN IF NOT EXISTS result_type text NOT NULL DEFAULT 'numeric'
    CHECK (result_type IN ('numeric', 'choice', 'text')),
  -- Answers offered for a 'choice' parameter, and those that are normal
  -- (any other answer is flagged A, abnormal).
  ADD COLUMN IF NOT EXISTS choices text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(choices) <= 30),
  ADD COLUMN IF NOT EXISTS normal_choices text[] NOT NULL DEFAULT '{}',
  -- Order of the parameter within its family on the report.
  ADD COLUMN IF NOT EXISTS position smallint NOT NULL DEFAULT 0;
ALTER TABLE public.lab_tests ADD CONSTRAINT lab_tests_choice_list_check
  CHECK (result_type <> 'choice' OR cardinality(choices) >= 2);

-- ============ PANELS ============
CREATE TABLE IF NOT EXISTS public.lab_panels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{1,20}$'),
  name_fr text NOT NULL CHECK (length(name_fr) BETWEEN 1 AND 160),
  name_ar text,
  name_en text,
  section text NOT NULL DEFAULT 'biochemistry',
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, code)
);
ALTER TABLE public.lab_panels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_panels ADD CONSTRAINT lab_panels_section_check
  CHECK (section IN ('biochemistry', 'hematology', 'hemostasis', 'immunohematology', 'proteins',
                     'immunology', 'autoimmunity', 'allergy', 'serology', 'hormonology',
                     'tumor_markers', 'toxicology', 'blood_gas', 'urine', 'microbiology',
                     'parasitology', 'mycology', 'molecular', 'spermiology', 'fluids', 'other'));
CREATE TRIGGER trg_lab_panels_updated BEFORE UPDATE ON public.lab_panels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Lab staff manage their panels" ON public.lab_panels FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.lab_panel_tests (
  panel_id uuid NOT NULL REFERENCES public.lab_panels(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.lab_tests(id) ON DELETE CASCADE,
  position smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (panel_id, test_id)
);
ALTER TABLE public.lab_panel_tests ENABLE ROW LEVEL SECURITY;

-- A panel only groups tests of its own lab's catalogue.
CREATE OR REPLACE FUNCTION public.lab_panel_test_in_scope(_panel_id uuid, _test_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lab_panels p JOIN public.lab_tests t ON t.clinic_id = p.clinic_id
    WHERE p.id = _panel_id AND t.id = _test_id AND public.is_lab_staff_of(p.clinic_id, _user_id)
  );
$$;
REVOKE ALL ON FUNCTION public.lab_panel_test_in_scope(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_panel_test_in_scope(uuid, uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff manage their panel tests" ON public.lab_panel_tests FOR ALL TO authenticated
  USING (public.lab_panel_test_in_scope(panel_id, test_id, auth.uid()))
  WITH CHECK (public.lab_panel_test_in_scope(panel_id, test_id, auth.uid()));

-- A requested test remembers the panel it was ordered with (billing, report).
ALTER TABLE public.lab_sample_tests
  ADD COLUMN IF NOT EXISTS panel_id uuid REFERENCES public.lab_panels(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.guard_lab_sample_test_panel()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.panel_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.lab_panels p JOIN public.lab_samples s ON s.clinic_id = p.clinic_id
       WHERE p.id = NEW.panel_id AND s.id = NEW.sample_id) THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lab_sample_tests_panel BEFORE INSERT OR UPDATE OF panel_id ON public.lab_sample_tests
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_sample_test_panel();
