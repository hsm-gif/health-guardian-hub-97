
-- Helper trigger (created if missing)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ SET search_path = public;

-- =========================================
-- P1-4
-- =========================================
CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['read']::text[],
  rate_limit_per_min integer NOT NULL DEFAULT 60,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_api_keys_owner ON public.api_keys(owner_user_id) WHERE revoked_at IS NULL;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages own api keys" ON public.api_keys FOR ALL TO authenticated
  USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());
CREATE POLICY "Platform admin reads all api keys" ON public.api_keys FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.api_key_usage (
  api_key_id uuid NOT NULL REFERENCES public.api_keys(id) ON DELETE CASCADE,
  minute_bucket timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (api_key_id, minute_bucket)
);
CREATE INDEX IF NOT EXISTS idx_api_key_usage_bucket ON public.api_key_usage(minute_bucket);
ALTER TABLE public.api_key_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own usage" ON public.api_key_usage FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.api_keys k WHERE k.id = api_key_id AND k.owner_user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.webhook_endpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url text NOT NULL,
  secret text NOT NULL,
  events text[] NOT NULL DEFAULT ARRAY[]::text[],
  active boolean NOT NULL DEFAULT true,
  failure_count integer NOT NULL DEFAULT 0,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_owner ON public.webhook_endpoints(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_active ON public.webhook_endpoints(active) WHERE active;
ALTER TABLE public.webhook_endpoints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages own webhooks" ON public.webhook_endpoints FOR ALL TO authenticated
  USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id uuid NOT NULL REFERENCES public.webhook_endpoints(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status_code integer,
  response_body text,
  attempt integer NOT NULL DEFAULT 1,
  delivered_at timestamptz,
  next_retry_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_endpoint ON public.webhook_deliveries(endpoint_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_retry ON public.webhook_deliveries(next_retry_at) WHERE next_retry_at IS NOT NULL AND delivered_at IS NULL;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own deliveries" ON public.webhook_deliveries FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.webhook_endpoints e WHERE e.id = endpoint_id AND e.owner_user_id = auth.uid()));

-- =========================================
-- P1-5
-- =========================================
CREATE TABLE IF NOT EXISTS public.calendar_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google','microsoft')),
  account_email text,
  access_token_encrypted text,
  refresh_token_encrypted text,
  expires_at timestamptz,
  calendar_id text,
  sync_token text,
  webhook_channel_id text,
  webhook_resource_id text,
  active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);
ALTER TABLE public.calendar_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User manages own calendar links" ON public.calendar_links FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- =========================================
-- P1-7
-- =========================================
CREATE TABLE IF NOT EXISTS public.ordre_medecins_directory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ordinal_number text NOT NULL UNIQUE,
  last_name text NOT NULL,
  first_name text NOT NULL,
  speciality text,
  wilaya text,
  registration_date date,
  active boolean NOT NULL DEFAULT true,
  source text DEFAULT 'manual',
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ordre_lastname ON public.ordre_medecins_directory(lower(last_name));
ALTER TABLE public.ordre_medecins_directory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read ordre directory" ON public.ordre_medecins_directory FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin manages ordre directory" ON public.ordre_medecins_directory FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

ALTER TABLE public.identity_verifications
  ADD COLUMN IF NOT EXISTS ocr_confidence numeric,
  ADD COLUMN IF NOT EXISTS ordre_match_status text,
  ADD COLUMN IF NOT EXISTS ordre_match_score numeric,
  ADD COLUMN IF NOT EXISTS next_review_due timestamptz;
CREATE INDEX IF NOT EXISTS idx_idv_next_review ON public.identity_verifications(next_review_due) WHERE next_review_due IS NOT NULL;

DROP TRIGGER IF EXISTS trg_webhook_endpoints_updated ON public.webhook_endpoints;
CREATE TRIGGER trg_webhook_endpoints_updated BEFORE UPDATE ON public.webhook_endpoints
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_calendar_links_updated ON public.calendar_links;
CREATE TRIGGER trg_calendar_links_updated BEFORE UPDATE ON public.calendar_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
