
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TABLE public.payment_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'test' CHECK (mode IN ('test','live')),
  currency text NOT NULL DEFAULT 'DZD',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_providers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read providers" ON public.payment_providers FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "admin write providers" ON public.payment_providers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE public.payment_provider_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL REFERENCES public.payment_providers(code) ON DELETE CASCADE,
  key_name text NOT NULL,
  value_encrypted text NOT NULL,
  last_rotated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_code, key_name)
);
ALTER TABLE public.payment_provider_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  provider_code text NOT NULL REFERENCES public.payment_providers(code),
  provider_txn_id text,
  order_id uuid,
  invoice_id uuid,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL DEFAULT 'DZD',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','authorized','captured','failed','refunded','cancelled')),
  payment_method text,
  payer_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_txn_user ON public.payment_transactions(user_id);
CREATE INDEX idx_payment_txn_provider ON public.payment_transactions(provider_code, status);
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user reads own txn" ON public.payment_transactions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "admin writes txn" ON public.payment_transactions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE public.payment_webhooks_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL,
  event_type text,
  signature_valid boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_webhooks_provider ON public.payment_webhooks_log(provider_code, processed_at DESC);
ALTER TABLE public.payment_webhooks_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read webhooks" ON public.payment_webhooks_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE SEQUENCE IF NOT EXISTS public.platform_invoice_number_seq;
CREATE TABLE public.platform_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE,
  issued_to_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subtotal_cents integer NOT NULL DEFAULT 0,
  tax_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  proration_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  pdf_storage_path text,
  payment_transaction_id uuid REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','paid','void')),
  issued_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_platform_invoices_user ON public.platform_invoices(issued_to_user_id);
ALTER TABLE public.platform_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user reads own platform invoices" ON public.platform_invoices FOR SELECT TO authenticated
  USING (issued_to_user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "admin writes platform invoices" ON public.platform_invoices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_pp_updated BEFORE UPDATE ON public.payment_providers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_pt_updated BEFORE UPDATE ON public.payment_transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_plinv_updated BEFORE UPDATE ON public.platform_invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.payment_providers (code, label, currency, mode) VALUES
  ('satim_cib', 'SATIM - Carte CIB', 'DZD', 'test'),
  ('edahabia',  'Algérie Poste - Edahabia', 'DZD', 'test'),
  ('stripe',    'Stripe (international)', 'EUR', 'test')
ON CONFLICT (code) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) VALUES ('invoices', 'invoices', false)
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "user reads own platform invoice pdf" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'invoices' AND (auth.uid()::text = (storage.foldername(name))[1]
         OR public.has_role(auth.uid(), 'platform_admin')));
