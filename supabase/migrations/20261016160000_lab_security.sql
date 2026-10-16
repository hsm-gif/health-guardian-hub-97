-- Laboratory, step L1 (docs/LABORATOIRE-PLAN.md): security and integrity.
-- 1. An analyzer can only be created or changed by staff of its own lab
--    (created_by alone was enough, for any clinic_id).
-- 2. A sample can only be attached to a lab its technician belongs to.
-- 3. A result of a signed sample can no longer change; every correction keeps
--    the previous value, its author and the reason (lab_result_history).
-- 4. Sample statuses are harmonised: collected, received, in_progress,
--    analyzed, validated, rejected.

-- ============ HELPER ============
-- True when _user_id is lab staff (technician, biologist) of the lab _clinic_id.
CREATE OR REPLACE FUNCTION public.is_lab_staff_of(_clinic_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _clinic_id IS NOT NULL
     AND public.is_lab_staff(_user_id)
     AND public.is_clinic_member(_clinic_id, _user_id, 'staff');
$$;
REVOKE ALL ON FUNCTION public.is_lab_staff_of(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_lab_staff_of(uuid, uuid) TO authenticated;

-- ============ ANALYZERS ============
DROP POLICY IF EXISTS "Lab staff manage analyzers in scope" ON public.lab_analyzers;
CREATE POLICY "Lab staff manage analyzers in scope" ON public.lab_analyzers FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

-- The key hash never leaves the server: column-level SELECT only (a new
-- column must be added to this list to be readable).
REVOKE SELECT ON public.lab_analyzers FROM authenticated, anon;
GRANT SELECT (id, clinic_id, name, model, protocol, allowed_ip, active, last_seen_at,
              created_by, created_at, updated_at)
  ON public.lab_analyzers TO authenticated;

-- ============ SAMPLES ============
DROP POLICY IF EXISTS "Lab staff manage samples in scope" ON public.lab_samples;
CREATE POLICY "Lab staff manage samples in scope" ON public.lab_samples FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid())
         AND (technician_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'staff')))
  WITH CHECK (public.is_lab_staff(auth.uid())
         AND (technician_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'staff'))
         AND (clinic_id IS NULL OR public.is_clinic_member(clinic_id, auth.uid(), 'staff')));

UPDATE public.lab_samples SET status = CASE status
    WHEN 'processing' THEN 'in_progress'
    WHEN 'completed' THEN 'analyzed'
    WHEN 'final' THEN 'validated'
    ELSE status END
  WHERE status IN ('processing', 'completed', 'final');
UPDATE public.lab_samples SET status = 'validated'
  WHERE status <> 'validated'
    AND EXISTS (SELECT 1 FROM public.lab_signatures g WHERE g.sample_id = lab_samples.id AND g.revoked_at IS NULL);
UPDATE public.lab_samples SET status = 'collected'
  WHERE status NOT IN ('collected', 'received', 'in_progress', 'analyzed', 'validated', 'rejected');
ALTER TABLE public.lab_samples
  ADD CONSTRAINT lab_samples_status_check
  CHECK (status IN ('collected', 'received', 'in_progress', 'analyzed', 'validated', 'rejected'));

-- ============ RESULTS: lock after signature, history of corrections ============
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS correction_reason text,
  ADD COLUMN IF NOT EXISTS corrected_by uuid,
  ADD COLUMN IF NOT EXISTS corrected_at timestamptz;

CREATE TABLE IF NOT EXISTS public.lab_result_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id uuid NOT NULL,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  analyte text NOT NULL,
  old_value text,
  new_value text,
  old_flag text,
  new_flag text,
  old_unit text,
  new_unit text,
  action text NOT NULL CHECK (action IN ('update', 'delete')),
  reason text,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_result_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_result_history_sample ON public.lab_result_history(sample_id, changed_at);

-- Read by the lab staff of the sample; written by the trigger only.
CREATE POLICY "Lab staff read result history in scope" ON public.lab_result_history FOR SELECT TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.guard_lab_result_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _signed boolean;
  _old public.lab_results := OLD;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.lab_signatures g
                 WHERE g.sample_id = _old.sample_id AND g.revoked_at IS NULL)
    INTO _signed;

  IF TG_OP = 'DELETE' THEN
    IF _signed THEN
      RAISE EXCEPTION 'lab_err_result_locked' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.lab_result_history
      (result_id, sample_id, analyte, old_value, old_flag, old_unit, action, changed_by)
    VALUES (_old.id, _old.sample_id, _old.analyte, _old.value, _old.flag, _old.unit, 'delete', auth.uid());
    RETURN OLD;
  END IF;

  -- The signature itself promotes preliminary (or corrected) results to final: allowed.
  IF _signed THEN
    IF NEW.value IS DISTINCT FROM OLD.value OR NEW.flag IS DISTINCT FROM OLD.flag
       OR NEW.unit IS DISTINCT FROM OLD.unit OR NEW.sample_id IS DISTINCT FROM OLD.sample_id
       OR NEW.analyte IS DISTINCT FROM OLD.analyte
       OR NOT (NEW.status = OLD.status OR (OLD.status IN ('preliminary', 'corrected') AND NEW.status = 'final')) THEN
      RAISE EXCEPTION 'lab_err_result_locked' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.value IS DISTINCT FROM OLD.value OR NEW.flag IS DISTINCT FROM OLD.flag
     OR NEW.unit IS DISTINCT FROM OLD.unit THEN
    IF coalesce(btrim(NEW.correction_reason), '') = '' THEN
      RAISE EXCEPTION 'lab_err_reason_required' USING ERRCODE = '22023';
    END IF;
    NEW.corrected_by := auth.uid();
    NEW.corrected_at := now();
    INSERT INTO public.lab_result_history
      (result_id, sample_id, analyte, old_value, new_value, old_flag, new_flag, old_unit, new_unit,
       action, reason, changed_by)
    VALUES (OLD.id, OLD.sample_id, OLD.analyte, OLD.value, NEW.value, OLD.flag, NEW.flag, OLD.unit, NEW.unit,
            'update', NEW.correction_reason, auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lab_results_guard ON public.lab_results;
CREATE TRIGGER trg_lab_results_guard
  BEFORE UPDATE OR DELETE ON public.lab_results
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_result_change();

-- No new result on a signed sample (manual entry or analyzer).
CREATE OR REPLACE FUNCTION public.guard_lab_result_insert()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.lab_signatures g WHERE g.sample_id = NEW.sample_id AND g.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'lab_err_result_locked' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_lab_results_guard_insert ON public.lab_results;
CREATE TRIGGER trg_lab_results_guard_insert
  BEFORE INSERT ON public.lab_results
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_result_insert();
