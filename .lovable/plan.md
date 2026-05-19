
# Plan — Système publicitaire (type Facebook)

## 1. État actuel

- Table `platform_ads` existante (admin only): `title, description, media_url, link_url, active, weight, starts_at, ends_at`.
- Page admin `/admin/ads` permet déjà de créer/lister des annonces basiques.
- Page publique `display.$slug` (salle d'attente) et `clinic.queue` existent — point d'intégration du carrousel.
- Réseau social interne (`social.tsx`) avec des publications → cible naturelle pour la sponsorisation.

## 2. Objectifs

1. **Ciblage intelligent** : afficher les bonnes pubs au bon utilisateur selon ses recherches, posts consultés, spécialité, rôle, localisation.
2. **Sponsorisation de publications** par tout utilisateur après paiement (boost d'un post `social_posts`).
3. **Carrousel d'attente** : l'admin compose une playlist d'annonces qui défilent en continu (image/vidéo, durée, ordre, mode plein écran) sur `/display/:slug`.

## 3. Modèle de données (migration)

### Extension `platform_ads`
```
+ ad_type          text  default 'platform'   -- platform | sponsored_post | waiting_room
+ target_roles     text[] default '{}'        -- ['doctor','patient',...]  vide = tous
+ target_specialties text[] default '{}'
+ target_cities    text[] default '{}'
+ target_keywords  text[] default '{}'        -- alimenté par IA ou admin
+ target_interests text[] default '{}'        -- catégories dérivées (cardio, pédiatrie...)
+ display_seconds  integer default 8          -- pour carrousel
+ priority         integer default 0          -- carrousel ordering
+ daily_budget     numeric                    -- optionnel (sponsorisé)
+ total_budget     numeric
+ cost_per_view    numeric default 0
+ cost_per_click   numeric default 0
+ status           text default 'active'      -- draft | pending_review | active | paused | exhausted | rejected
```

### Nouvelles tables

```
sponsored_posts                 -- demandes de boost
  id, post_id (→ social_posts), owner_id (user), package_id,
  status (draft|pending_payment|pending_review|active|paused|finished|rejected),
  budget_amount, currency, impressions_paid, impressions_served, clicks,
  target_roles[], target_cities[], target_keywords[],
  starts_at, ends_at, rejection_reason, created_at, updated_at

ad_packages                     -- forfaits configurés par l'admin
  id, name, description, duration_days, impressions, price, currency, active

ad_orders                       -- paiements
  id, user_id, sponsored_post_id | platform_ad_id, package_id,
  amount, currency, status (pending|paid|refunded|failed),
  provider, provider_ref, paid_at, created_at

ad_impressions                  -- log léger pour ciblage & facturation
  id, ad_id, ad_kind (platform|sponsored), user_id (nullable), surface
  (feed|waiting_room|sidebar|search), session_id, shown_at,
  was_clicked bool, click_at

ad_clicks                       -- détail clics
  id, impression_id, ad_id, user_id, link_url, clicked_at

user_interest_profile           -- vecteur d'intérêts dérivé IA
  user_id PK, interests jsonb (keyword→score), top_specialties text[],
  last_searches text[], last_viewed_posts uuid[], updated_at

waiting_room_playlists          -- carrousels par clinique / écran
  id, clinic_id (nullable = global), slug, name, transition (fade|slide),
  loop bool default true, active bool, created_by, created_at

waiting_room_playlist_items
  id, playlist_id, ad_id, position, duration_seconds
```

### RLS
- `platform_ads`, `ad_packages`, `waiting_room_playlists*` : géré par `platform_admin`; lecture publique des actifs.
- `sponsored_posts` : propriétaire (insert/update tant que `draft|pending_payment`) ; admin (review/approve/reject); lecture publique des `active`.
- `ad_orders` : propriétaire en lecture, insert via server function.
- `ad_impressions`, `ad_clicks` : insert ouvert authenticated, lecture admin + propriétaire de l'annonce.
- `user_interest_profile` : self-only, mise à jour par server fn.

## 4. Ciblage IA

Server function `src/lib/ads.functions.ts` :

- **`recordSignal`** : appelé sur recherche, ouverture de post, visite profil médecin/clinique → enrichit `user_interest_profile` (debounced, server-side).
- **`refreshInterests(userId)`** : appel batch IA via Lovable AI Gateway (`google/gemini-2.5-flash`) qui transforme `last_searches + last_viewed_posts.titles` en `{interests: {keyword: score}, top_specialties: []}`. Output structuré Zod.
- **`pickAdsFor({surface, count})`** : sélectionne les annonces actives selon :
  1. matching `target_roles ∩ user.roles`, `target_cities`, `target_specialties`.
  2. score = Σ (interest[kw] * 1) pour kw ∈ `target_keywords` + `weight` admin + `priority`.
  3. fallback rotation pondérée si aucun signal.
  4. budget restant > 0 si sponsorisé.
- **Cache** côté client (TanStack Query, staleTime 60 s) + log impression à l'affichage.

## 5. Sponsorisation de publications (parcours utilisateur)

Sur chaque carte de `social.tsx` (propriétaire uniquement) → bouton **"Sponsoriser"** :
1. Modal : choix d'un `ad_package` (3 forfaits par défaut), ciblage léger (rôles, villes), durée, aperçu coût.
2. Création d'un `sponsored_post` `draft` + `ad_order` `pending`.
3. Paiement via l'intégration Lovable Payments (Stripe — à proposer si le user accepte ; sinon mode "validation manuelle admin"). Hook/webhook → `ad_order.status='paid'` → `sponsored_post.status='pending_review'`.
4. Admin valide depuis **`/admin/ads/sponsored`** (file de modération) → `active`, dates et `impressions_paid` calculés.
5. Le post sponsorisé est mixé dans le feed via `pickAdsFor({surface:'feed'})` (badge "Sponsorisé").
6. Décompte temps réel des impressions/clics ; passage `finished` quand budget épuisé.

## 6. Carrousel "Salle d'attente"

- Route admin **`/admin/ads/waiting-room`** : CRUD playlists, drag-and-drop des items, choix de transition, durée par item, prévisualisation plein écran.
- Composant `<AdsCarousel playlistId surface="waiting_room" />` :
  - Charge la playlist + items (image/video).
  - Boucle infinie, transitions fade/slide (CSS).
  - Préchargement de l'item suivant.
  - Vidéos en `autoplay muted loop` ; pour images `display_seconds` par item.
  - Log impression à chaque rotation via `recordImpression`.
- Intégration dans `display.$slug.tsx` (clinique) en plein écran et `clinic.queue.tsx` (panneau latéral).
- Repli : si aucune playlist active pour la clinique → playlist `global`.

## 7. Console admin

Nouvel index `/admin/ads` (refacto) avec onglets :
- **Annonces plateforme** (existant, enrichi : ciblage, statistiques).
- **Posts sponsorisés** : file `pending_review`, détails, approuver/rejeter, voir KPI.
- **Forfaits** : CRUD `ad_packages`.
- **Salle d'attente** : playlists + items.
- **Statistiques** : impressions, CTR, top annonces (lecture sur `ad_impressions`).

Tuile dans `admin.index.tsx` avec compteur de sponsos en attente.

## 8. Surfaces d'affichage

| Surface | Source | Composant |
|---|---|---|
| Feed social | `pickAdsFor('feed')` toutes les N posts | `<SponsoredCard />` injecté dans `social.tsx` |
| Sidebar dashboard | `pickAdsFor('sidebar', 1)` | `<AdSlot />` |
| Recherche / résultats | `pickAdsFor('search', 1)` keywords = requête | `<AdSlot />` |
| Salle d'attente | Playlist | `<AdsCarousel />` |

## 9. Paiement

- Si l'utilisateur l'accepte : activer **Lovable Payments (Stripe)** (`enable_stripe_payments`) + créer 3 produits `ad_packages`. Webhook `/api/public/ads-webhook` met `ad_order.status='paid'`.
- Sinon mode "preuve de virement" : upload reçu → admin valide manuellement.

## 10. Sécurité & vie privée

- `user_interest_profile` strictement self ; jamais exposé.
- IA ne reçoit que titres/recherches anonymisés (pas d'email, pas de téléphone).
- Bannière "Pourquoi cette pub ?" expliquant les critères de ciblage.
- Toggle "Désactiver la personnalisation" dans `/profile` → fallback rotation neutre.
- Rate-limit serveur sur `recordSignal` et `recordImpression`.

## 11. Ordre d'exécution

1. Migration BDD (extension `platform_ads` + nouvelles tables + RLS).
2. Server functions `ads.functions.ts` (`pickAdsFor`, `recordSignal`, `recordImpression`, `recordClick`, `refreshInterests`, sponsor CRUD, admin actions).
3. Composants `<AdSlot />`, `<SponsoredCard />`, `<AdsCarousel />`.
4. Console admin (onglets ads / sponsored / packages / waiting-room / stats).
5. Bouton "Sponsoriser" + wizard sur `social.tsx`.
6. Intégration paiement (au choix utilisateur).
7. Intégration carrousel dans `display.$slug` et `clinic.queue`.
8. Toggle privacy + bannière "Pourquoi cette pub".
9. Job IA `refreshInterests` (cron pg_cron quotidien + déclenchement on-demand).

## 12. Questions ouvertes (à confirmer après approbation du plan)

- Activer Lovable Payments (Stripe) maintenant, ou démarrer en mode "validation manuelle" ?
- Devise et fourchette de prix des forfaits par défaut (DZD ? EUR ?) ?
- Doit-on permettre aux cliniques (et pas seulement aux médecins) de sponsoriser ?
