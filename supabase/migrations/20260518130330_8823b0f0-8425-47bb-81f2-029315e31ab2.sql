
CREATE TABLE public.clinic_doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL,
  specialty text,
  is_owner boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, doctor_id)
);

CREATE INDEX idx_clinic_doctors_clinic ON public.clinic_doctors(clinic_id);
CREATE INDEX idx_clinic_doctors_doctor ON public.clinic_doctors(doctor_id);

ALTER TABLE public.clinic_doctors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads active affiliations"
  ON public.clinic_doctors FOR SELECT
  USING (
    status = 'active'
    OR doctor_id = auth.uid()
    OR public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[])
  );

CREATE POLICY "Doctor requests own affiliation"
  ON public.clinic_doctors FOR INSERT
  WITH CHECK (doctor_id = auth.uid());

CREATE POLICY "Clinic admins add affiliation"
  ON public.clinic_doctors FOR INSERT
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));

CREATE POLICY "Doctor updates own affiliation"
  ON public.clinic_doctors FOR UPDATE
  USING (doctor_id = auth.uid())
  WITH CHECK (doctor_id = auth.uid());

CREATE POLICY "Clinic admins update affiliation"
  ON public.clinic_doctors FOR UPDATE
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));

CREATE POLICY "Doctor removes own affiliation"
  ON public.clinic_doctors FOR DELETE
  USING (doctor_id = auth.uid());

CREATE POLICY "Clinic admins remove affiliation"
  ON public.clinic_doctors FOR DELETE
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));

CREATE TRIGGER trg_clinic_doctors_updated_at
  BEFORE UPDATE ON public.clinic_doctors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.add_clinic_owner_affiliation()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.clinic_doctors (clinic_id, doctor_id, is_owner, status)
  VALUES (NEW.id, NEW.owner_id, true, 'active')
  ON CONFLICT (clinic_id, doctor_id) DO UPDATE SET is_owner = true, status = 'active';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_clinics_owner_affiliation
  AFTER INSERT ON public.clinics
  FOR EACH ROW EXECUTE FUNCTION public.add_clinic_owner_affiliation();

INSERT INTO public.clinic_doctors (clinic_id, doctor_id, is_owner, status)
SELECT id, owner_id, true, 'active' FROM public.clinics
ON CONFLICT (clinic_id, doctor_id) DO NOTHING;
