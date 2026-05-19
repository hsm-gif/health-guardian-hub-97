
-- 1. Extend platform_ads
ALTER TABLE public.platform_ads
  ADD COLUMN IF NOT EXISTS ad_type text NOT NULL DEFAULT 'platform',
  ADD COLUMN IF NOT EXISTS target_roles text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_specialties text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_cities text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_keywords text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_interests text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS display_seconds integer NOT NULL DEFAULT 8,
  ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_budget numeric,
  ADD COLUMN IF NOT EXISTS total_budget numeric,
  ADD COLUMN IF NOT EXISTS cost_per_view numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_per_click numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS sponsored_post_id uuid;

-- 2. ad_packages
CREATE TABLE IF NOT EXISTS public.ad_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  duration_days integer NOT NULL DEFAULT 7,
  impressions integer NOT NULL DEFAULT 1000,
  price numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ad_packages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active packages" ON public.ad_packages
  FOR SELECT USING (active = true OR has_role(auth.uid(), 'platform_admin'::app_role));
CREATE POLICY "Admin manages packages" ON public.ad_packages
  FOR ALL USING (has_role(auth.uid(), 'platform_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'::app_role));
CREATE TRIGGER trg_ad_packages_updated BEFORE UPDATE ON public.ad_packages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. sponsored_posts
CREATE TABLE IF NOT EXISTS public.sponsored_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  package_id uuid REFERENCES public.ad_packages(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft',
  budget_amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  impressions_paid integer NOT NULL DEFAULT 0,
  impressions_served integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  target_roles text[] NOT NULL DEFAULT '{}',
  target_cities text[] NOT NULL DEFAULT '{}',
  target_keywords text[] NOT NULL DEFAULT '{}',
  starts_at timestamptz,
  ends_at timestamptz,
  rejection_reason text,
  reviewer_id uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sponsored_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages own sponsored" ON public.sponsored_posts
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Admin manages sponsored" ON public.sponsored_posts
  FOR ALL USING (has_role(auth.uid(), 'platform_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'::app_role));
CREATE POLICY "Public reads active sponsored" ON public.sponsored_posts
  FOR SELECT USING (
    status = 'active' AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now())
  );
CREATE TRIGGER trg_sponsored_posts_updated BEFORE UPDATE ON public.sponsored_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX idx_sponsored_posts_status ON public.sponsored_posts(status);
CREATE INDEX idx_sponsored_posts_owner ON public.sponsored_posts(owner_id);

-- 4. ad_orders
CREATE TABLE IF NOT EXISTS public.ad_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  sponsored_post_id uuid REFERENCES public.sponsored_posts(id) ON DELETE CASCADE,
  platform_ad_id uuid REFERENCES public.platform_ads(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.ad_packages(id) ON DELETE SET NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  status text NOT NULL DEFAULT 'pending',
  provider text NOT NULL DEFAULT 'manual',
  provider_ref text,
  payment_proof_path text,
  paid_at timestamptz,
  reviewer_id uuid,
  reviewer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ad_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own orders" ON public.ad_orders
  FOR SELECT USING (user_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role));
CREATE POLICY "Owner inserts orders" ON public.ad_orders
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates pending orders" ON public.ad_orders
  FOR UPDATE USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admin manages orders" ON public.ad_orders
  FOR ALL USING (has_role(auth.uid(), 'platform_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'::app_role));
CREATE TRIGGER trg_ad_orders_updated BEFORE UPDATE ON public.ad_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. ad_impressions
CREATE TABLE IF NOT EXISTS public.ad_impressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id uuid NOT NULL,
  ad_kind text NOT NULL DEFAULT 'platform',
  user_id uuid,
  surface text NOT NULL DEFAULT 'feed',
  session_id text,
  shown_at timestamptz NOT NULL DEFAULT now(),
  was_clicked boolean NOT NULL DEFAULT false,
  click_at timestamptz
);
ALTER TABLE public.ad_impressions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated inserts impressions" ON public.ad_impressions
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Anon inserts impressions" ON public.ad_impressions
  FOR INSERT TO anon WITH CHECK (user_id IS NULL);
CREATE POLICY "Admin reads impressions" ON public.ad_impressions
  FOR SELECT USING (has_role(auth.uid(), 'platform_admin'::app_role));
CREATE INDEX idx_ad_impressions_ad ON public.ad_impressions(ad_id, shown_at DESC);

