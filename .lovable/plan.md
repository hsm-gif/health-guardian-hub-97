## Itération suivante — 4 écrans admin storefronts + finitions

Compléter l'infrastructure marketing déjà livrée (analytics, templates, pixels, A/B) avec les UI admin manquantes et brancher les flux côté owner.

---

### Écran 1 — Marketing & Tracking (`storefronts_.$id.edit.tsx`, nouvel onglet)

Onglet "Marketing" dans l'éditeur storefront existant.

Champs :
- Meta Pixel ID (regex `^\d{15,16}$`)
- Meta CAPI Token (password, masqué après save)
- Google Ads ID (`^AW-\d+$`) + Conversion Label
- GA4 Measurement ID (`^G-[A-Z0-9]+$`)
- Consent mode (select : `required` / `optional` / `disabled`)
- Bouton "Tester le pixel" → fetch HEAD vers `connect.facebook.net` + `googletagmanager.com`, affiche statut.

Server fn : `updateStorefrontMarketing` (déjà partiellement dans `storefront-marketing.functions.ts`, à compléter avec validation Zod stricte par champ).

---

### Écran 2 — Templates Gallery (`/_authenticated/storefronts_.$id.templates.tsx`)

Galerie de templates applicables au storefront en cours.

- Grille de cards : `preview_image_url`, nom, description, badge catégorie.
- Bouton "Aperçu" → modal avec iframe `/p/{slug}?preview_template={slug}`.
- Bouton "Appliquer" → dialogue de confirmation (avertit si theme custom détecté) → appelle `applyTemplate`.
- Filtre par catégorie (Minimal, Bold, Editorial, Boutique, Tech, Wellness).

Lien depuis `storefronts.tsx` (carte storefront) et depuis l'éditeur.

---

### Écran 3 — Expériences A/B (`/_authenticated/storefronts_.$id.experiments.tsx`)

Liste + création + résultats des expériences A/B.

Sections :
- **Liste** : table avec name, status badge, variantes, visiteurs, conversions, uplift %, p-value, actions (pause/resume/end/designate winner).
- **Création** (dialog) : nom, hypothèse, choix du bloc à varier (hero_title | cta_color | hero_image | price_promo), valeur A (control = actuel), valeur B (alternative), traffic split (slider 50/50 par défaut).
- **Détail** (route enfant ou dialog) : graphique conversions par variante (Recharts), tableau stats, bouton "Désigner gagnant" → applique override sur le storefront et passe expérience à `ended`.

Server fns à compléter : `createExperiment`, `pauseExperiment`, `resumeExperiment`, `endExperiment`, `designateWinner` dans `storefront-experiments.functions.ts`.

---

### Écran 4 — Purchase Events Debugger (`/_authenticated/storefronts_.$id.events.tsx`)

Vue de debug pour owner : derniers events bruts (utile pour valider tracking + CAPI).

- Filtres : type d'event, date range, variant_id, utm_source.
- Table virtualisée (200 derniers events) : timestamp, type, session_id (tronqué), product/order id, amount, source UTM, variant.
- Indicateur Meta CAPI : pour chaque `purchase`, badge ✓/✗ selon que l'event server-side a été envoyé.
- Export CSV.

Server fn : `listStorefrontEvents({ storefrontId, filters, limit })`.

---

### Finitions transverses

1. **Navigation** : ajouter tabs/links dans `storefronts.tsx` carte : `Stats` | `Templates` | `A/B` | `Events` | `Marketing` (édition).
2. **Promo codes admin** (carry-over écart précédent non livré) : `/_authenticated/admin.promo-codes.tsx` pour CRUD codes promo plateforme.
3. **Wishlist/Compare dans header** : ajouter icônes ❤️ et ⇄ dans `AppHeader.tsx` (badges avec compteurs).
4. **Brancher promo input** dans `cart.tsx` sur `checkoutCart` (validation live + affichage discount).

---

### Ordre de livraison

1. Marketing tab (débloque pixels owner) + finition #3 (header) + #4 (cart promo).
2. Templates Gallery.
3. Expériences A/B (UI complète + server fns manquantes).
4. Events Debugger.
5. Admin promo codes.

### Détails techniques

- Aucune migration DB : tout existe (storefronts.meta_*, storefront_experiments, storefront_events, promo_codes).
- Zod schemas dans chaque server fn (strict regex pour IDs pixels).
- Charts : Recharts (déjà installé).
- Stats A/B : test Z proportions déjà implémenté dans `getExperimentResults`.

### Questions

1. Tu veux que je livre tout (5 chantiers) en une itération, ou priorité au lot 1 (Marketing + header + cart promo) d'abord ?
2. Pour l'A/B testing V1 : on garde 4 types de variantes (hero_title, cta_color, hero_image, price_promo) ou tu veux ajouter aussi layout (grid vs list) ?
3. Events debugger : 200 events suffisants ou pagination infinie ?
