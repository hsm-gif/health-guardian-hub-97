-- Laboratory, step L6 (docs/LABORATOIRE-PLAN.md): blood group determinations
-- and the blood group card. Medical content « à valider par un biologiste »:
-- by default a card is "definitive" only with two concordant determinations
-- made on two distinct samples (transfusion practice; French reference:
-- arrêté du 15 mai 2018 on erythrocyte immunohaematology, cited for
-- reference only); with one determination it is printed "provisional". No
-- Algerian text was found online: the rule must be confirmed by the owner
-- (Agence nationale du sang, ministère de la Santé).
-- Medical data: the lab staff of the lab, the patient, the treating doctor
-- and the doctors the record is shared with. Never the administrators.

-- ============ DETERMINATIONS ============
CREATE TABLE IF NOT EXISTS public.lab_blood_group_determinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  sample_id uuid NOT NULL REFERENCES public.lab_samples(id) ON DELETE RESTRICT,
  abo text NOT NULL CHECK (abo IN ('A', 'B', 'AB', 'O')),
  -- RH1 (D): positive, negative, or weak/partial D (to be confirmed).
  rhd text NOT NULL CHECK (rhd IN ('pos', 'neg', 'weak')),
  -- RH-KEL1 phenotype (RH2 C, RH4 c, RH3 E, RH5 e, KEL1 K), optional.
  rh_c_upper text CHECK (rh_c_upper IN ('pos', 'neg')),
  rh_c text CHECK (rh_c IN ('pos', 'neg')),
  rh_e_upper text CHECK (rh_e_upper IN ('pos', 'neg')),
  rh_e text CHECK (rh_e IN ('pos', 'neg')),
  kel1 text CHECK (kel1 IN ('pos', 'neg')),
  -- Antibody screen (RAI) and, when positive, the identified antibodies.
  antibody_screen text CHECK (antibody_screen IN ('neg', 'pos')),
  antibody_identity text CHECK (length(antibody_identity) <= 200),
  technique text NOT NULL CHECK (technique IN ('manual_tube', 'manual_card', 'automated')),
  reagent_lot text CHECK (length(reagent_lot) <= 80),
  -- Manual technique: read by two qualified persons.
  second_reader_name text CHECK (length(second_reader_name) <= 120),
  performed_by uuid NOT NULL DEFAULT auth.uid(),
  performed_at timestamptz NOT NULL DEFAULT now(),
  notes text CHECK (length(notes) <= 1000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'cancelled')),
  validated_by uuid,
  validated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (technique = 'automated' OR coalesce(btrim(second_reader_name), '') <> ''),
  CHECK (antibody_screen IS DISTINCT FROM 'pos' OR coalesce(btrim(antibody_identity), '') <> '' OR status = 'draft')
);
ALTER TABLE public.lab_blood_group_determinations ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_bg_det_patient ON public.lab_blood_group_determinations(patient_id, performed_at DESC);

-- The sample must be one of this lab, for this patient.
CREATE OR REPLACE FUNCTION public.lab_sample_matches(_sample_id uuid, _clinic_id uuid, _patient_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.lab_samples s
                 WHERE s.id = _sample_id AND s.clinic_id = _clinic_id AND s.patient_id = _patient_id);
$$;
REVOKE ALL ON FUNCTION public.lab_sample_matches(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_sample_matches(uuid, uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff read their lab's determinations" ON public.lab_blood_group_determinations FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
-- A determination is recorded as a draft by its performer; validation and
-- cancellation go through the functions below.
CREATE POLICY "Lab staff record determinations" ON public.lab_blood_group_determinations FOR INSERT TO authenticated
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid())
              AND performed_by = auth.uid() AND status = 'draft'
              AND validated_by IS NULL AND validated_at IS NULL
              AND public.lab_sample_matches(sample_id, clinic_id, patient_id));
CREATE POLICY "Performer edits a draft" ON public.lab_blood_group_determinations FOR UPDATE TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()) AND performed_by = auth.uid() AND status = 'draft')
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()) AND performed_by = auth.uid() AND status = 'draft'
              AND validated_by IS NULL AND public.lab_sample_matches(sample_id, clinic_id, patient_id));
CREATE POLICY "Patient reads validated determinations" ON public.lab_blood_group_determinations FOR SELECT TO authenticated
  USING (status = 'validated' AND public.is_patient_owner(patient_id));
