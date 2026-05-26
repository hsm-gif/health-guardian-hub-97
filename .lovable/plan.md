## Analyse de la redondance constatée

Sur `/clinic/manage` (et en réalité sur toutes les pages authentifiées), on retrouve jusqu'à **3 boutons « Accueil »** et **2 boutons « Retour »** simultanément :

| # | Source | Où | Variante |
|---|--------|-----|---------|
| 1 | `BackAndHomeNav variant="inline"` dans `AppHeader.tsx` (ligne 394) | Header desktop, juste après le logo | Retour + Accueil |
| 2 | Élément `navItems` « Accueil » → `/dashboard` dans `AppHeader.tsx` (ligne 164/176/193/201/245/252) | Barre de nav principale du header | Accueil |
| 3 | `BackAndHomeNav variant="floating"` dans `__root.tsx` (ligne 110) | Pastille flottante bottom-right | Retour + Accueil |
| 4 | `BackAndHomeNav variant="compact"` dans `AppHeader.tsx` (ligne 393) | Mobile, à côté du burger | Retour + Accueil (icônes) |
| 5 | Pages individuelles (`blog.index.tsx`, `blog.$slug.tsx`, `admin.blog.tsx`) appellent encore `BackAndHomeNav variant="inline"` | En haut du contenu | Retour + Accueil |

Résultat : sur desktop l'utilisateur voit Accueil/Retour 3 fois ; sur mobile 2 fois + le tab bar du bas qui contient déjà « Accueil ».

## Règle cible (logique unique)

Un seul point pour « Retour » et un seul pour « Accueil », par contexte :

- **Header (desktop & mobile)** : un seul bouton « Retour » discret à gauche après le logo. Pas de bouton « Accueil » dédié — l'icône Home reste accessible via le logo (toujours → `/`) et via l'item de menu « Accueil/Dashboard » du rôle quand il est pertinent.
- **Pastille flottante** : supprimée. Elle fait doublon avec le header et chevauche le `BottomTabBar` mobile.
- **BottomTabBar mobile** : conserve l'onglet « Accueil » du rôle (c'est le pattern natif mobile).
- **Pages individuelles** : retirer tous les `BackAndHomeNav` posés à la main — le header s'en charge.
- **Item « Accueil » du `navItems`** : conservé tel quel (c'est la nav principale par rôle, ce n'est pas un doublon du bouton Retour).

## Modifications

### 1. `src/components/BackAndHomeNav.tsx`
- Garder seulement la variante `compact` (= un bouton « Retour » + rien d'autre) et la renommer mentalement en « back-only ». Supprimer `floating` et `inline` (ou les laisser exporter mais ne plus les utiliser).
- Le composant n'affiche plus le bouton Home — le logo de l'app sert d'ancre Accueil universelle.
- Masquer le bouton Retour sur les pages racine (`/`, dashboards de rôle) où il n'y a nulle part où revenir.

### 2. `src/routes/__root.tsx`
- Supprimer `<BackAndHomeNav variant="floating" />` et son import.

### 3. `src/components/AppHeader.tsx`
- Remplacer les deux lignes (`compact` md:hidden + `inline` hidden md:flex`) par **un seul** `<BackAndHomeNav />` (back-only), affiché sur toutes tailles, placé juste après le logo.
- Garder le `Link` du logo `BrandWordmark` → `/` comme ancre Accueil implicite.
- L'item « Accueil » des `navItems` (par rôle) reste — c'est de la navigation, pas un bouton retour.

### 4. Pages qui appellent encore `BackAndHomeNav` manuellement
Retirer ces appels (le header s'en charge) :
- `src/routes/blog.index.tsx`
- `src/routes/blog.$slug.tsx`
- `src/routes/_authenticated/admin.blog.tsx` (à vérifier)

## Résultat attendu sur `/clinic/manage`

- 1 seul bouton « Retour » (header, à gauche).
- 1 logo MediLink (clic → `/`).
- 1 item de nav « Accueil » dans la barre de navigation par rôle (→ `/dashboard`).
- 0 pastille flottante, 0 bouton dupliqué en bas-droite, 0 bouton dans le contenu.

Soit **3 éléments distincts ayant chacun un rôle différent** au lieu de 3 boutons identiques.

## Hors-scope (audit complet)

L'audit exhaustif bouton-par-bouton sur toutes les ~80 routes prendrait beaucoup de temps. Cette refonte élimine déjà la source principale de redondance (les 3 composants de navigation globaux). Si vous voulez ensuite un audit page-par-page (ex. doublons « Enregistrer », « Annuler », CTAs multiples sur dashboards), je peux le faire en tâche dédiée après cette première passe.
