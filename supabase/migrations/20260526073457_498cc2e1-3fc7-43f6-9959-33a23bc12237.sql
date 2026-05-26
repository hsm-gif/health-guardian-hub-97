
-- Lock down search_path on user-defined functions
ALTER FUNCTION public.generate_rfq_number() SET search_path = public;
ALTER FUNCTION public.realtime_topic_clinic_id() SET search_path = public, realtime;
ALTER FUNCTION public.realtime_topic_conversation_id() SET search_path = public, realtime;

-- Restrict payment_provider_secrets to platform admins only (service role bypasses RLS)
DROP POLICY IF EXISTS "payment_provider_secrets_admin_only" ON public.payment_provider_secrets;
CREATE POLICY "payment_provider_secrets_admin_only"
ON public.payment_provider_secrets
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'platform_admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'platform_admin'::public.app_role));

-- Tighten ad telemetry INSERT policies: require user_id to match caller (or be null for anon-equivalent)
DROP POLICY IF EXISTS "Authenticated inserts impressions" ON public.ad_impressions;
CREATE POLICY "ad_impressions_insert_own"
ON public.ad_impressions
FOR INSERT
TO authenticated
WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Authenticated inserts clicks" ON public.ad_clicks;
CREATE POLICY "ad_clicks_insert_own"
ON public.ad_clicks
FOR INSERT
TO authenticated
WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "ad_events_insert_any" ON public.ad_events;
CREATE POLICY "ad_events_insert_own"
ON public.ad_events
FOR INSERT
TO authenticated
WITH CHECK (user_id IS NULL OR user_id = auth.uid());
