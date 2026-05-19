# Plan — Finalisation du système publicitaire

Le backend (tables, RLS, server functions IA, composants `AdSlot` / `AdsCarousel`) est déjà en place. Il reste à connecter l'UI côté admin, côté annonceur et côté lecteur.

## 1. Console admin — `/admin/ads` refondue en onglets

Refactor de `src/routes/_authenticated/admin.ads.tsx` avec 5 onglets :

- **Publicités plateforme** : CRUD des `platform_ads` (ciblage rôles/villes/spécialités/mots-clés, budget, priorité, statut, upload image/vidéo).
- **Posts sponsorisés** : file des `sponsored_posts` en attente — aperçu du post, ciblage demandé, forfait, preuve de paiement → boutons Approuver / Rejeter / Demander modif (appelle `adminDecideSponsored`).
- **Forfaits** : CRUD `ad_packages` (nom, durée, impressions, prix DZD, actif).
- **Salles d'attente** : CRUD `waiting_room_playlists` + items (drag-and-drop ordre, durée/slide, transitions, autoplay) ; assignation à une clinique.
- **Statistiques** : impressions / clics / CTR par annonce, top annonceurs, budget consommé, graphiques (recharts déjà installé).

Ajout d'une tuile sur `admin.index.tsx` avec compteur de sponsos en attente.

## 2. Parcours annonceur — Sponsoriser un post

- Bouton "Sponsoriser" sur chaque carte de `src/routes/_authenticated/social.tsx` (visible uniquement si l'auteur = user courant **et** rôle ∈ {doctor, clinic_owner, lab_technician, supplier}).
- Modal `SponsorPostDialog` :
  1. Choix du forfait (`ad_packages` actifs, prix DZD).
  2. Ciblage : rôles, villes, spécialités, mots-clés (chips).
  3. Récap (durée, impressions, prix).
  4. Choix paiement : **Stripe** (bouton "Payer maintenant" → checkout) **ou** **virement** (upload preuve dans bucket privé `ads-payment-proofs` + RIB affiché).
  5. Soumission → `startSponsorship` crée `sponsored_post` (`draft`) + `ad_order` (`pending`).
- Page `_authenticated/ads.mine.tsx` : liste des sponsos du user (statut, impressions consommées, lien vers commande).

## 3. Paiements

- **Manuel (déjà supporté)** : preuve de virement → admin valide → `ad_order.status = paid` + `sponsored_post.status = active`.
- **Stripe (Lovable Payments)** : activation via le bouton dédié, création d'une session checkout dans `ads.functions.ts` (`createSponsorshipCheckout`), webhook `/api/public/stripe-ads-webhook` qui valide la signature, marque `ad_order.paid` et active le sponso automatiquement.

## 4. Diffusion côté lecteur

- **Feed social** : injecter `<AdSlot surface="feed" />` toutes les 4 cartes dans `social.tsx`, mélangeant `platform_ads` + `sponsored_posts` actifs via `pickAdsFor`. Badge "Sponsorisé" + popover "Pourquoi cette pub ?".
- **Sidebar** : `<AdSlot surface="sidebar" />` sur `social.tsx` et `home`/`search` si présents.
- **Salles d'attente** : intégrer `<AdsCarousel playlistId={...} />` dans :
  - `src/routes/_authenticated/clinic.queue.tsx` (panneau secondaire en boucle).
  - `src/routes/display.$slug.tsx` (plein écran, pubs entre les appels patients).
- Tracking : `recordImpression` au mount, `recordClick` au click ; `recordSignal` sur recherches/clics post pour enrichir `user_interest_profile`.

## 5. Vie privée & contrôles

- Toggle "Désactiver la personnalisation publicitaire" dans `profile.tsx` → flag `user_interest_profile.opted_out` (ajout colonne dans migration légère).
- Popover "Pourquoi cette pub ?" listant les critères matchés (rôle/ville/intérêt) sans révéler les autres users.

## 6. Architecture technique

```
src/
  components/ads/
    AdSlot.tsx              (existe)
    AdsCarousel.tsx         (existe)
    SponsorPostDialog.tsx   (nouveau)
    AdEditor.tsx            (nouveau — formulaire admin)
    PlaylistEditor.tsx      (nouveau — drag-and-drop)
  lib/
    ads.functions.ts        (existe ; ajouter createSponsorshipCheckout)
  routes/
    _authenticated/
      admin.ads.tsx              (refactor en onglets)
      admin.ads.sponsored.tsx    (vue détaillée d'un sponso)
      ads.mine.tsx               (nouveau)
      social.tsx                 (intégrer AdSlot + bouton Sponsoriser)
      clinic.queue.tsx           (intégrer AdsCarousel)
    display.$slug.tsx            (intégrer AdsCarousel)
    api/public/
      stripe-ads-webhook.ts      (si Stripe activé)
```

## 7. Étapes d'exécution (ordre)

1. Migration légère : `user_interest_profile.opted_out boolean default false` + ajout colonnes manquantes éventuelles sur `waiting_room_playlist_items`.
2. `AdEditor` + refonte `admin.ads.tsx` (onglets Publicités plateforme + Forfaits).
3. Modération sponsos (onglet + page détail).
4. `PlaylistEditor` + onglet Salles d'attente.
5. `SponsorPostDialog` + bouton sur `social.tsx` + `ads.mine.tsx`.
6. Intégration `AdSlot` dans le feed + sidebar.
7. Intégration `AdsCarousel` dans `clinic.queue` + `display.$slug`.
8. Stripe checkout + webhook (optionnel — uniquement si vous activez Lovable Payments maintenant).
9. Onglet Statistiques.
10. Toggle vie privée dans le profil.

## Question avant de démarrer

Activer **Lovable Payments (Stripe)** dès maintenant pour le paiement automatique des sponsos, ou rester en mode **virement manuel uniquement** pour cette itération et brancher Stripe plus tard ?
