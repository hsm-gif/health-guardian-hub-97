-- Laboratory, step L9 (docs/LABORATOIRE-PLAN.md): microbiology and
-- subcontracting.
-- 1. Microbiology report per sample (specimen, macroscopy, microscopy and
--    Gram stain, culture, conclusion), isolated organisms and their
--    antibiogram (S, I, R; MIC or zone diameter). Interpretation follows the
--    breakpoints the lab enters (EUCAST / CA-SFM), « à valider par le
--    biologiste ».
-- 2. Referral of tests to a partner laboratory, with the partner's results
--    entered on return and tied to the referral (they are printed with the
--    name of the lab that performed them).
-- Same secrecy as results: lab staff in scope write, the treating doctor and
-- doctors sharing the record read; nothing changes once the sample is signed.

-- ============ HELPERS ============
-- True when the sample has a valid (not revoked) signature.
CREATE OR REPLACE FUNCTION public.lab_sample_signed(_sample_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.lab_signatures g WHERE g.sample_id = _sample_id AND g.revoked_at IS NULL);
$$;
REVOKE ALL ON FUNCTION public.lab_sample_signed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_sample_signed(uuid) TO authenticated;

-- True when _user_id is the treating doctor of the sample's patient or a
-- doctor the record is shared with.
CREATE OR REPLACE FUNCTION public.lab_sample_doctor_reads(_sample_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lab_samples s
    WHERE s.id = _sample_id AND s.patient_id IS NOT NULL
      AND (public.is_treating_doctor(s.patient_id, _user_id) OR public.has_record_share(s.patient_id, _user_id))
  );
$$;
REVOKE ALL ON FUNCTION public.lab_sample_doctor_reads(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_sample_doctor_reads(uuid, uuid) TO authenticated;

-- ============ MICROBIOLOGY ============
CREATE TABLE IF NOT EXISTS public.lab_micro_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_id uuid NOT NULL UNIQUE REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  specimen text CHECK (specimen IS NULL OR length(specimen) <= 120),
  macroscopy text CHECK (macroscopy IS NULL OR length(macroscopy) <= 2000),
  microscopy text CHECK (microscopy IS NULL OR length(microscopy) <= 2000),
  culture_status text NOT NULL DEFAULT 'pending'
    CHECK (culture_status IN ('pending', 'negative', 'positive', 'contaminated')),
  culture text CHECK (culture IS NULL OR length(culture) <= 2000),
  conclusion text CHECK (conclusion IS NULL OR length(conclusion) <= 2000),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_micro_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.lab_micro_isolates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.lab_micro_reports(id) ON DELETE CASCADE,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  position smallint NOT NULL DEFAULT 1 CHECK (position BETWEEN 1 AND 9),
  organism text NOT NULL CHECK (length(organism) BETWEEN 1 AND 160),
  quantity text CHECK (quantity IS NULL OR length(quantity) <= 60),
  comment text CHECK (comment IS NULL OR length(comment) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, position)
);
ALTER TABLE public.lab_micro_isolates ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.lab_micro_susceptibilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  isolate_id uuid NOT NULL REFERENCES public.lab_micro_isolates(id) ON DELETE CASCADE,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  antibiotic text NOT NULL CHECK (length(antibiotic) BETWEEN 1 AND 80),
  method text NOT NULL DEFAULT 'disk' CHECK (method IN ('mic', 'disk')),
  -- MIC in mg/L or zone diameter in mm.
  measure numeric CHECK (measure IS NULL OR measure >= 0),
  interpretation text NOT NULL CHECK (interpretation IN ('S', 'I', 'R')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (isolate_id, antibiotic)
);
ALTER TABLE public.lab_micro_susceptibilities ENABLE ROW LEVEL SECURITY;

-- Breakpoints entered by the lab (EUCAST or CA-SFM tables of the year).
CREATE TABLE IF NOT EXISTS public.lab_micro_breakpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  organism_group text NOT NULL CHECK (length(organism_group) BETWEEN 1 AND 80),
  antibiotic text NOT NULL CHECK (length(antibiotic) BETWEEN 1 AND 80),
  method text NOT NULL CHECK (method IN ('mic', 'disk')),
  -- MIC: S if <= s_breakpoint, R if > r_breakpoint. Disk: S if >= s_breakpoint, R if < r_breakpoint.
  s_breakpoint numeric NOT NULL,
  r_breakpoint numeric NOT NULL,
  source text CHECK (source IS NULL OR length(source) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, organism_group, antibiotic, method),
  CHECK ((method = 'mic' AND s_breakpoint <= r_breakpoint) OR (method = 'disk' AND s_breakpoint >= r_breakpoint))
);
ALTER TABLE public.lab_micro_breakpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lab staff manage their breakpoints" ON public.lab_micro_breakpoints FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));

