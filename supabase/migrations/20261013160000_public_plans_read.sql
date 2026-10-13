-- Public pricing page: visitors (anon) must be able to read active plans.
-- The existing policy calls has_role(), which anon is not allowed to execute,
-- so every anonymous read failed with "permission denied for function has_role".
-- Split it per role so anon never evaluates has_role().

DROP POLICY IF EXISTS "plans_read_all" ON public.subscription_plans;

DROP POLICY IF EXISTS "plans_public_read" ON public.subscription_plans;
CREATE POLICY "plans_public_read" ON public.subscription_plans
  FOR SELECT TO anon
  USING (active = true);

DROP POLICY IF EXISTS "plans_authenticated_read" ON public.subscription_plans;
CREATE POLICY "plans_authenticated_read" ON public.subscription_plans
  FOR SELECT TO authenticated
  USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));
