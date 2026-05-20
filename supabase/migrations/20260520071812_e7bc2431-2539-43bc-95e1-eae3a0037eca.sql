
ALTER TABLE public.subscription_payments
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS provider_session_id text,
  ADD COLUMN IF NOT EXISTS provider_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS error_message text;

ALTER TABLE public.subscription_payments
  DROP CONSTRAINT IF EXISTS subscription_payments_provider_check;

ALTER TABLE public.subscription_payments
  ADD CONSTRAINT subscription_payments_provider_check
  CHECK (provider IN ('stripe', 'satim', 'manual'));

CREATE UNIQUE INDEX IF NOT EXISTS subscription_payments_provider_session_idx
  ON public.subscription_payments (provider, provider_session_id)
  WHERE provider_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS subscription_payments_user_status_idx
  ON public.subscription_payments (user_id, status);
