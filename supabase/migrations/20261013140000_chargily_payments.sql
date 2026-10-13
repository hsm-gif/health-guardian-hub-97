-- Phase 2 — Chargily Pay (EDAHABIA / CIB), Algerian payment gateway.

INSERT INTO public.payment_providers (code, label, enabled, mode, currency)
VALUES ('chargily', 'Chargily Pay (Edahabia / CIB)', false, 'test', 'DZD')
ON CONFLICT (code) DO NOTHING;

-- Storefronts offered SATIM/Edahabia in the UI but the enum could not store
-- them. Add the Algerian methods (ADD VALUE is safe inside a transaction as long
-- as the new values are not used in the same transaction).
ALTER TYPE public.storefront_payment_method ADD VALUE IF NOT EXISTS 'chargily';
ALTER TYPE public.storefront_payment_method ADD VALUE IF NOT EXISTS 'satim_cib';
ALTER TYPE public.storefront_payment_method ADD VALUE IF NOT EXISTS 'edahabia';
ALTER TYPE public.storefront_payment_method ADD VALUE IF NOT EXISTS 'baridimob';

-- Webhook lookups by gateway checkout id.
CREATE INDEX IF NOT EXISTS idx_payment_txn_provider_ref
  ON public.payment_transactions(provider_code, provider_txn_id);
