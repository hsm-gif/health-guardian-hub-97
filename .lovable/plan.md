# Plan — Phase P1 (4 chantiers)

Même approche que P0 : on pose toute l'infrastructure (DB, server functions, routes, pages admin) sans dépendre de comptes/clés externes. Tu n'auras plus qu'à connecter les credentials (Google/Microsoft OAuth, OCR provider, API Ordre) quand ils seront disponibles.

## P1-4 — API REST publique v1 + clés API + webhooks sortants

**DB (migration)**
- `api_keys` : `id`, `owner_user_id`, `name`, `key_prefix`, `key_hash` (SHA-256), `scopes[]`, `rate_limit_per_min`, `last_used_at`, `revoked_at`
- `webhook_endpoints` : `id`, `owner_user_id`, `url`, `secret`, `events[]`, `active`, `failure_count`
- `webhook_deliveries` : `id`, `endpoint_id`, `event_type`, `payload`, `status_code`, `response_body`, `attempt`, `delivered_at`, `next_retry_at`

**Server functions** : `src/lib/api-keys.functions.ts` (create/list/revoke + génération `pk_live_xxx` + hash), `src/lib/webhooks.functions.ts` (CRUD endpoints + `dispatchEvent(event, payload)` avec signature HMAC + retry exponentiel via pg_cron).

**Routes publiques v1** (sous `/api/public/v1/`) :
- `appointments.ts` (GET list, POST create)
- `patients.ts` (GET list, GET $id)
- `orders.ts` (GET list)
- Chacune : auth via header `Authorization: Bearer pk_...` → hash + lookup `api_keys` + check scopes + rate limit (table `api_key_usage`).

**Pages admin** : `/admin/api-keys` (générer/révoquer, afficher la clé une seule fois), `/admin/webhooks` (CRUD endpoints + log des livraisons + bouton re-test).

**Doc Swagger** : route `/api/public/v1/openapi.json` + page `/api-docs` avec Swagger UI.

## P1-5 — Sync calendriers Google / Outlook

**DB** : `calendar_links` (`user_id`, `provider` enum `google`/`microsoft`, `access_token_encrypted`, `refresh_token_encrypted`, `expires_at`, `calendar_id`, `sync_token`, `webhook_channel_id`, `last_synced_at`).

**Server functions** : `src/lib/calendar-sync.functions.ts`
- `startOAuth(provider)` → retourne URL d'autorisation (utilise `LOVABLE_GOOGLE_CLIENT_ID` / `MS_CLIENT_ID` à demander via `add_secret` quand activé — pour l'instant stub)
- `handleCallback(provider, code)` → échange code/token (stub si secrets manquants)
- `pushAppointment(appointmentId)` / `pullChanges(linkId)` → squelettes prêts
- Chiffrement tokens via la même mécanique AES-GCM que P0

**Routes callback** : `src/routes/api/public/calendar/google/callback.ts`, `.../microsoft/callback.ts` + endpoints webhook (push notifications) `.../google/notifications.ts`, `.../microsoft/notifications.ts`.

**UI** : section "Calendriers externes" dans `/settings` avec boutons "Connecter Google" / "Connecter Outlook", liste des syncs actives, bouton déconnecter. Indicateur source (badge couleur) sur `/appointments`.

## P1-6 — Listes d'attente intelligentes

**DB** : `appointment_waitlist` (`id`, `doctor_id`, `patient_id`, `reason`, `desired_window_start`, `desired_window_end`, `priority`, `notified_at`, `expires_at`, `status` enum `waiting`/`offered`/`booked`/`expired`/`cancelled`).

**Server functions** : `src/lib/waitlist.functions.ts` (existe déjà — étendre)
- `joinWaitlist(...)`, `leaveWaitlist(id)`, `listForDoctor(doctorId)`
- `onAppointmentCancelled(appointmentId)` — trigger qui sélectionne le 1er patient compatible et envoie offre (push + SMS + email) avec deeplink de confirmation, TTL 30 min
- `acceptOffer(token)` — première confirmation gagne (lock postgres `SELECT FOR UPDATE`)
- Job pg_cron toutes les 5 min pour expirer les offres

**UI**
- Bouton "Me prévenir si annulation" sur `/book/$doctorId` (composant `WaitlistJoinDialog`)
- Onglet "Liste d'attente" dans `/clinic/queue` (manager) — réordonner par priorité
- Route publique `/waitlist/accept/$token.tsx` pour confirmer l'offre

## P1-7 — OCR KYC + vérif Ordre + re-vérif annuelle

**DB**
- Extension `professional_verifications` : `ocr_extracted_json`, `ocr_confidence`, `ordre_match_status` (`matched`/`mismatch`/`not_found`/`pending`), `next_review_due`
- Table `verification_history` : audit des changements (date, ancien/nouveau statut, raison)

**Server functions** : `src/lib/kyc-ocr.functions.ts`
- `runOcr(documentStoragePath)` → utilise **Lovable AI Gateway** avec `google/gemini-2.5-flash` (vision) — pas de clé tierce nécessaire, déjà disponible
- Extraction structurée : nom, prénom, n° ordinal, spécialité, date délivrance
- `matchOrdreMedecins(extractedData)` → stub interrogeant la table interne `ordre_medecins_directory` (à seeder plus tard avec l'annuaire officiel quand obtenu) ; pour l'instant retourne `not_found` si absent
- `autoValidateIfMatched(verificationId)` → si OCR confiance > 0.85 ET match Ordre → passe en `verified`, sinon file admin
- Job pg_cron `annual_reverification` (1×/jour) qui recalcule `next_review_due` et envoie rappels J-30/J-7

**UI admin** : enrichir `/admin/verifications` avec colonne "OCR / Ordre / Auto" + bouton "Relancer OCR" + filtre "à re-vérifier".

## Détails techniques

- **Chiffrement** : réutilise `PAYMENT_ENCRYPTION_KEY` (renommé en `APP_SECRETS_KEY` côté server uniquement, sans nouvelle migration) pour les tokens OAuth calendrier
- **Rate limiting** : table `api_key_usage(api_key_id, minute_bucket, count)` + index unique, incrément atomique
- **Webhooks sortants** : signature `X-Lovable-Signature: t=...,v1=...` (HMAC-SHA256 du body avec `secret`), retry 1m / 5m / 30m / 6h
- **Pas de dépendance Google/Microsoft SDK installée** — juste les types (fetch direct vers les endpoints OAuth/Graph)

## Livrables

- 1 migration (4 tables + extensions sur `professional_verifications`)
- 5 fichiers server functions (api-keys, webhooks, calendar-sync, kyc-ocr, waitlist étendu)
- 8 routes serveur publiques (`/api/public/v1/*` + callbacks calendrier)
- 5 pages admin/UI (`/admin/api-keys`, `/admin/webhooks`, `/api-docs`, section calendriers dans `/settings`, dialog waitlist sur `/book/$doctorId`, accept-token public)
- Tuiles "API & Webhooks", "Vérifications avancées" ajoutées à `/admin`

## Hors scope (renvoyé en P2)

- Implémentation réelle des push notifications Google watch channels (nécessite domain verification) — stubs prêts
- Connecteur en direct vers l'API publique de l'Ordre des Médecins (pas d'API officielle DZ stable — table interne en attendant)
- E2E messagerie, RAG IA, SSO SAML, blog SEO, etc. (tous P2)

## Question

Tu veux que je lance **tous les 4 chantiers d'un coup** dans une grosse migration + implémentation, ou tu préfères y aller **chantier par chantier** (P1-4 d'abord, puis P1-5, etc.) pour valider chaque étape ?
