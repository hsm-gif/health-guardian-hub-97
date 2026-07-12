
-- 1) Fix mutable search_path on touch_updated_at
ALTER FUNCTION public.touch_updated_at() SET search_path = public;

-- 2) profiles: restrict public read to safe columns via a view
DROP POLICY IF EXISTS "Public can view doctor profile basics" ON public.profiles;

CREATE OR REPLACE VIEW public.public_profiles
WITH (security_invoker = false) AS
SELECT
  id, full_name, avatar_url, bio, specialty,
  clinic_name, clinic_address, clinic_lat, clinic_lng,
  country, city, region, website, years_experience,
  specialties, equipment, certifications, products, services,
  languages, verified_badge, verification_status, accept_messages,
  created_at
FROM public.profiles;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- 3) waiting_room_queue: remove public PII exposure; expose safe columns via a view
DROP POLICY IF EXISTS "Public can view active queue" ON public.waiting_room_queue;

CREATE OR REPLACE VIEW public.waiting_room_queue_public
WITH (security_invoker = false) AS
SELECT id, clinic_id, ticket_number, status, called_at
FROM public.waiting_room_queue
WHERE status IN ('waiting','called','serving');

GRANT SELECT ON public.waiting_room_queue_public TO anon, authenticated;
