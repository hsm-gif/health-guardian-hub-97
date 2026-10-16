-- Laboratory, step L7 (docs/LABORATOIRE-PLAN.md): validation. Reference and
-- critical intervals by sex and age, delta check and autoverification
-- settings per test; technical validation before the biologist's signature;
-- critical values alert the treating doctor, and the lab records its call.
-- Limits are the lab's own, « à valider par le biologiste ».

-- ============ TEST SETTINGS ============
ALTER TABLE public.lab_tests
  ADD COLUMN IF NOT EXISTS delta_percent numeric CHECK (delta_percent IS NULL OR delta_percent > 0),
  ADD COLUMN IF NOT EXISTS delta_days integer CHECK (delta_days IS NULL OR delta_days > 0),
  ADD COLUMN IF NOT EXISTS autoverify boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.lab_test_ranges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.lab_tests(id) ON DELETE CASCADE,
  sex text CHECK (sex IN ('M', 'F')),
  age_min_days integer CHECK (age_min_days IS NULL OR age_min_days >= 0),
  age_max_days integer CHECK (age_max_days IS NULL OR age_max_days >= 0),
  ref_low numeric,
  ref_high numeric,
  critical_low numeric,
  critical_high numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (age_min_days IS NULL OR age_max_days IS NULL OR age_min_days <= age_max_days),
  CHECK (ref_low IS NULL OR ref_high IS NULL OR ref_low <= ref_high)
);
ALTER TABLE public.lab_test_ranges ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_test_ranges_test ON public.lab_test_ranges(test_id);

CREATE OR REPLACE FUNCTION public.lab_test_in_scope(_test_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.lab_tests t WHERE t.id = _test_id AND public.is_lab_staff_of(t.clinic_id, _user_id));
$$;
REVOKE ALL ON FUNCTION public.lab_test_in_scope(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_test_in_scope(uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff manage their ranges" ON public.lab_test_ranges FOR ALL TO authenticated
  USING (public.lab_test_in_scope(test_id, auth.uid()))
  WITH CHECK (public.lab_test_in_scope(test_id, auth.uid()));

-- ============ RESULTS ============
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS analyzer_flag text,
  ADD COLUMN IF NOT EXISTS comment text CHECK (comment IS NULL OR length(comment) <= 500),
  ADD COLUMN IF NOT EXISTS entered_by uuid,
  ADD COLUMN IF NOT EXISTS critical boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delta_failed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delta_change_percent numeric,
  ADD COLUMN IF NOT EXISTS hold_reasons text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS autoverified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS technical_validated_by uuid,
  ADD COLUMN IF NOT EXISTS technical_validated_at timestamptz;

-- Technical validation by a member of the lab (technician or biologist):
-- the results of the sample not yet validated, or the listed ones.
CREATE OR REPLACE FUNCTION public.technical_validate_results(_sample_id uuid, _result_ids uuid[] DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _n integer;
BEGIN
  IF NOT (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(_sample_id, auth.uid())) THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lab_signatures g WHERE g.sample_id = _sample_id AND g.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'lab_err_result_locked' USING ERRCODE = '42501';
  END IF;
  UPDATE public.lab_results r
  SET technical_validated_by = auth.uid(), technical_validated_at = now()
  WHERE r.sample_id = _sample_id
    AND r.status IN ('preliminary', 'corrected')
    AND r.technical_validated_at IS NULL
    AND (_result_ids IS NULL OR r.id = ANY (_result_ids));
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n;
END;
$$;
REVOKE ALL ON FUNCTION public.technical_validate_results(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.technical_validate_results(uuid, uuid[]) TO authenticated;

-- A correction cancels the technical validation of the result.
CREATE OR REPLACE FUNCTION public.reset_technical_validation()
RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.value IS DISTINCT FROM OLD.value OR NEW.unit IS DISTINCT FROM OLD.unit THEN
    NEW.technical_validated_by := NULL;
    NEW.technical_validated_at := NULL;
    NEW.autoverified := false;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_lab_results_reset_validation ON public.lab_results;
CREATE TRIGGER trg_lab_results_reset_validation
  BEFORE UPDATE ON public.lab_results
  FOR EACH ROW EXECUTE FUNCTION public.reset_technical_validation();

-- ============ CRITICAL VALUES ============
CREATE TABLE IF NOT EXISTS public.lab_critical_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  result_id uuid REFERENCES public.lab_results(id) ON DELETE SET NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  analyte text NOT NULL,
  value text NOT NULL,
  unit text,
  flag text NOT NULL,
  doctor_id uuid,
  doctor_notified_at timestamptz,
  called_at timestamptz,
  called_by uuid,
  called_to text CHECK (called_to IS NULL OR length(called_to) <= 200),
  call_note text CHECK (call_note IS NULL OR length(call_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_critical_alerts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_critical_open ON public.lab_critical_alerts(clinic_id, created_at DESC) WHERE called_at IS NULL;

CREATE POLICY "Lab staff read their lab's critical alerts" ON public.lab_critical_alerts FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
CREATE POLICY "Treating doctor reads critical alerts" ON public.lab_critical_alerts FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.is_treating_doctor(patient_id, auth.uid()));
-- Created by the server; the call is recorded through record_critical_call.

CREATE OR REPLACE FUNCTION public.record_critical_call(_alert_id uuid, _called_to text, _note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(length(btrim(_called_to)), 0) < 2 THEN
    RAISE EXCEPTION 'lab_err_called_to_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_critical_alerts a
  SET called_at = now(), called_by = auth.uid(), called_to = left(btrim(_called_to), 200), call_note = left(_note, 500)
  WHERE a.id = _alert_id AND a.called_at IS NULL AND public.is_lab_staff_of(a.clinic_id, auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.record_critical_call(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_critical_call(uuid, text, text) TO authenticated;
