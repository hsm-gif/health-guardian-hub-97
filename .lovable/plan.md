# Plan — Combler les écarts e-commerce

Trois chantiers indépendants sur le périmètre boutique (`supplier_products`, `storefronts`, `cart_items`, `storefront_orders`, `supplier_orders`).

---

## Chantier 1 — Wishlist (liste d'envies)

**Objectif** : permettre à un utilisateur connecté de sauvegarder des produits (catalogue fournisseur) et des storefronts (mini-sites) dans une liste persistante, accessible depuis tous ses appareils.

### Base de données
- `wishlist_items` : `id`, `user_id`, `item_type` (`product|storefront`), `product_id` (FK `supplier_products`, nullable), `storefront_id` (FK `storefronts`, nullable), `variant_id` (FK `product_variants`, nullable), `note` (text court), `created_at`. Contrainte d'unicité `(user_id, item_type, coalesce(product_id, storefront_id), coalesce(variant_id, '00...'))`. Check : exactement un des deux FK selon `item_type`.
- RLS : `user_id = auth.uid()` pour SELECT/INSERT/DELETE/UPDATE.
- Index `(user_id, created_at desc)`.

### Server functions (`src/lib/wishlist.functions.ts`)
- `listWishlist()` : retourne items + jointure produit/storefront (titre, image, prix courant, dispo).
- `addToWishlist({ itemType, productId?, storefrontId?, variantId? })` : upsert idempotent.
- `removeFromWishlist({ id })` ou `({ productId|storefrontId })`.
- `moveToCart({ id })` : crée un `cart_items` puis supprime l'item (produits uniquement, pas storefronts service).

### UI
- Bouton cœur (toggle) sur `StorefrontView`, fiche `shop.$slug`, cartes produit de `shop.index`, `p.$slug`.
- Nouvelle route `/_authenticated/wishlist.tsx` : grille avec retrait du prix, badge "Promo" si `compare_at_cents`, boutons "Ajouter au panier" / "Retirer".
- Entrée dans `AppHeader` (icône cœur + compteur via React Query).
- État optimistic + invalidation `['wishlist']`.

---

## Chantier 2 — Comparateur produits

**Objectif** : sélectionner 2 à 4 produits du catalogue fournisseur (même catégorie de préférence) et afficher un tableau comparatif côte à côte (prix, attributs, stock, fournisseur, note, photos).

### Persistance
- Sélection client-side : `localStorage` clé `compare:v1` (max 4 ids). Pas de table — la comparaison est volatile et ne justifie pas une persistance serveur. Synchronisation cross-tab via `storage` event.
- Server function `compareProducts({ productIds: string[] })` : récupère en une requête les `supplier_products` + variantes + attributs JSONB + supplier (nom, note) + dispo, vérifie max 4 ids, renvoie la matrice prête à afficher.