-- 6. ad_clicks
CREATE TABLE IF NOT EXISTS public.ad_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  impression_id uuid REFERENCES public.ad_impressions(id) ON DELETE SET NULL,
  ad_id uuid NOT NULL,
  user_id uuid,
  link_url text,
  clicked_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ad_clicks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated inserts clicks" ON public.ad_clicks
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Anon inserts clicks" ON public.ad_clicks
  FOR INSERT TO anon WITH CHECK (user_id IS NULL);
CREATE POLICY "Admin reads clicks" ON public.ad_clicks
  FOR SELECT USING (has_role(auth.uid(), 'platform_admin'::app_role));

-- 7. user_interest_profile
CREATE TABLE IF NOT EXISTS public.user_interest_profile (
  user_id uuid PRIMARY KEY,
  interests jsonb NOT NULL DEFAULT '{}'::jsonb,
  top_specialties text[] NOT NULL DEFAULT '{}',
  last_searches text[] NOT NULL DEFAULT '{}',
  last_viewed_posts uuid[] NOT NULL DEFAULT '{}',
  personalization_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_interest_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User manages own interests" ON public.user_interest_profile
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER trg_user_interest_updated BEFORE UPDATE ON public.user_interest_profile
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. waiting_room_playlists
CREATE TABLE IF NOT EXISTS public.waiting_room_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid,
  slug text UNIQUE,
  name text NOT NULL,
  transition text NOT NULL DEFAULT 'fade',
  loop boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.waiting_room_playlists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active playlists" ON public.waiting_room_playlists
  FOR SELECT USING (active = true OR has_role(auth.uid(), 'platform_admin'::app_role));
CREATE POLICY "Admin manages playlists" ON public.waiting_room_playlists
  FOR ALL USING (
    has_role(auth.uid(), 'platform_admin'::app_role)
    OR (clinic_id IS NOT NULL AND clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
  )
  WITH CHECK (
    has_role(auth.uid(), 'platform_admin'::app_role)
    OR (clinic_id IS NOT NULL AND clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
  );
CREATE TRIGGER trg_waiting_playlists_updated BEFORE UPDATE ON public.waiting_room_playlists
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. waiting_room_playlist_items
CREATE TABLE IF NOT EXISTS public.waiting_room_playlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid NOT NULL REFERENCES public.waiting_room_playlists(id) ON DELETE CASCADE,
  ad_id uuid NOT NULL REFERENCES public.platform_ads(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  duration_seconds integer NOT NULL DEFAULT 8,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.waiting_room_playlist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads playlist items" ON public.waiting_room_playlist_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.waiting_room_playlists p WHERE p.id = playlist_id AND (p.active = true OR has_role(auth.uid(), 'platform_admin'::app_role)))
  );
CREATE POLICY "Admin manages playlist items" ON public.waiting_room_playlist_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.waiting_room_playlists p WHERE p.id = playlist_id AND (
      has_role(auth.uid(), 'platform_admin'::app_role)
      OR (p.clinic_id IS NOT NULL AND clinic_member_has_role(p.clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
    ))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.waiting_room_playlists p WHERE p.id = playlist_id AND (
      has_role(auth.uid(), 'platform_admin'::app_role)
      OR (p.clinic_id IS NOT NULL AND clinic_member_has_role(p.clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
    ))
  );

-- 10. Storage bucket for payment proofs
INSERT INTO storage.buckets (id, name, public) VALUES ('ads-payment-proofs', 'ads-payment-proofs', false)
  ON CONFLICT (id) DO NOTHING;
CREATE POLICY "User uploads own proof" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ads-payment-proofs' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "User reads own proof" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'ads-payment-proofs' AND (auth.uid()::text = (storage.foldername(name))[1] OR has_role(auth.uid(), 'platform_admin'::app_role)));

-- 11. Seed packages
INSERT INTO public.ad_packages (name, description, duration_days, impressions, price, currency, sort_order)
VALUES
  ('Découverte', '7 jours · 5 000 impressions', 7, 5000, 2000, 'DZD', 1),
  ('Standard', '15 jours · 15 000 impressions', 15, 15000, 5000, 'DZD', 2),
  ('Premium', '30 jours · 40 000 impressions', 30, 40000, 12000, 'DZD', 3)
ON CONFLICT DO NOTHING;
