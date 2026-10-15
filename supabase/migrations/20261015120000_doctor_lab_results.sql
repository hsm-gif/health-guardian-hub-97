-- 1. The treating doctor could not read the lab results of their own patient:
--    "Doctor reads results of their patients" (lab_results) joins lab_samples,
--    but no lab_samples policy let the doctor see the sample. The doctor now
--    reads (never writes) the samples of the patients they follow
--    (patients.doctor_id), and through them the results.
-- 2. Any doctor or clinic admin could rewrite ANY social post ("Doctors can
--    mark treated" only checked the role). They now go through
--    mark_social_post_treated(), which only touches the "treated" marker;
--    authors keep editing their own posts ("Author updates own posts").
-- Platform admins keep their current access (to be reviewed separately).

-- ============ HELPERS ============
-- True when _user_id is a doctor and the doctor of record of the patient.
-- SECURITY DEFINER: reads patients without its RLS (no recursion between
-- the lab_samples and patients policies).
CREATE OR REPLACE FUNCTION public.is_treating_doctor(_patient_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'doctor')
     AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = _patient_id AND p.doctor_id = _user_id);
$$;

REVOKE ALL ON FUNCTION public.is_treating_doctor(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_treating_doctor(uuid, uuid) TO authenticated;

-- ============ LAB SAMPLES ============
DROP POLICY IF EXISTS "Doctor views samples of their patients" ON public.lab_samples;
CREATE POLICY "Doctor views samples of their patients" ON public.lab_samples FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.is_treating_doctor(patient_id, auth.uid()));

-- ============ SOCIAL POSTS ============
DROP POLICY IF EXISTS "Doctors can mark treated" ON public.social_posts;
-- Unchanged for platform admins (the dropped policy included them).
DROP POLICY IF EXISTS "Platform admin updates posts" ON public.social_posts;
CREATE POLICY "Platform admin updates posts" ON public.social_posts FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- Marks a post as treated (or not) by the calling doctor or clinic admin.
-- Only the treated / treated_by / treated_at columns change, and only on a
-- post the caller can read (care-team posts stay with their author).
CREATE OR REPLACE FUNCTION public.mark_social_post_treated(_post_id uuid, _treated boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL
     OR NOT (public.has_role(_uid, 'doctor')
             OR public.has_role(_uid, 'clinic_admin')
             OR public.has_role(_uid, 'platform_admin')) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.social_posts
  SET treated = _treated,
      treated_by = CASE WHEN _treated THEN _uid END,
      treated_at = CASE WHEN _treated THEN now() END
  WHERE id = _post_id
    AND (audience IN ('public', 'doctors_only') OR author_id = _uid);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_social_post_treated(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_social_post_treated(uuid, boolean) TO authenticated;
