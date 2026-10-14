-- É4 — Self-service subscriptions: a card payment (Chargily) for a plan is a
-- payment_transactions row linked to its subscription_payments row. The
-- Chargily webhook approves the payment and extends user_subscriptions.

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS subscription_payment_id uuid
    REFERENCES public.subscription_payments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_txn_subscription_payment
  ON public.payment_transactions(subscription_payment_id);
