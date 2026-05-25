
-- 1. Notifications: prevent users from inserting notifications for other users
DROP POLICY IF EXISTS "Authenticated can insert notifications" ON public.notifications;
CREATE POLICY "Users insert own notifications"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- 2. Profiles: revoke sensitive columns from anon
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT (
  id, full_name, specialty, clinic_name, language, created_at, updated_at,
  avatar_url, bio, region, specialties, equipment, certifications, products,
  services, years_experience, languages, website, country, city,
  accept_messages, verification_status, verified_badge, verified_at,
  account_status
) ON public.profiles TO anon;

-- 3. Storefronts: revoke bank_details and meta_capi_token from anon
REVOKE SELECT ON public.storefronts FROM anon;
GRANT SELECT (
  id, owner_id, owner_role, kind, slug, title, subtitle, description_md,
  benefits, faq, hero_image_url, gallery, video_url, template, theme,
  price_cents, compare_at_cents, currency, stock, availability,
  service_duration_minutes, service_location, audience, payment_methods,
  seo, status, featured, views_count, orders_count, ai_brief,
  created_at, updated_at, template_slug,
  meta_pixel_id, google_ads_id, google_ads_conversion_label,
  ga4_measurement_id, tracking_consent_mode
) ON public.storefronts TO anon;

-- 4. Suppliers: revoke contact info from anon
REVOKE SELECT ON public.suppliers FROM anon;
GRANT SELECT (
  id, name, category, city, country, website, active, created_at, updated_at, owner_id
) ON public.suppliers TO anon;

-- 5. translation_cache: require authentication
DROP POLICY IF EXISTS "translation_cache_public_read" ON public.translation_cache;
CREATE POLICY "translation_cache_authenticated_read"
  ON public.translation_cache
  FOR SELECT
  TO authenticated
  USING (true);

-- 6. waiting_room_queue: hide patient_phone from anon
REVOKE SELECT ON public.waiting_room_queue FROM anon;
GRANT SELECT (
  id, clinic_id, ticket_number, patient_name, appointment_id, status,
  priority, called_at, served_at, done_at, created_at, updated_at, ticket_date
) ON public.waiting_room_queue TO anon;
