
# Plan — Storefronts : Templates, A/B Testing, Analytics & Pixels

Objectif : combler 4 écarts marketing/conversion sur les mini-sites storefronts.

---

## Chantier 1 — Templates pré-construits (priorité 1)

Offrir 4–6 templates prêts à l'emploi (Minimal, Bold, Editorial, Boutique, Tech, Wellness) pour accélérer la création d'un storefront.

### Données
- Nouvelle table `storefront_templates` (catalogue plateforme, géré admin) :
  - `slug`, `name`, `description`, `preview_image_url`, `category`, `theme` (jsonb : couleurs, polices, radius), `layout` (jsonb : sections + ordre + props par défaut), `is_active`, `sort_order`.
- Ajout sur `storefronts` : `template_slug` (snapshot du template appliqué).
- RLS : lecture publique des templates actifs, écriture admin uniquement.

### Logique
- `src/lib/storefront-templates.functions.ts` :
  - `listTemplates()` (public)
  - `applyTemplate({ storefrontId, slug })` — copie theme + layout dans le storefront (non destructif si déjà personnalisé : demande confirmation côté UI).

### UI
- Étape "Choisir un template" dans le wizard de création (`storefronts_.new.tsx`).
- Section "Changer de template" dans `storefronts_.$id.edit.tsx` avec aperçu.
- Galerie publique `/templates` (vitrine marketing).

---

## Chantier 2 — Analytics de conversion par storefront (priorité 2, base technique pour A/B et pixels)

Tracker le funnel : vue → vue produit → ajout panier → checkout → commande, par storefront.

### Données
- Table `storefront_events` :
  - `id`, `storefront_id`, `session_id` (cookie 1ère partie, anonyme), `visitor_id` (hash IP+UA pour dédup, sans PII), `event_type` enum (`view`, `product_view`, `add_to_cart`, `checkout_start`, `purchase`), `product_id?`, `order_id?`, `amount_cents?`, `referrer`, `utm_source/medium/campaign/content/term`, `variant_id?` (FK A/B), `created_at`.
- Index sur `(storefront_id, created_at)`, `(storefront_id, event_type, created_at)`.
- Vue matérialisée `storefront_conversion_daily` (agrégat par jour : visiteurs uniques, vues, conversions, CA, taux conversion) — refresh via pg_cron toutes les heures.
- RLS : écriture publique limitée (via server fn validée), lecture owner storefront uniquement.

### Logique
- Server route publique `POST /api/public/track/storefront-event` — valide payload Zod, écrit l'event, gère le cookie session.
- Server fn `getStorefrontAnalytics({ storefrontId, range })` — KPI + séries temporelles + top produits + sources de trafic.
- Hook auto-purchase : `createStorefrontOrder` émet automatiquement un event `purchase` (déjà côté serveur, fiable).

### UI
- Nouvelle route `/_authenticated/storefronts_.$id.analytics.tsx` :
  - KPI cards : visiteurs uniques, taux de conversion, panier moyen, CA.
  - Funnel chart (Recharts).
  - Sources UTM, top produits, courbe 30 jours.
- Snippet de tracking client (`src/lib/storefront-tracker.ts`) chargé dans `StorefrontView` — émet `view`, `product_view`, `add_to_cart`, `checkout_start`.

---

## Chantier 3 — A/B Testing (priorité 3, dépend de Chantier 2)

Permettre à l'owner de tester 2 variantes (hero, couleur CTA, titre, prix promo) et mesurer l'impact sur la conversion.

### Données
- Table `storefront_experiments` :
  - `storefront_id`, `name`, `hypothesis`, `status` (`draft|running|paused|ended`), `started_at`, `ended_at`, `winner_variant_id?`, `traffic_split` (jsonb).
- Table `storefront_experiment_variants` :
  - `experiment_id`, `key` (`A`, `B`), `is_control`, `overrides` (jsonb : patch à appliquer sur le layout/theme), `traffic_weight`.
- Ajout `variant_id` sur `storefront_events` (déjà inclus Chantier 2).
- RLS : owner storefront uniquement.