### UI
- Checkbox "Comparer" sur chaque carte produit (`shop.index`, page fournisseur, résultats de recherche).
- Barre flottante en bas d'écran tant que `count > 0` : miniatures sélectionnées + bouton "Comparer (n)" + "Vider".
- Route `/_authenticated/compare.tsx` (ou route publique `/compare`) :
  - Tableau responsive : 1 colonne par produit, 1 ligne par attribut (image, prix, prix barré, fournisseur, stock, attributs dynamiques union de tous les `attributes` JSONB, note moyenne, délai livraison, boutons "Ajouter panier" / "Wishlist").
  - Mise en évidence : meilleur prix vert, attribut différenciant en gras.
  - Bouton "Retirer" par colonne, "Tout vider", "Partager" (URL avec `?ids=a,b,c` pour partage public — la route publique ne lit que le `localStorage` si pas d'ids).
- Limite douce : si l'utilisateur tente d'ajouter un 5e, toast d'erreur.

---

## Chantier 3 — Codes promo

**Objectif** : créer des codes promo (% ou montant fixe) applicables au panier ou à un storefront, avec règles (validité, usage max global et par utilisateur, montant minimum, restriction produits/storefronts/fournisseurs), et les appliquer au checkout (`cart` → `supplier_orders`, `OrderDialog` → `storefront_orders`).

### Base de données
- `promo_codes` :
  - `id`, `code` (text unique, normalisé upper), `description`,
  - `discount_type` (`percent|fixed`), `discount_value` (int — % 1-100 ou centimes),
  - `currency` (text, requis si `fixed`),
  - `min_subtotal_cents` (int, default 0),
  - `max_discount_cents` (int, nullable, plafond pour `percent`),
  - `valid_from`, `valid_until` (timestamptz, nullable),
  - `usage_limit_total` (int, nullable), `usage_limit_per_user` (int, default 1),
  - `times_used` (int, default 0),
  - `scope` (`global|supplier|storefront|product`),
  - `supplier_id`, `storefront_id`, `product_ids` (uuid[]),
  - `owner_id` (créateur — admin plateforme ou fournisseur/storefront owner),
  - `active` (boolean), `stackable` (boolean default false),
  - timestamps.
  - Trigger validation : cohérence scope ↔ FK, `discount_value` borné, `valid_until > valid_from`.
- `promo_redemptions` : `id`, `promo_code_id`, `user_id`, `order_id` (uuid), `order_kind` (`supplier|storefront`), `discount_cents`, `created_at`. Index `(promo_code_id, user_id)`.
- Colonnes ajoutées :
  - `supplier_orders` : `promo_code_id`, `promo_code` (snapshot), `discount_cents`, `subtotal_cents`.
  - `storefront_orders` : idem.
- RLS :
  - `promo_codes` SELECT public sur `active = true AND (valid_until IS NULL OR valid_until > now())` (lecture seule pour validation côté client si besoin), INSERT/UPDATE/DELETE réservé à `platform_admin`, owner du storefront/supplier concerné.
  - `promo_redemptions` SELECT par owner du code + user concerné.

### Server functions (`src/lib/promo.functions.ts`)
- `validatePromo({ code, cartContext })` :
  - Charge le code (case-insensitive), vérifie `active`, fenêtre `valid_from/until`, `usage_limit_total > times_used`, `count(promo_redemptions where user_id) < usage_limit_per_user`, `min_subtotal_cents`, scope (produits/fournisseur/storefront du panier).
  - Calcule `discount_cents` = `min(max_discount_cents, round(subtotal * pct/100))` ou `min(subtotal, discount_value)`.
  - Retourne `{ ok, discountCents, reason? }`.
- `applyPromoToSupplierOrder({ orderInput, code })` et `applyPromoToStorefrontOrder({ orderInput, code })` :
  - Appelés depuis le checkout dans la même transaction que la création de la commande.
  - Re-valide côté serveur (jamais faire confiance au client), insère `promo_redemptions`, incrémente `times_used` via `UPDATE ... WHERE times_used < usage_limit_total` (ou si NULL) pour éviter la race.
- `adminCRUD promo` : create/update/list/toggle.

### UI
- **Checkout** (`/cart` et `OrderDialog`) :
  - Champ "Code promo" + bouton "Appliquer". Affiche `discount_cents`, badge code actif, lien "Retirer".
  - Récap : sous-total → remise → total.
- **Admin plateforme** : `/_authenticated/admin.promo-codes.tsx` — table + dialog création (tous les champs ci-dessus, sélecteur scope dynamique).
- **Owner storefront** : onglet "Promotions" dans `storefronts_.$id.edit.tsx` — création limitée au scope `storefront` correspondant.
- **Owner fournisseur** : section dans `shop.manage.tsx` — création limitée au scope `supplier` correspondant.
- Toast clair en cas d'échec (code expiré, plafond atteint, déjà utilisé, montant minimum non atteint).

---

## Ordre de livraison

1. **Chantier 3 — Codes promo** : impact immédiat sur le chiffre d'affaires, touche le checkout existant.
2. **Chantier 1 — Wishlist** : indépendant, valeur produit forte, base pour relances marketing futures.
3. **Chantier 2 — Comparateur** : plus value UX, n'impacte ni la commande ni la facturation, peut être livré en parallèle.

## Questions avant démarrage

1. **Périmètre wishlist** : produits fournisseur uniquement, ou aussi storefronts mini-sites (services + produits) ?
2. **Codes promo — création** : limiter aux admins plateforme dans un premier temps, ou permettre dès le V1 aux owners de storefronts/fournisseurs de créer leurs propres codes ?
3. **Cumul promo** : un seul code par commande (recommandé), ou autoriser le cumul via `stackable` ?
4. **Comparateur — persistance** : `localStorage` seul (simple, suffisant), ou aussi une table `compare_lists` pour partage / cross-device ?
