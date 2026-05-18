
-- Helper: check if a user is a member of a clinic, optionally with minimum role level
CREATE OR REPLACE FUNCTION public.is_clinic_member(_clinic_id uuid, _user_id uuid, _min_role public.clinic_member_role DEFAULT 'staff')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clinics c
    WHERE c.id = _clinic_id AND c.owner_id = _user_id
  )
  OR EXISTS (
    SELECT 1 FROM public.clinic_members m
    WHERE m.clinic_id = _clinic_id
      AND m.user_id = _user_id
      AND CASE _min_role
        WHEN 'staff'       THEN m.role IN ('staff','manager','admin','super_admin')
        WHEN 'manager'     THEN m.role IN ('manager','admin','super_admin')
        WHEN 'admin'       THEN m.role IN ('admin','super_admin')
        WHEN 'super_admin' THEN m.role = 'super_admin'
      END
  );
$$;

-- Helper: invite by email
CREATE OR REPLACE FUNCTION public.add_clinic_member_by_email(
  _clinic_id uuid,
  _email text,
  _role public.clinic_member_role
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_user uuid;
  new_id uuid;
BEGIN
  -- Only clinic owner (or existing super_admin) may invite
  IF NOT public.is_clinic_member(_clinic_id, auth.uid(), 'super_admin')
     AND NOT EXISTS (SELECT 1 FROM public.clinics WHERE id = _clinic_id AND owner_id = auth.uid())
  THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT id INTO target_user FROM auth.users WHERE lower(email) = lower(_email) LIMIT 1;
  IF target_user IS NULL THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;

  INSERT INTO public.clinic_members (clinic_id, user_id, role)
  VALUES (_clinic_id, target_user, _role)
  ON CONFLICT (clinic_id, user_id) DO UPDATE SET role = EXCLUDED.role
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- Ensure unique (clinic_id, user_id) for upsert above
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='clinic_members_clinic_user_uk'
  ) THEN
    CREATE UNIQUE INDEX clinic_members_clinic_user_uk
      ON public.clinic_members(clinic_id, user_id);
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.add_clinic_member_by_email(uuid, text, public.clinic_member_role) TO authenticated;

-- ============ RLS additions: clinic_members ============
ALTER TABLE public.clinic_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_select_team" ON public.clinic_members;
CREATE POLICY "members_select_team"
ON public.clinic_members FOR SELECT
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'));

DROP POLICY IF EXISTS "members_owner_manage" ON public.clinic_members;
CREATE POLICY "members_owner_manage"
ON public.clinic_members FOR ALL
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.clinics c WHERE c.id = clinic_id AND c.owner_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.clinics c WHERE c.id = clinic_id AND c.owner_id = auth.uid())
);

-- ============ RLS additions: clinic_inventory ============
ALTER TABLE public.clinic_inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "inventory_team_select" ON public.clinic_inventory;
CREATE POLICY "inventory_team_select"
ON public.clinic_inventory FOR SELECT
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'));

DROP POLICY IF EXISTS "inventory_team_write" ON public.clinic_inventory;
CREATE POLICY "inventory_team_write"
ON public.clinic_inventory FOR ALL
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'))
WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'manager'));

-- ============ RLS additions: clinic_services ============
ALTER TABLE public.clinic_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "services_team_write" ON public.clinic_services;
CREATE POLICY "services_team_write"
ON public.clinic_services FOR ALL
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'))
WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'manager'));

-- ============ RLS additions: clinic_revenues ============
ALTER TABLE public.clinic_revenues ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "revenues_team_select" ON public.clinic_revenues;
CREATE POLICY "revenues_team_select"
ON public.clinic_revenues FOR SELECT
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'));

DROP POLICY IF EXISTS "revenues_team_write" ON public.clinic_revenues;
CREATE POLICY "revenues_team_write"
ON public.clinic_revenues FOR ALL
TO authenticated
USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'))
WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'manager'));
