
# Plan — Structure de paiement P0 (sans clés API)

Objectif : préparer toute l'infrastructure paiement (DB, pages admin, flow checkout, webhooks) pour que tu n'aies plus qu'à saisir les identifiants SATIM-CIB / Edahabia / Stripe une fois les comptes marchands obtenus. Aucun appel réel aux passerelles n'est fait pour l'instant — tout est en mode "sandbox/stub" activable.

## 1. Base de données (migration unique)

**Table `payment_providers`** — config des passerelles
- `code` (`satim_cib`, `edahabia`, `stripe`), `label`, `enabled`, `mode` (`test`/`live`), `currency`, `config` (jsonb), `created_at`, `updated_at`
- RLS : lecture admin uniquement, écriture admin

**Table `payment_provider_secrets`** — stockage des clés (chiffrées via Vault)
- `provider_code`, `key_name` (ex: `merchant_id`, `terminal_id`, `secret_key`, `webhook_secret`), `value_encrypted`, `last_rotated_at`
- RLS : aucun accès direct ; lecture via server function admin uniquement

**Table `payment_transactions`** — journal unifié
- `id`, `provider_code`, `provider_txn_id`, `order_id` (nullable FK storefront_orders), `invoice_id` (nullable), `amount_cents`, `currency`, `status` (`pending`/`authorized`/`captured`/`failed`/`refunded`), `payment_method`, `payer_meta` (jsonb), `raw_response` (jsonb), `created_at`, `updated_at`
- RLS : utilisateur voit ses propres txn, admin voit tout

**Table `payment_webhooks_log`** — audit des callbacks
- `provider_code`, `event_type`, `signature_valid`, `payload`, `processed_at`, `error`
- RLS : admin uniquement

**Table `invoices`** (si pas déjà complète) — facturation auto
- `number` (auto-généré `FAC-2026-00001`), `issued_to_user_id`, `subtotal_cents`, `tax_cents`, `total_cents`, `proration_meta` (jsonb), `pdf_storage_path`, `paid_at`, `payment_transaction_id`

## 2. Pages admin (saisie des identifiants)

**`/admin/payments`** — vue d'ensemble
- Liste des 3 providers avec statut (configuré / non configuré / actif)
- Toggle enabled/disabled
- Sélecteur mode test/live

**`/admin/payments/satim`** — config SATIM-CIB
- Formulaire : Merchant ID, Terminal ID, Secret Key, URL endpoint (test + prod), Webhook secret, Devise (DZD)
- Bouton "Tester la connexion" (stub : valide juste le format pour l'instant)
- Section "URLs à fournir à SATIM" : affiche les URLs de callback générées (`/api/public/payments/satim/callback`)

**`/admin/payments/edahabia`** — même structure que SATIM (carte postale algérienne)

**`/admin/payments/stripe`** — config Stripe
- Publishable key, Secret key, Webhook signing secret, mode test/live
- Lien doc Stripe Dashboard
- Affiche les URLs webhook à configurer côté Stripe

**`/admin/payments/transactions`** — journal
- Table filtrée par provider/status/date
- Détail txn avec payload brut

## 3. Server functions (squelettes prêts)

`src/lib/payments.functions.ts` :
- `listProviders()`, `getProvider(code)`, `upsertProviderConfig(...)` (admin)
- `saveProviderSecret(provider, key, value)` — chiffre avant insert
- `getProviderSecret(provider, key)` — admin/server only
- `createPaymentIntent({ amount, currency, provider, order_id })` — retourne pour l'instant `{ status: 'stub', message: 'Provider non configuré' }` si pas de clé ; sinon prépare la structure d'appel
- `listTransactions(filters)`, `getTransaction(id)`

`src/lib/invoices.functions.ts` :
- `generateInvoice({ user_id, lines, proration })` — calcule, génère numéro, crée PDF (utilise lib `pdf-lib` déjà côté serveur), upload storage
- `listInvoices()`, `downloadInvoice(id)`

## 4. Routes webhook publiques (stubs sécurisés)

`src/routes/api/public/payments/satim/callback.ts`
`src/routes/api/public/payments/edahabia/callback.ts`
`src/routes/api/public/payments/stripe/webhook.ts`

Chaque route :
- Récupère le secret webhook depuis `payment_provider_secrets`
- Vérifie la signature (HMAC pour SATIM, `stripe.webhooks.constructEvent` pour Stripe)
- Log dans `payment_webhooks_log`
- Met à jour `payment_transactions` selon l'event
- Déclenche `generateInvoice` si paiement capturé
- Retourne 200/401 selon validation

Tant qu'aucun secret n'est saisi, les routes répondent 503 "Provider non configuré" (mais sont déjà déployées et leurs URLs sont stables — utilisables immédiatement dans les dashboards SATIM/Stripe).

## 5. Intégration côté commande (préparation)

Dans `OrderDialog.tsx` (existant) :
- Si `payment_method = 'stripe'` ou nouveau `'cib'`/`'edahabia'` → afficher message "Redirection vers paiement" + bouton qui appelle `createPaymentIntent`
- Pour l'instant retourne le stub ; quand les clés seront saisies, le flow redirigera vers la 3DS / Stripe Checkout sans changement côté UI

## 6. Détails techniques

- Chiffrement secrets : utilisation de `pgcrypto` (extension déjà dispo) avec une `app.payment_encryption_key` stockée comme secret runtime (`PAYMENT_ENCRYPTION_KEY`) — je demanderai ce secret via `add_secret` au moment du build
- Génération numéro facture : séquence Postgres `invoice_number_seq` + format `FAC-{YYYY}-{####}`
- Stockage PDF : bucket privé `invoices` avec RLS user_id
- Pas de dépendance Stripe SDK installée pour l'instant (juste les types) — sera ajoutée quand tu activeras Stripe via le tool Lovable natif si tu préfères

## 7. Ce qui n'est PAS fait dans ce plan

- Pas d'appel réel aux APIs SATIM/Stripe (en attendant les comptes)
- Pas d'activation du tool `enable_stripe_payments` Lovable (à décider ensemble : soit ton propre compte Stripe, soit le BYOK Lovable)
- Pas de SEPA/PayPal/autres (à ajouter plus tard)

## Livrables

- 1 migration DB (5 tables + RLS + seq + extension)
- 5 pages admin (`/admin/payments`, `/admin/payments/{provider}`, `/admin/payments/transactions`)
- 2 fichiers server functions (`payments.functions.ts`, `invoices.functions.ts`)
- 3 routes webhook publiques
- Mise à jour `OrderDialog` + ajout méthodes `cib`/`edahabia` dans le select
- Lien "Paiements" dans le menu admin

Une fois ton compte SATIM/Edahabia/Stripe ouvert, tu copies-colles les identifiants dans `/admin/payments/{provider}` et tout devient fonctionnel sans nouveau déploiement.
