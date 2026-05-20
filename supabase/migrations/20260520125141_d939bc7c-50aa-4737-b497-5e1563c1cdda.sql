
CREATE TABLE public.storefront_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'general',
  preview_image_url text,
  theme jsonb NOT NULL DEFAULT '{}'::jsonb,
  layout jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.storefront_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "templates_public_read" ON public.storefront_templates
  FOR SELECT USING (is_active = true);
CREATE POLICY "templates_admin_all" ON public.storefront_templates
  FOR ALL USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_storefront_templates_updated
  BEFORE UPDATE ON public.storefront_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.storefronts ADD COLUMN IF NOT EXISTS template_slug text;

INSERT INTO public.storefront_templates (slug, name, description, category, theme, layout, sort_order) VALUES
  ('minimal', 'Minimal', 'Ultra épuré, typographie soignée, idéal pour services premium', 'general',
    '{"hero":"bg-background","accent":"slate","radius":"sm"}'::jsonb,
    '{"sections":["hero","price","benefits","description","faq","contact"]}'::jsonb, 1),
  ('bold', 'Bold', 'Couleurs vives, CTA proéminents, orienté conversion', 'commerce',
    '{"hero":"gradient-primary","accent":"primary","radius":"lg"}'::jsonb,
    '{"sections":["hero","price","benefits","gallery","faq","reviews"]}'::jsonb, 2),
  ('editorial', 'Editorial', 'Style magazine, photos grand format, storytelling', 'service',
    '{"hero":"image-full","accent":"neutral","radius":"none"}'::jsonb,
    '{"sections":["hero","description","gallery","benefits","price","contact"]}'::jsonb, 3),
  ('boutique', 'Boutique', 'Élégant, parfait pour cosmétiques et produits de soin', 'commerce',
    '{"hero":"split","accent":"rose","radius":"md"}'::jsonb,
    '{"sections":["hero","gallery","price","benefits","reviews","faq"]}'::jsonb, 4),
  ('clinical', 'Clinical', 'Sobre et professionnel, pour services médicaux', 'medical',
    '{"hero":"bg-blue-50","accent":"blue","radius":"md"}'::jsonb,
    '{"sections":["hero","benefits","description","price","faq","contact"]}'::jsonb, 5),
  ('wellness', 'Wellness', 'Chaleureux et apaisant, bien-être et soins doux', 'medical',
    '{"hero":"bg-green-50","accent":"green","radius":"lg"}'::jsonb,
    '{"sections":["hero","description","benefits","gallery","reviews","faq"]}'::jsonb, 6);

CREATE TYPE storefront_event_type AS ENUM ('view','product_view','add_to_cart','checkout_start','purchase');

CREATE TABLE public.storefront_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid NOT NULL REFERENCES public.storefronts(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  visitor_id text,
  event_type storefront_event_type NOT NULL,
  order_id uuid,
  amount_cents int,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  variant_id uuid,
  user_agent_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sf_events_sf_created ON public.storefront_events(storefront_id, created_at DESC);
CREATE INDEX idx_sf_events_sf_type ON public.storefront_events(storefront_id, event_type, created_at DESC);
CREATE INDEX idx_sf_events_session ON public.storefront_events(storefront_id, session_id);

ALTER TABLE public.storefront_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "events_owner_read" ON public.storefront_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.storefronts s
            WHERE s.id = storefront_events.storefront_id AND s.owner_id = auth.uid())
  );

CREATE TYPE storefront_experiment_status AS ENUM ('draft','running','paused','ended');

CREATE TABLE public.storefront_experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storefront_id uuid NOT NULL REFERENCES public.storefronts(id) ON DELETE CASCADE,
  name text NOT NULL,
  hypothesis text,
  status storefront_experiment_status NOT NULL DEFAULT 'draft',
  started_at timestamptz,
  ended_at timestamptz,
  winner_variant_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sf_exp_sf ON public.storefront_experiments(storefront_id);
ALTER TABLE public.storefront_experiments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exp_owner_all" ON public.storefront_experiments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.storefronts s
            WHERE s.id = storefront_experiments.storefront_id AND s.owner_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.storefronts s
            WHERE s.id = storefront_experiments.storefront_id AND s.owner_id = auth.uid())
  );
CREATE POLICY "exp_public_running" ON public.storefront_experiments
  FOR SELECT USING (status = 'running');
CREATE TRIGGER trg_sf_exp_updated BEFORE UPDATE ON public.storefront_experiments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.storefront_experiment_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id uuid NOT NULL REFERENCES public.storefront_experiments(id) ON DELETE CASCADE,
  key text NOT NULL,
  is_control boolean NOT NULL DEFAULT false,
  overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  traffic_weight int NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (experiment_id, key)
);
CREATE INDEX idx_sf_exp_var_exp ON public.storefront_experiment_variants(experiment_id);
ALTER TABLE public.storefront_experiment_variants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "var_owner_all" ON public.storefront_experiment_variants
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.storefront_experiments e
            JOIN public.storefronts s ON s.id = e.storefront_id
            WHERE e.id = storefront_experiment_variants.experiment_id
              AND s.owner_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.storefront_experiments e
            JOIN public.storefronts s ON s.id = e.storefront_id
            WHERE e.id = storefront_experiment_variants.experiment_id
              AND s.owner_id = auth.uid())
  );
CREATE POLICY "var_public_running" ON public.storefront_experiment_variants
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.storefront_experiments e
            WHERE e.id = storefront_experiment_variants.experiment_id
              AND e.status = 'running')
  );

ALTER TABLE public.storefronts
  ADD COLUMN IF NOT EXISTS meta_pixel_id text,
  ADD COLUMN IF NOT EXISTS meta_capi_token text,
  ADD COLUMN IF NOT EXISTS google_ads_id text,
  ADD COLUMN IF NOT EXISTS google_ads_conversion_label text,
  ADD COLUMN IF NOT EXISTS ga4_measurement_id text,
  ADD COLUMN IF NOT EXISTS tracking_consent_mode text NOT NULL DEFAULT 'required'
    CHECK (tracking_consent_mode IN ('required','optional','disabled'));

CREATE OR REPLACE VIEW public.storefront_conversion_daily AS
SELECT
  storefront_id,
  date_trunc('day', created_at)::date AS day,
  COUNT(DISTINCT session_id) FILTER (WHERE event_type='view') AS visitors,
  COUNT(*) FILTER (WHERE event_type='view') AS views,
  COUNT(*) FILTER (WHERE event_type='product_view') AS product_views,
  COUNT(*) FILTER (WHERE event_type='add_to_cart') AS add_to_carts,
  COUNT(*) FILTER (WHERE event_type='checkout_start') AS checkouts,
  COUNT(*) FILTER (WHERE event_type='purchase') AS purchases,
  COALESCE(SUM(amount_cents) FILTER (WHERE event_type='purchase'), 0) AS revenue_cents
FROM public.storefront_events
GROUP BY storefront_id, date_trunc('day', created_at);
