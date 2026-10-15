-- Printing a prescription for a doctor (receptionist, nurse): the printed
-- header and footer are the doctor's, not the person printing. Returns only
-- what appears on the ordonnance, and only to the doctor himself, his
-- receptionist or a nurse of his clinic.
CREATE OR REPLACE FUNCTION public.prescription_print_header(_doctor_id uuid)
RETURNS TABLE (
  full_name text, specialty text, clinic_name text, clinic_address text, phone text,
  prescription_header text, prescription_footer text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.full_name, p.specialty, p.clinic_name, p.clinic_address, p.phone,
         p.prescription_header, p.prescription_footer
  FROM public.profiles p
  WHERE p.id = _doctor_id
    AND (_doctor_id = auth.uid()
         OR public.is_assistant_of(_doctor_id, auth.uid())
         OR public.nurse_sees_doctor(_doctor_id, auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.prescription_print_header(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prescription_print_header(uuid) TO authenticated;