CREATE POLICY "Treating or shared doctor reads validated determinations" ON public.lab_blood_group_determinations FOR SELECT TO authenticated
  USING (status = 'validated'
         AND (public.is_treating_doctor(patient_id, auth.uid()) OR public.has_record_share(patient_id, auth.uid())));

-- ============ CARDS ============
CREATE TABLE IF NOT EXISTS public.lab_blood_group_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_number text NOT NULL UNIQUE,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('definitive', 'provisional')),
  determination_ids uuid[] NOT NULL,
  abo text NOT NULL,
  rhd text NOT NULL,
  rh_c_upper text,
  rh_c text,
  rh_e_upper text,
  rh_e text,
  kel1 text,
  antibody_screen text,
  antibody_identity text,
  antibody_screen_at timestamptz,
  patient_name text NOT NULL,
  patient_birth_date date,
  patient_sex text,
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoke_reason text
);
ALTER TABLE public.lab_blood_group_cards ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_bg_cards_patient ON public.lab_blood_group_cards(patient_id, issued_at DESC);

CREATE POLICY "Lab staff read their lab's cards" ON public.lab_blood_group_cards FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
CREATE POLICY "Patient reads own cards" ON public.lab_blood_group_cards FOR SELECT TO authenticated
  USING (public.is_patient_owner(patient_id));
CREATE POLICY "Treating or shared doctor reads cards" ON public.lab_blood_group_cards FOR SELECT TO authenticated
  USING (public.is_treating_doctor(patient_id, auth.uid()) OR public.has_record_share(patient_id, auth.uid()));
-- No write policy: cards are issued and revoked by the functions below.

