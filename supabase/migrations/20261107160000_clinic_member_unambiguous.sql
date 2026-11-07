-- P3 / E2 (docs/PLAN-PERFECTIONNEMENT.md), found by the first restore
-- exercise (npm run db:restore): three policies call is_clinic_member with
-- two arguments, while the function exists in two versions, (uuid, uuid) and
-- (uuid, uuid, clinic_member_role DEFAULT 'staff'). The live base keeps them
-- (created before the second version), but a base restored from a backup
-- cannot recreate them: "function is_clinic_member(uuid, uuid) is not
-- unique", and the three rules were silently missing.
--
-- They now call the three-argument version with 'staff' (any member role, as
-- the two-argument version did), and the two-argument version, no longer
-- used, is removed so the ambiguity cannot come back.

ALTER POLICY "Public can view active clinics" ON public.clinics
  USING (active = true OR owner_id = auth.uid()
         OR public.is_clinic_member(id, auth.uid(), 'staff'::public.clinic_member_role));

ALTER POLICY "Members of clinic can view membership" ON public.clinic_members
  USING (user_id = auth.uid()
         OR public.is_clinic_member(clinic_id, auth.uid(), 'staff'::public.clinic_member_role));

ALTER POLICY "Public can view active services" ON public.clinic_services
  USING (active = true
         OR public.is_clinic_member(clinic_id, auth.uid(), 'staff'::public.clinic_member_role));

DROP FUNCTION IF EXISTS public.is_clinic_member(uuid, uuid);
