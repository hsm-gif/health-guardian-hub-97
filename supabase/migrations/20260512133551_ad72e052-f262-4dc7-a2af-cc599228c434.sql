GRANT USAGE ON TYPE public.app_role TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_patient_owner(uuid) TO anon, authenticated;