-- The isolate and the antibiogram carry the sample of their parent (named
-- "trg_a_…" so that it runs before the guard, triggers fire by name).
CREATE OR REPLACE FUNCTION public.lab_micro_child_sample()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'lab_micro_isolates' THEN
    SELECT r.sample_id INTO NEW.sample_id FROM public.lab_micro_reports r WHERE r.id = NEW.report_id;
  ELSE
    SELECT i.sample_id INTO NEW.sample_id FROM public.lab_micro_isolates i WHERE i.id = NEW.isolate_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_a_lab_micro_isolates_sample BEFORE INSERT OR UPDATE ON public.lab_micro_isolates
  FOR EACH ROW EXECUTE FUNCTION public.lab_micro_child_sample();
CREATE TRIGGER trg_a_lab_micro_susceptibilities_sample BEFORE INSERT OR UPDATE ON public.lab_micro_susceptibilities
  FOR EACH ROW EXECUTE FUNCTION public.lab_micro_child_sample();

-- Nothing changes once the sample is signed (also for the service role).
CREATE OR REPLACE FUNCTION public.guard_lab_micro_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _sample uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.sample_id ELSE NEW.sample_id END;
BEGIN
  IF public.lab_sample_signed(_sample) OR (TG_OP = 'UPDATE' AND public.lab_sample_signed(OLD.sample_id)) THEN
    RAISE EXCEPTION 'lab_err_result_locked' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF TG_TABLE_NAME = 'lab_micro_reports' THEN
    NEW.updated_by := auth.uid();
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lab_micro_reports_guard BEFORE INSERT OR UPDATE OR DELETE ON public.lab_micro_reports
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_micro_change();
CREATE TRIGGER trg_lab_micro_isolates_guard BEFORE INSERT OR UPDATE OR DELETE ON public.lab_micro_isolates
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_micro_change();
CREATE TRIGGER trg_lab_micro_susceptibilities_guard BEFORE INSERT OR UPDATE OR DELETE ON public.lab_micro_susceptibilities
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_micro_change();

CREATE POLICY "Lab staff manage micro reports in scope" ON public.lab_micro_reports FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));
CREATE POLICY "Doctor reads micro reports of their patients" ON public.lab_micro_reports FOR SELECT TO authenticated
  USING (public.lab_sample_doctor_reads(sample_id, auth.uid()));

CREATE POLICY "Lab staff manage isolates in scope" ON public.lab_micro_isolates FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));
CREATE POLICY "Doctor reads isolates of their patients" ON public.lab_micro_isolates FOR SELECT TO authenticated
  USING (public.lab_sample_doctor_reads(sample_id, auth.uid()));

CREATE POLICY "Lab staff manage antibiograms in scope" ON public.lab_micro_susceptibilities FOR ALL TO authenticated
  USING (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff(auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));
CREATE POLICY "Doctor reads antibiograms of their patients" ON public.lab_micro_susceptibilities FOR SELECT TO authenticated
  USING (public.lab_sample_doctor_reads(sample_id, auth.uid()));

-- ============ SUBCONTRACTING ============
CREATE TABLE IF NOT EXISTS public.lab_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE CASCADE,
  partner_name text NOT NULL CHECK (length(partner_name) BETWEEN 1 AND 160),
  partner_contact text CHECK (partner_contact IS NULL OR length(partner_contact) <= 200),
  test_ids uuid[] NOT NULL CHECK (cardinality(test_ids) BETWEEN 1 AND 50),
  status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'sent', 'received', 'cancelled')),
  external_ref text CHECK (external_ref IS NULL OR length(external_ref) <= 80),
  notes text CHECK (notes IS NULL OR length(notes) <= 1000),
  sent_at timestamptz,
  received_at timestamptz,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_referrals ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_referrals_clinic ON public.lab_referrals(clinic_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lab_referrals_sample ON public.lab_referrals(sample_id);

-- The referral belongs to the lab of its sample; its dates follow its status.
CREATE OR REPLACE FUNCTION public.guard_lab_referral()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.lab_samples s WHERE s.id = NEW.sample_id AND s.clinic_id = NEW.clinic_id) THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.test_ids) t(id)
             WHERE NOT EXISTS (SELECT 1 FROM public.lab_tests x WHERE x.id = t.id AND x.clinic_id = NEW.clinic_id)) THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'sent' AND NEW.sent_at IS NULL THEN NEW.sent_at := now(); END IF;
  IF NEW.status = 'received' AND NEW.received_at IS NULL THEN NEW.received_at := now(); END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lab_referrals_guard BEFORE INSERT OR UPDATE ON public.lab_referrals
  FOR EACH ROW EXECUTE FUNCTION public.guard_lab_referral();

CREATE POLICY "Lab staff manage referrals in scope" ON public.lab_referrals FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()) AND public.lab_sample_in_scope(sample_id, auth.uid()));

-- A result returned by the partner lab is tied to its referral.
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS referral_id uuid REFERENCES public.lab_referrals(id) ON DELETE SET NULL;