### Logique
- Server fn `getActiveExperiment(storefrontId)` (public) — retourne expérience en cours.
- Assignation côté client (`StorefrontView`) :
  - Hash stable `session_id` → bucket via `traffic_weight`.
  - Stocke choix dans cookie `sf_exp_{experimentId}=A|B` (sticky).
  - Applique `overrides` en deep-merge sur theme/layout.
- Tous les events Chantier 2 sont taggés `variant_id`.
- Server fn `getExperimentResults` — taux conversion par variante + significativité (test Z sur proportions, p-value).

### UI
- Route `/_authenticated/storefronts_.$id.experiments.tsx` :
  - Liste expériences, création (formulaire simple : choisir bloc à varier + valeur alternative).
  - Tableau résultats : visiteurs, conversions, taux, uplift %, significativité, bouton "Désigner gagnant" (applique override au storefront et termine l'expérience).

---

## Chantier 4 — Pixels Meta & Google Ads (priorité 4)

Permettre à l'owner d'injecter ses propres pixels publicitaires pour retargeting et tracking conversion côté plateformes pub.

### Données
- Ajout sur `storefronts` :
  - `meta_pixel_id` (text, format `\d{15,16}`)
  - `meta_capi_token` (text, secret par storefront, chiffré au repos via pgcrypto ou stocké côté secrets vault) — pour Conversions API server-side
  - `google_ads_id` (text, format `AW-\d+`)
  - `google_ads_conversion_label` (text)
  - `ga4_measurement_id` (text, format `G-XXXX`)
  - `tracking_consent_mode` (`required|optional|disabled`) — défaut `required` (RGPD).

### Logique
- **Client-side** : composant `<PixelLoader storefront={...} />` injecté dans `StorefrontView` — charge async :
  - Meta Pixel `fbq('init', id)` + `fbq('track', 'PageView')`.
  - GA4 `gtag('config', G-...)`.
  - Google Ads `gtag('config', AW-...)`.
  - Émet `ViewContent`, `AddToCart`, `InitiateCheckout`, `Purchase` (Meta) et équivalents Google.
- **Server-side (Conversions API Meta)** : `src/lib/meta-capi.functions.ts` :
  - Sur `purchase` event, envoie aussi event hashé (email sha256, ip, ua) à `graph.facebook.com/v18.0/{pixel_id}/events` avec token.
  - Améliore matching iOS 14.5+ / cookies bloqués.
- **Consentement** : bannière minimaliste si `tracking_consent_mode = required` — pixels chargés seulement après accept (cookie `sf_consent`).

### UI
- Onglet "Marketing & Tracking" dans `storefronts_.$id.edit.tsx` :
  - Champs Pixel IDs avec validation regex et lien doc.
  - Toggle consent mode.
  - Bouton "Tester le pixel" (vérifie chargement via fetch HEAD).

---

## Ordre de livraison

1. **Chantier 2** (Analytics) — fonde tout le reste, valeur immédiate.
2. **Chantier 1** (Templates) — débloque acquisition rapide d'owners.
3. **Chantier 4** (Pixels) — owners marketing-driven en ont besoin.
4. **Chantier 3** (A/B testing) — capitalise sur les events + variants.

## Détails techniques transverses

- **Anti-bot / qualité events** : filtre user-agents bots côté server route avant insert.
- **GDPR** : pas de stockage d'IP brute (seulement hash), purge events > 13 mois via pg_cron.
- **Performance** : tracking client en `requestIdleCallback`, batch d'events (max 1s ou 10 events).
- **Sécurité pixels** : `meta_capi_token` jamais exposé côté client, server fn `sendMetaCapiEvent` uniquement.
- **Types** : régénération `types.ts` après migration.

## Questions avant implémentation

1. Templates : 4 suffisants pour V1 (Minimal, Bold, Editorial, Boutique) ou viser 6 d'emblée ?
2. Analytics : visiteurs uniques par cookie 1ère partie suffisant, ou aussi fingerprint léger (canvas/UA) pour dédup cross-device ?
3. A/B testing : V1 = variantes simples (couleur, titre, hero image) ou aussi tests multi-pages (collection vs grid) ?
4. Pixels : on inclut TikTok Pixel et LinkedIn Insight Tag dès le V1, ou Meta + Google seulement ?
