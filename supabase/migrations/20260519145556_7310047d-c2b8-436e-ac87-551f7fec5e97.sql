
-- ============ PLANS ============
CREATE TABLE public.subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  name_ar text,
  description text,
  description_ar text,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  text_tokens_monthly bigint,
  image_count_monthly integer,
  video_seconds_monthly integer,
  max_storefronts integer,
  allowed_models text[] NOT NULL DEFAULT '{}',
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plans_read_all" ON public.subscription_plans FOR SELECT USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "plans_admin_write" ON public.subscription_plans FOR ALL USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_plans_updated BEFORE UPDATE ON public.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ USER SUBSCRIPTIONS ============
CREATE TABLE public.user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  plan_code text NOT NULL DEFAULT 'free' REFERENCES public.subscription_plans(code),
  status text NOT NULL DEFAULT 'active',
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  payment_method text,
  last_payment_proof_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "subs_self_read" ON public.user_subscriptions FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "subs_admin_write" ON public.user_subscriptions FOR ALL USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "subs_self_insert" ON public.user_subscriptions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_subs_updated BEFORE UPDATE ON public.user_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create free subscription on new profile
CREATE OR REPLACE FUNCTION public.handle_new_user_subscription()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_subscriptions (user_id, plan_code)
  VALUES (NEW.id, 'free')
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_profile_new_sub AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_subscription();

-- ============ USAGE COUNTERS ============
CREATE TABLE public.ai_usage_counters (
  user_id uuid NOT NULL,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  text_tokens_used bigint NOT NULL DEFAULT 0,
  image_count_used integer NOT NULL DEFAULT 0,
  video_seconds_used integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period_start)
);
ALTER TABLE public.ai_usage_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "counters_self_read" ON public.ai_usage_counters FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));

-- ============ USAGE LOGS ============
CREATE TABLE public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  feature text NOT NULL,
  model text,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  image_count integer NOT NULL DEFAULT 0,
  video_seconds integer NOT NULL DEFAULT 0,
  cost_estimate_cents integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_logs_user ON public.ai_usage_logs(user_id, created_at DESC);
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "logs_self_read" ON public.ai_usage_logs FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));

-- ============ PAYMENTS ============
CREATE TABLE public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  plan_code text NOT NULL REFERENCES public.subscription_plans(code),
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'DZD',
  payment_method text NOT NULL,
  proof_url text,
  status text NOT NULL DEFAULT 'pending',
  reviewed_by uuid,
  reviewed_at timestamptz,
  period_granted_start timestamptz,
  period_granted_end timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pay_self_read" ON public.subscription_payments FOR SELECT USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "pay_self_insert" ON public.subscription_payments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "pay_admin_write" ON public.subscription_payments FOR ALL USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_pay_updated BEFORE UPDATE ON public.subscription_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ AI SETTINGS ============
CREATE TABLE public.platform_ai_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  model_code text NOT NULL UNIQUE,
  kind text NOT NULL DEFAULT 'text',
  display_name text,
  input_cost_per_1k_cents numeric(10,4) DEFAULT 0,
  output_cost_per_1k_cents numeric(10,4) DEFAULT 0,
  image_cost_cents integer DEFAULT 0,
  video_cost_per_sec_cents integer DEFAULT 0,
  default_for_plan text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_ai_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ais_read_auth" ON public.platform_ai_settings FOR SELECT TO authenticated USING (active = true OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "ais_admin_write" ON public.platform_ai_settings FOR ALL USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_ais_updated BEFORE UPDATE ON public.platform_ai_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ STORAGE ============
INSERT INTO storage.buckets (id, name, public) VALUES ('subscription-proofs', 'subscription-proofs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "sub_proofs_owner_rw" ON storage.objects FOR ALL
  USING (bucket_id = 'subscription-proofs' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'subscription-proofs' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "sub_proofs_admin_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'subscription-proofs' AND public.has_role(auth.uid(), 'platform_admin'));

-- ============ SEED PLANS ============
INSERT INTO public.subscription_plans (code, name, name_ar, description, description_ar, price_cents, currency, text_tokens_monthly, image_count_monthly, video_seconds_monthly, max_storefronts, allowed_models, sort_order) VALUES
  ('free', 'Free', 'مجاني', 'Découvrir la plateforme', 'اكتشف المنصة', 0, 'DZD', 20000, 10, 0, 1, ARRAY['google/gemini-2.5-flash-lite','google/gemini-3.1-flash-image-preview'], 1),
  ('pro',  'Pro',  'احترافي', 'Pour les professionnels actifs', 'للمحترفين النشطين', 250000, 'DZD', 500000, 200, 30, 10, ARRAY['google/gemini-2.5-flash-lite','google/gemini-3-flash-preview','openai/gpt-5-mini','google/gemini-3.1-flash-image-preview'], 2),
  ('max',  'Max',  'بدون حدود', 'Usage intensif sans limite', 'استخدام مكثف بلا حدود', 800000, 'DZD', NULL, NULL, 600, NULL, ARRAY['google/gemini-2.5-flash-lite','google/gemini-3-flash-preview','google/gemini-3.1-pro-preview','openai/gpt-5','openai/gpt-5-mini','google/gemini-3.1-flash-image-preview','google/gemini-3-pro-image-preview'], 3);

-- ============ SEED AI SETTINGS ============
INSERT INTO public.platform_ai_settings (provider, model_code, kind, display_name, input_cost_per_1k_cents, output_cost_per_1k_cents, image_cost_cents, default_for_plan, sort_order) VALUES
  ('lovable', 'google/gemini-2.5-flash-lite', 'text', 'Gemini 2.5 Flash Lite', 0.1, 0.4, 0, 'free', 1),
  ('lovable', 'google/gemini-3-flash-preview', 'text', 'Gemini 3 Flash', 0.5, 2.0, 0, 'pro', 2),
  ('lovable', 'google/gemini-3.1-pro-preview', 'text', 'Gemini 3.1 Pro', 5.0, 20.0, 0, 'max', 3),
  ('lovable', 'openai/gpt-5-mini', 'text', 'GPT-5 mini', 0.5, 2.0, 0, NULL, 4),
  ('lovable', 'openai/gpt-5', 'text', 'GPT-5', 10.0, 40.0, 0, NULL, 5),
  ('lovable', 'google/gemini-3.1-flash-image-preview', 'image', 'Gemini Image Flash', 0, 0, 4, 'pro', 6),
  ('lovable', 'google/gemini-3-pro-image-preview', 'image', 'Gemini Image Pro', 0, 0, 20, 'max', 7);

-- Backfill: ensure all existing profiles have a free subscription
INSERT INTO public.user_subscriptions (user_id, plan_code)
SELECT p.id, 'free' FROM public.profiles p
WHERE NOT EXISTS (SELECT 1 FROM public.user_subscriptions s WHERE s.user_id = p.id);