-- ============ FUNCTIONS (biologist) ============
CREATE OR REPLACE FUNCTION public.validate_blood_group_determination(_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _d public.lab_blood_group_determinations;
BEGIN
  SELECT * INTO _d FROM public.lab_blood_group_determinations WHERE id = _id FOR UPDATE;
  IF _d.id IS NULL OR NOT public.is_lab_staff_of(_d.clinic_id, auth.uid())
     OR NOT public.has_role(auth.uid(), 'lab_biologist') THEN
    RAISE EXCEPTION 'lab_err_biologist_only' USING ERRCODE = '42501';
  END IF;
  IF _d.status <> 'draft' THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '22023';
  END IF;
  IF _d.antibody_screen = 'pos' AND coalesce(btrim(_d.antibody_identity), '') = '' THEN
    RAISE EXCEPTION 'lab_err_bg_antibody_identity' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_blood_group_determinations
  SET status = 'validated', validated_by = auth.uid(), validated_at = now()
  WHERE id = _id;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_blood_group_determination(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_blood_group_determination(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_blood_group_determination(_id uuid, _reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _d public.lab_blood_group_determinations;
BEGIN
  SELECT * INTO _d FROM public.lab_blood_group_determinations WHERE id = _id FOR UPDATE;
  IF _d.id IS NULL OR NOT public.is_lab_staff_of(_d.clinic_id, auth.uid())
     OR NOT public.has_role(auth.uid(), 'lab_biologist') THEN
    RAISE EXCEPTION 'lab_err_biologist_only' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(btrim(_reason)), 0) < 3 THEN
    RAISE EXCEPTION 'lab_err_reason_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_blood_group_determinations
  SET status = 'cancelled', notes = left(concat_ws(' — ', notes, _reason), 1000)
  WHERE id = _id;
  -- A card built on it is no longer valid.
  UPDATE public.lab_blood_group_cards
  SET revoked_at = now(), revoke_reason = left(_reason, 500)
  WHERE _id = ANY (determination_ids) AND revoked_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_blood_group_determination(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_blood_group_determination(uuid, text) TO authenticated;

-- Two determinations agree when ABO and RH1 are equal and no phenotype
-- antigen is positive in one and negative in the other.
CREATE OR REPLACE FUNCTION public.blood_group_concordant(a public.lab_blood_group_determinations, b public.lab_blood_group_determinations)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT a.abo = b.abo AND a.rhd = b.rhd
     AND (a.rh_c_upper IS NULL OR b.rh_c_upper IS NULL OR a.rh_c_upper = b.rh_c_upper)
     AND (a.rh_c IS NULL OR b.rh_c IS NULL OR a.rh_c = b.rh_c)
     AND (a.rh_e_upper IS NULL OR b.rh_e_upper IS NULL OR a.rh_e_upper = b.rh_e_upper)
     AND (a.rh_e IS NULL OR b.rh_e IS NULL OR a.rh_e = b.rh_e)
     AND (a.kel1 IS NULL OR b.kel1 IS NULL OR a.kel1 = b.kel1);
$$;

/**
 * Issues the blood group card of a patient from the validated determinations
 * of this lab: "definitive" with two concordant determinations on two
 * distinct samples, "provisional" with one. Any discordance stops it.
 */
CREATE OR REPLACE FUNCTION public.issue_blood_group_card(_patient_id uuid, _clinic_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _dets public.lab_blood_group_determinations[];
  _first public.lab_blood_group_determinations;
  _second public.lab_blood_group_determinations;
  _d public.lab_blood_group_determinations;
  _rai public.lab_blood_group_determinations;
  _p public.patients;
  _id uuid;
  _number text;
BEGIN
  IF NOT public.is_lab_staff_of(_clinic_id, auth.uid()) OR NOT public.has_role(auth.uid(), 'lab_biologist') THEN
    RAISE EXCEPTION 'lab_err_biologist_only' USING ERRCODE = '42501';
  END IF;
  SELECT array_agg(d ORDER BY d.performed_at DESC) INTO _dets
  FROM public.lab_blood_group_determinations d
  WHERE d.patient_id = _patient_id AND d.clinic_id = _clinic_id AND d.status = 'validated';
  IF _dets IS NULL THEN
    RAISE EXCEPTION 'lab_err_bg_no_determination' USING ERRCODE = '22023';
  END IF;
  _first := _dets[1];
  FOREACH _d IN ARRAY _dets LOOP
    IF NOT public.blood_group_concordant(_first, _d) THEN
      RAISE EXCEPTION 'lab_err_bg_discordant' USING ERRCODE = '22023';
    END IF;
    IF _second.id IS NULL AND _d.sample_id <> _first.sample_id THEN
      _second := _d;
    END IF;
  END LOOP;
  -- Most recent antibody screen, if any.
  SELECT * INTO _rai FROM unnest(_dets) x WHERE x.antibody_screen IS NOT NULL ORDER BY x.performed_at DESC LIMIT 1;
  SELECT * INTO _p FROM public.patients WHERE id = _patient_id;

  _number := 'BG-' || to_char(now() AT TIME ZONE 'Africa/Algiers', 'YYYY') || '-'
             || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.lab_blood_group_cards (
    card_number, clinic_id, patient_id, status, determination_ids, abo, rhd,
    rh_c_upper, rh_c, rh_e_upper, rh_e, kel1, antibody_screen, antibody_identity, antibody_screen_at,
    patient_name, patient_birth_date, patient_sex, issued_by)
  VALUES (
    _number, _clinic_id, _patient_id,
    CASE WHEN _second.id IS NULL THEN 'provisional' ELSE 'definitive' END,
    CASE WHEN _second.id IS NULL THEN ARRAY[_first.id] ELSE ARRAY[_first.id, _second.id] END,
    _first.abo, _first.rhd,
    coalesce(_first.rh_c_upper, _second.rh_c_upper), coalesce(_first.rh_c, _second.rh_c),
    coalesce(_first.rh_e_upper, _second.rh_e_upper), coalesce(_first.rh_e, _second.rh_e),
    coalesce(_first.kel1, _second.kel1),
    _rai.antibody_screen, _rai.antibody_identity, _rai.performed_at,
    _p.full_name, _p.date_of_birth, _p.gender, auth.uid())
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;
REVOKE ALL ON FUNCTION public.issue_blood_group_card(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_blood_group_card(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_blood_group_card(_card_id uuid, _reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(length(btrim(_reason)), 0) < 3 THEN
    RAISE EXCEPTION 'lab_err_reason_required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_blood_group_cards c
  SET revoked_at = now(), revoke_reason = left(_reason, 500)
  WHERE c.id = _card_id AND c.revoked_at IS NULL
    AND public.is_lab_staff_of(c.clinic_id, auth.uid()) AND public.has_role(auth.uid(), 'lab_biologist');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lab_err_biologist_only' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_blood_group_card(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_blood_group_card(uuid, text) TO authenticated;
