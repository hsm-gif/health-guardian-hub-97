-- P2 / S6 lot 3 (docs/PLAN-PERFECTIONNEMENT.md): shop orders, subscription
-- payments, lab invoices, payment transactions, support tickets, carts and
-- wishlists. Each party sees its own rows; orders and subscription payments
-- are created by the server only (migration
-- 20261107130000_server_created_orders_and_payments.sql).
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('f8000000-0000-4000-8000-0000000000ad', 'admin@commerce.test'),
  ('f8000000-0000-4000-8000-0000000000a1', 'seller@commerce.test'),
  ('f8000000-0000-4000-8000-0000000000b1', 'buyer@commerce.test'),
  ('f8000000-0000-4000-8000-0000000000b2', 'other@commerce.test'),
  ('f8000000-0000-4000-8000-0000000000c1', 'lab-a@commerce.test'),
  ('f8000000-0000-4000-8000-0000000000c2', 'lab-b@commerce.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('f8000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('f8000000-0000-4000-8000-0000000000a1', 'supplier'),
  ('f8000000-0000-4000-8000-0000000000b1', 'patient'),
  ('f8000000-0000-4000-8000-0000000000b2', 'patient'),
  ('f8000000-0000-4000-8000-0000000000c1', 'lab_technician'),
  ('f8000000-0000-4000-8000-0000000000c2', 'lab_technician')
ON CONFLICT DO NOTHING;

INSERT INTO public.storefronts (id, owner_id, owner_role, kind, slug, title) VALUES
  ('f9000000-0000-4000-8000-000000000001', 'f8000000-0000-4000-8000-0000000000a1', 'supplier',
   'product', 'boutique-rls-commerce', 'Boutique RLS');
INSERT INTO public.storefront_orders (id, storefront_id, owner_id, buyer_id, buyer_name, buyer_phone,
  unit_price_cents, total_cents) VALUES
  ('f9000000-0000-4000-8000-000000000002', 'f9000000-0000-4000-8000-000000000001',
   'f8000000-0000-4000-8000-0000000000a1', 'f8000000-0000-4000-8000-0000000000b1', 'Acheteur',
   '0661000002', 1000, 1000);
INSERT INTO public.subscription_payments (id, user_id, plan_code, amount_cents, payment_method) VALUES
  ('f9000000-0000-4000-8000-000000000003', 'f8000000-0000-4000-8000-0000000000a1', 'pro', 100000, 'ccp');
INSERT INTO public.patients (id, doctor_id, user_id, full_name) VALUES
  ('f9000000-0000-4000-8000-000000000004', 'f8000000-0000-4000-8000-0000000000c1',
   'f8000000-0000-4000-8000-0000000000b1', 'Acheteur patient');
INSERT INTO public.invoices (id, invoice_number, patient_name, patient_id, created_by) VALUES
  ('f9000000-0000-4000-8000-000000000005', 'FAC-RLS-COMMERCE', 'Acheteur patient',
   'f9000000-0000-4000-8000-000000000004', 'f8000000-0000-4000-8000-0000000000c1');
INSERT INTO public.payment_transactions (provider_code, amount_cents, user_id) VALUES
  ('stripe', 5000, 'f8000000-0000-4000-8000-0000000000b1');
INSERT INTO public.support_tickets (id, user_id, subject) VALUES
  ('f9000000-0000-4000-8000-000000000006', 'f8000000-0000-4000-8000-0000000000b1', 'Aide RLS');

CREATE FUNCTION public.rls_commerce_seen() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('order%s pay%s invoice%s txn%s ticket%s',
    (SELECT count(*) FROM public.storefront_orders WHERE id = 'f9000000-0000-4000-8000-000000000002'),
    (SELECT count(*) FROM public.subscription_payments WHERE id = 'f9000000-0000-4000-8000-000000000003'),
    (SELECT count(*) FROM public.invoices WHERE id = 'f9000000-0000-4000-8000-000000000005'),
    (SELECT count(*) FROM public.payment_transactions WHERE user_id = 'f8000000-0000-4000-8000-0000000000b1'),
    (SELECT count(*) FROM public.support_tickets WHERE id = 'f9000000-0000-4000-8000-000000000006'));
$$;
GRANT EXECUTE ON FUNCTION public.rls_commerce_seen() TO authenticated;
CREATE FUNCTION public.rls_commerce_expect(_who text, _expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE seen text := public.rls_commerce_seen();
BEGIN
  IF seen <> _expected THEN
    RAISE EXCEPTION 'FAIL %: sees [%], expected [%]', _who, seen, _expected;
  END IF;
  RAISE NOTICE 'PASS %: sees [%]', _who, seen;
END $$;
GRANT EXECUTE ON FUNCTION public.rls_commerce_expect(text, text) TO authenticated;

-- ---------- Reads ----------
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('buyer: own order, invoice, transactions and ticket',
  'order1 pay0 invoice1 txn1 ticket1');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('seller: the order of their shop and their own subscription payment',
  'order1 pay1 invoice0 txn0 ticket0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('other account: nothing', 'order0 pay0 invoice0 txn0 ticket0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('lab A: the invoice it issued', 'order0 pay0 invoice1 txn0 ticket0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('lab B: not the invoice of lab A', 'order0 pay0 invoice0 txn0 ticket0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000ad","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_commerce_expect('platform admin: orders, payments, transactions and tickets; not the lab invoice',
  'order1 pay1 invoice0 txn1 ticket1');

-- ---------- Writes ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.storefront_orders (storefront_id, owner_id, buyer_id, buyer_name, buyer_phone,
      unit_price_cents, total_cents, status)
    VALUES ('f9000000-0000-4000-8000-000000000001', 'f8000000-0000-4000-8000-0000000000a1',
      'f8000000-0000-4000-8000-0000000000b1', 'Faux', '0661000003', 1, 1, 'paid');
    RAISE EXCEPTION 'FAIL account: created a shop order directly (status paid)';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.subscription_payments (user_id, plan_code, amount_cents, payment_method, status)
    VALUES (auth.uid(), 'max', 1, 'ccp', 'approved');
    RAISE EXCEPTION 'FAIL account: recorded its own subscription payment as approved';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.support_tickets (user_id, subject)
    VALUES ('f8000000-0000-4000-8000-0000000000b1', 'Au nom d''un autre');
    RAISE EXCEPTION 'FAIL account: opened a ticket in the name of another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.cart_items (user_id, product_id, supplier_id)
    VALUES ('f8000000-0000-4000-8000-0000000000b1', gen_random_uuid(), gen_random_uuid());
    RAISE EXCEPTION 'FAIL account: filled the cart of another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS account: no direct order or subscription payment, no ticket or cart for someone else';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  UPDATE public.invoices SET patient_name = 'Modifié' WHERE id = 'f9000000-0000-4000-8000-000000000005';
  RESET ROLE;
  IF (SELECT patient_name FROM public.invoices WHERE id = 'f9000000-0000-4000-8000-000000000005') <> 'Acheteur patient' THEN
    RAISE EXCEPTION 'FAIL lab B: changed the invoice of lab A';
  END IF;
  RAISE NOTICE 'PASS lab B: cannot change the invoice of lab A';
END $$;

ROLLBACK;
