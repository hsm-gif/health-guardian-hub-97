-- 1. Replace overly permissive appointment INSERT policy
DROP POLICY IF EXISTS "Anyone can create appointment request" ON public.appointments;

CREATE POLICY "Anyone can create appointment request"
ON public.appointments
FOR INSERT
TO anon, authenticated
WITH CHECK (
  length(btrim(patient_name)) > 0
  AND length(btrim(patient_phone)) > 0
  AND doctor_id IS NOT NULL
  AND requested_at > (now() - interval '1 day')
  AND status = 'pending'
);

-- 2. Lock down SECURITY DEFINER functions: revoke from PUBLIC and roles
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user_roles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;

-- has_role is referenced by RLS policies executed as the calling role.
-- Grant execute back ONLY to authenticated so RLS using has_role() keeps working,
-- while keeping it unavailable to anonymous callers.
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;