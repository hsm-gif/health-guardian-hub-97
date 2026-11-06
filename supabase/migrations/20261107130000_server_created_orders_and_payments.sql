-- P2 / S6 lot 3 (docs/PLAN-PERFECTIONNEMENT.md): shop orders and
-- subscription payments are created by the server only (createOrder in
-- storefronts.functions.ts, requestPlanUpgrade and the card checkout in
-- subscriptions.functions.ts, all with the service key). Their INSERT
-- policies let any signed-in account write rows directly: an order for any
-- shop, with any buyer, amount and status ("paid"), or a subscription
-- payment already "approved". Those direct inserts are removed; reads and
-- the existing update rules are unchanged.

DROP POLICY IF EXISTS "Anyone authenticated can create order" ON public.storefront_orders;
DROP POLICY IF EXISTS "pay_self_insert" ON public.subscription_payments;
