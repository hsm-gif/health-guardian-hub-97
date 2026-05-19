# Plan — Landing pages générées par IA (style Shopify médical)

Permettre à un médecin, une clinique, un laboratoire ou un fournisseur de créer en quelques minutes une mini-boutique mono-page pour un service ou un produit : il fournit un brief + une image, l'IA améliore l'image, rédige la copie, choisit un template, et publie la page sur une URL publique. Les visiteurs (patients ou autres pros) peuvent commander ou réserver, avec paiement choisi par le créateur (sur place, virement, ou Stripe).

Inspirations : Shopify (générateur de boutique IA + Magic), Practo et Doctolib (pages praticien & services), Babylon Health et Hims (landing pages de services médicaux), Mediclinic shop (e-commerce médical).

## 1. Modèle de données

Nouvelle famille `storefronts` (séparée des `social_posts` et des `clinic`).

- `storefronts` — une page = une ligne.
  - `owner_id`, `owner_role` (doctor / clinic_owner / lab_technician / supplier)
  - `kind` : `product` ou `service`
  - `slug` unique (URL `/p/{slug}`) + `profile_slug` optionnel (`/u/{id}/{slug}`)
  - `title`, `subtitle`, `description_md`, `benefits[]`, `faq` (jsonb)
  - `hero_image_url`, `gallery[]`, `video_url`
  - `template` (`classic`, `bold`, `clinical`, `pharma`, `minimal`)
  - `theme` (jsonb : couleurs, font, radius)
  - `price_cents`, `currency` (`DZD` par défaut), `compare_at_cents`
  - `stock` (null pour service), `availability` (`in_stock`, `preorder`, `out_of_stock`)
  - `service_duration_minutes`, `service_location` (`in_clinic`, `home_visit`, `online`)
  - `audience[]` (`patient`, `doctor`, `clinic`, `lab`)
  - `payment_methods[]` (`on_site`, `bank_transfer`, `stripe`)
  - `seo` (jsonb : meta_title, meta_description, og_image)
  - `status` (`draft`, `published`, `archived`)
  - `views_count`, `orders_count` (cache)
  - `ai_brief` (jsonb : prompt + réponses de génération, pour régénérations)
- `storefront_orders`
  - `storefront_id`, `buyer_id` (nullable pour invité)
  - `buyer_role` (`patient`, `doctor`, `clinic`, `lab`, `guest`)
  - `buyer_name`, `buyer_phone`, `buyer_email`, `delivery_address`
  - `quantity`, `unit_price_cents`, `total_cents`
  - `scheduled_at` (services) + `notes`
  - `status` (`pending`, `confirmed`, `paid`, `fulfilled`, `cancelled`, `refunded`)
  - `payment_method`, `payment_proof_url` (bucket privé)
  - `stripe_session_id`, `stripe_payment_intent`
- `storefront_reviews` — note 1-5 + commentaire, modération admin.
- Bucket privé `storefront-media` (images uploadées) + `storefront-proofs` (preuves de virement).

RLS :
- Lecture publique des storefronts `status = 'published'`.
- Écriture restreinte au `owner_id`.
- `storefront_orders` : créateur lit toutes les commandes de ses pages, acheteur lit les siennes, admin lit tout.
- Pas d'`auth.uid()` dans CHECK, on utilise des politiques classiques `USING`.

## 2. Génération IA (Lovable AI Gateway)

Server functions dans `src/lib/storefronts.functions.ts` — modèle texte `google/gemini-3-flash-preview`, image `google/gemini-3.1-flash-image-preview`.

