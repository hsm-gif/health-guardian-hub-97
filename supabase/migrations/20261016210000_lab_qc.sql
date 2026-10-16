-- Laboratory, step L8 (docs/LABORATOIRE-PLAN.md): internal quality control.
-- Control materials (level, lot, target mean and SD) per test and analyzer;
-- control results with their Westgard verdict, written by the server only
-- (manual entry through a server function, or sent by the analyzer under the
-- material's code), so that a verdict cannot be forged from a browser. A
-- rejected control holds the autoverification of the test.

CREATE TABLE IF NOT EXISTS public.lab_qc_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.lab_tests(id) ON DELETE CASCADE,
  analyzer_id uuid REFERENCES public.lab_analyzers(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  level text NOT NULL CHECK (length(level) BETWEEN 1 AND 20),
  lot text NOT NULL CHECK (length(lot) BETWEEN 1 AND 60),
  target_mean numeric NOT NULL,
  target_sd numeric NOT NULL CHECK (target_sd > 0),
  unit text,
  expires_on date,
  -- Specimen ID under which the analyzer sends this control.
  qc_code text CHECK (qc_code IS NULL OR qc_code ~ '^[A-Za-z0-9_.-]{2,40}$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, qc_code, test_id)
);
ALTER TABLE public.lab_qc_materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lab staff manage their control materials" ON public.lab_qc_materials FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()) AND public.lab_test_in_scope(test_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.lab_qc_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.lab_qc_materials(id) ON DELETE CASCADE,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  value numeric NOT NULL,
  z numeric NOT NULL,
  status text NOT NULL CHECK (status IN ('accepted', 'warning', 'rejected')),
  rules text[] NOT NULL DEFAULT '{}',
  source text NOT NULL CHECK (source IN ('manual', 'analyzer')),
  analyzer_id uuid REFERENCES public.lab_analyzers(id) ON DELETE SET NULL,
  entered_by uuid,
  measured_at timestamptz NOT NULL DEFAULT now(),
  -- Corrective action written by the lab after a warning or a rejection.
  comment text CHECK (comment IS NULL OR length(comment) <= 1000),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_qc_results ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_qc_results_material ON public.lab_qc_results(material_id, measured_at DESC);

CREATE POLICY "Lab staff read their control results" ON public.lab_qc_results FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
-- No write policy: results are written by the server, reviewed below.

CREATE OR REPLACE FUNCTION public.review_qc_result(_id uuid, _comment text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(length(btrim(_comment)), 0) < 3 THEN
    RAISE EXCEPTION 'lab_err_reason_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_qc_results r
  SET comment = left(btrim(_comment), 1000), reviewed_by = auth.uid(), reviewed_at = now()
  WHERE r.id = _id AND public.is_lab_staff_of(r.clinic_id, auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.review_qc_result(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_qc_result(uuid, text) TO authenticated;
