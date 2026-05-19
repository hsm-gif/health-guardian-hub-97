
-- Enums
DO $$ BEGIN
  CREATE TYPE public.storefront_kind AS ENUM ('product', 'service');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.storefront_status AS ENUM ('draft', 'published', 'archived', 'suspended');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.storefront_order_status AS ENUM ('pending', 'confirmed', 'paid', 'fulfilled', 'cancelled', 'refunded');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.storefront_payment_method AS ENUM ('on_site', 'bank_transfer', 'stripe');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Storefronts
CREATE TABLE public.storefronts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  owner_role text NOT NULL,
  kind public.storefront_kind NOT NULL,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  subtitle text,
  description_md text,
  benefits jsonb NOT NULL DEFAULT '[]'::jsonb,
  faq jsonb NOT NULL DEFAULT '[]'::jsonb,
  hero_image_url text,
  gallery jsonb NOT NULL DEFAULT '[]'::jsonb,
  video_url text,
  template text NOT NULL DEFAULT 'classic',
  theme jsonb NOT NULL DEFAULT '{}'::jsonb,
  price_cents integer NOT NULL DEFAULT 0,
  compare_at_cents integer,
  currency text NOT NULL DEFAULT 'DZD',
  stock integer,
  availability text NOT NULL DEFAULT 'in_stock',
  service_duration_minutes integer,
  service_location text,
  audience text[] NOT NULL DEFAULT ARRAY[]::text[],
  payment_methods public.storefront_payment_method[] NOT NULL DEFAULT ARRAY['on_site']::public.storefront_payment_method[],
  bank_details jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.storefront_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  views_count integer NOT NULL DEFAULT 0,
  orders_count integer NOT NULL DEFAULT 0,
  ai_brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_storefronts_owner ON public.storefronts(owner_id);
CREATE INDEX idx_storefronts_status ON public.storefronts(status) WHERE status = 'published';
CREATE INDEX idx_storefronts_kind ON public.storefronts(kind);

ALTER TABLE public.storefronts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Published storefronts are public"
  ON public.storefronts FOR SELECT
  USING (status = 'published' OR owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Owners insert own storefronts"
  ON public.storefronts FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners update own storefronts"
  ON public.storefronts FOR UPDATE
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Owners delete own storefronts"
  ON public.storefronts FOR DELETE
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_storefronts_updated
  BEFORE UPDATE ON public.storefronts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Orders
CREATE TABLE public.storefront_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid NOT NULL REFERENCES public.storefronts(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  buyer_id uuid,
  buyer_role text,
  buyer_name text NOT NULL,
  buyer_phone text NOT NULL,
  buyer_email text,
  delivery_address text,
  quantity integer NOT NULL DEFAULT 1,
  unit_price_cents integer NOT NULL,
  total_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'DZD',
  scheduled_at timestamptz,
  service_location text,
  notes text,
  status public.storefront_order_status NOT NULL DEFAULT 'pending',
  payment_method public.storefront_payment_method NOT NULL DEFAULT 'on_site',
  payment_proof_path text,
  stripe_session_id text,
  stripe_payment_intent text,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_storefront_orders_storefront ON public.storefront_orders(storefront_id);
CREATE INDEX idx_storefront_orders_owner ON public.storefront_orders(owner_id);
CREATE INDEX idx_storefront_orders_buyer ON public.storefront_orders(buyer_id);

ALTER TABLE public.storefront_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads own orders"
  ON public.storefront_orders FOR SELECT
  USING (owner_id = auth.uid() OR buyer_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Anyone authenticated can create order"
  ON public.storefront_orders FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Owner or admin updates order"
  ON public.storefront_orders FOR UPDATE
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_storefront_orders_updated
  BEFORE UPDATE ON public.storefront_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Reviews
CREATE TABLE public.storefront_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid NOT NULL REFERENCES public.storefronts(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_storefront_reviews_storefront ON public.storefront_reviews(storefront_id);

ALTER TABLE public.storefront_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved reviews are public"
  ON public.storefront_reviews FOR SELECT
  USING (approved = true OR reviewer_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Authenticated user creates review"
  ON public.storefront_reviews FOR INSERT
  WITH CHECK (reviewer_id = auth.uid());

CREATE POLICY "Admin moderates reviews"
  ON public.storefront_reviews FOR UPDATE
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- AI logs
CREATE TABLE public.storefront_ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid REFERENCES public.storefronts(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  kind text NOT NULL,
  prompt jsonb,
  response jsonb,
  model text,
  duration_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_storefront_ai_logs_owner ON public.storefront_ai_logs(owner_id);

ALTER TABLE public.storefront_ai_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads own AI logs"
  ON public.storefront_ai_logs FOR SELECT
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));

-- Buckets
INSERT INTO storage.buckets (id, name, public)
  VALUES ('storefront-media', 'storefront-media', true)
  ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
  VALUES ('storefront-proofs', 'storefront-proofs', false)
  ON CONFLICT (id) DO NOTHING;

-- Storage policies — storefront-media (public read, owner writes own folder)
CREATE POLICY "Storefront media is public"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'storefront-media');

CREATE POLICY "Owner uploads to own folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'storefront-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Owner updates own media"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'storefront-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Owner deletes own media"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'storefront-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Storage policies — storefront-proofs (private; buyer or storefront owner)
CREATE POLICY "Buyer uploads proof"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'storefront-proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Buyer reads own proof"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'storefront-proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