- `enhanceProductImage({ storefrontId, imageUrl, instructions })`
  - Téléverse l'image originale dans `storefront-media`.
  - Appelle l'API d'édition image : nettoyage de fond, éclairage produit, upscale, variantes (3 versions hero + 2 mockups d'ambiance).
  - Stocke les résultats et retourne les URLs ; l'utilisateur valide celle qu'il garde.
- `generateCopy({ kind, brief, audience, language })`
  - Sortie structurée (`Output.object` zod) : `title`, `subtitle`, `description_md`, `benefits[]`, `faq[]`, `cta_label`, `seo.meta_title`, `seo.meta_description`.
  - Prompt système qui rappelle : ton médical conforme (pas de promesses thérapeutiques), Algérie/Maghreb, FR par défaut + variante AR.
- `suggestTemplate({ kind, audience, hasGallery })` — choisit template + palette, renvoie aussi un thème (couleurs OKLCH dérivées de l'image hero via une simple analyse côté serveur).
- `regenerateSection({ storefrontId, section })` — relance uniquement le bloc demandé (titre, FAQ, etc.).
- Suivi : chaque appel IA stocke prompt + réponse dans `storefront_ai_logs` (pour rejouer, débuguer, et facturer).

## 3. Éditeur (`/storefronts` + `/storefronts/$id/edit`)

Composant `StorefrontEditor` en 5 étapes wizard :

1. **Brief** — kind (produit/service), titre rapide, audience cible, langue, prix.
2. **Visuels** — upload image, lance `enhanceProductImage`, choix de la variante, ajout de galerie.
3. **Contenu** — bouton « Générer avec l'IA » → remplit titre/sous-titre/description/benefits/FAQ ; chaque champ éditable + bouton « Régénérer ».
4. **Template & thème** — sélection visuelle de 5 templates, ajustement couleur primaire/police.
5. **Paiement & livraison** — moyens activés (toggles : `on_site`, `bank_transfer`, `stripe` désactivé si Stripe non activé), zone de livraison (services : durée, lieu), RIB si virement.

Prévisualisation live (desktop/mobile) à droite. Publication → slug auto suggéré + édition.

## 4. Pages publiques

- `/p/{slug}` (route TanStack `routes/p.$slug.tsx`) — SSR avec `head()` rempli depuis `seo` + og:image = `hero_image_url`. Sections : hero, bénéfices, galerie, description longue, FAQ, témoignages, CTA fixe.
- `/u/{id}/{slug}` — alias rattaché au profil (utilise un `loader` qui résout vers le même composant).
- `routes/u.$id.tsx` : ajouter une grille « Boutique » listant les storefronts publiés du user.

Composant `StorefrontView` partagé entre les deux routes. Tracking : `recordSignal` (réutilise le système publicitaire) sur les vues pour enrichir le profil d'intérêt.

## 5. Commande / réservation

Bouton CTA contextuel :
- Produit → `OrderProductDialog` (quantité, adresse, mode paiement, note).
- Service → `BookServiceDialog` (créneau via `appointments` si médecin/clinique, sinon date+heure libre, lieu).

Server functions :
- `createStorefrontOrder({ storefrontId, quantity, schedule, payment_method, buyer })`
  - Valide stock et créneau.
  - Crée `storefront_orders` (`pending`).
  - Si `payment_method = stripe` : appelle `createStorefrontCheckout` (réutilise pattern Stripe du système ads, à activer si l'utilisateur dit oui plus tard).
  - Si `bank_transfer` : retourne RIB + permet upload preuve.
  - Si `on_site` : confirme immédiatement (`status = confirmed`).
- `ownerDecideOrder({ orderId, decision, reason })` — confirme / refuse / marque payé / livré ; notifie l'acheteur via `notifications` et message privé.
- Webhook Stripe `/api/public/storefronts-stripe-webhook` (uniquement si Stripe activé).

Page `_authenticated/storefronts.orders.tsx` (créateur) et `_authenticated/my-orders.tsx` (acheteur — déjà existante, on ajoute l'onglet « Boutiques »).

## 6. Modération admin

Onglet supplémentaire dans `/admin` (ou page dédiée `/admin/storefronts`) :
- Liste des storefronts publiés, filtres rôle/statut.
- Actions : suspendre, demander modification, mettre en avant (`featured = true` pour push sur la home).
- Lecture des `storefront_ai_logs` en cas de signalement (contenu médical douteux).

## 7. Découverte côté plateforme

- Carrousel « Boutiques médicales » sur `/social` et `/dashboard` (filtré par rôle/ville comme les pubs).
- Les storefronts publiés deviennent éligibles au système publicitaire existant (un créateur peut sponsoriser sa propre landing : nouveau type d'ad `storefront` dans `platform_ads`).
- Page index `/p` (catalogue) avec recherche, filtres (kind, audience, ville, prix), tri.

## 8. Architecture des fichiers

```
src/
  components/storefronts/
    StorefrontEditor.tsx
    StepBrief.tsx, StepVisuals.tsx, StepContent.tsx, StepTemplate.tsx, StepPayment.tsx
    StorefrontView.tsx
    templates/{Classic,Bold,Clinical,Pharma,Minimal}.tsx
    OrderProductDialog.tsx
    BookServiceDialog.tsx
  lib/
    storefronts.functions.ts     (CRUD + IA + commandes)
    storefronts-templates.ts     (registre)
  routes/
    p.$slug.tsx                  (page publique)
    _authenticated/
      storefronts.tsx            (mes pages)
      storefronts.new.tsx        (éditeur)
      storefronts_.$id.edit.tsx
      storefronts.orders.tsx     (commandes reçues)
      admin.storefronts.tsx      (modération)
    api/public/
      storefronts-stripe-webhook.ts (optionnel)
```

## 9. Ordre d'exécution

1. Migration : tables `storefronts`, `storefront_orders`, `storefront_reviews`, `storefront_ai_logs` + buckets + RLS.
2. `storefronts.functions.ts` : CRUD basique + `generateCopy` + `enhanceProductImage`.
3. `StorefrontEditor` wizard + un seul template `Classic`.
4. Route publique `/p/$slug` + SSR meta.
5. Dialogues commande / réservation + page `storefronts.orders.tsx`.
6. Tracking vues + intégration avec le profil d'intérêt et la régie publicitaire.
7. Templates additionnels + thème dérivé image.
8. Modération admin + featured.
9. Stripe (si activé) + webhook + bouton « Payer maintenant ».
10. Découverte (catalogue `/p`, carrousel home).

## Question avant de démarrer

**Stripe Lovable Payments** : on l'active maintenant pour offrir le paiement en ligne aux storefronts dès la v1, ou on garde uniquement `sur place` + `virement manuel` (comme les pubs) et on branche Stripe plus tard ?
