## Objectif

Ajouter dans la page d'un groupe les fonctionnalités « style Facebook » : changer photo de profil / couverture, inviter des membres, approuver les nouveaux membres (déjà partiellement présent — à compléter), et modération des publications par les admins.

## État actuel

Déjà en place :
- Création/édition/suppression de groupe, confidentialité public/privé/secret
- Adhésion + demandes d'adhésion + acceptation/refus (onglet « Demandes »)
- Rôles admin / modérateur / membre, bannissement
- Publications dans le groupe (composer simple, sans image, pas de modération)
- Notifications sur demandes d'adhésion

Manquant : upload photos, invitations, approbation des posts, suppression de posts par admin.

## Plan

### 1. Base de données (1 migration)

- **Bucket Storage `social-groups`** (public) pour avatars + couvertures de groupes, plus policies (upload réservé aux admins du groupe, lecture publique).
- **Colonnes sur `social_groups`** :
  - `post_approval` boolean (défaut false) — si true, les posts membres passent par une file d'attente.
- **Colonne sur `social_group_posts`** :
  - `status` enum `('approved','pending','rejected')` défaut `approved`.
  - Trigger : si `post_approval=true` ET auteur non-admin/mod → `pending`.
  - RLS lecture : les posts `pending`/`rejected` visibles uniquement à l'auteur + mods.
- **Nouvelle table `social_group_invites`** :
  - `id, group_id, invited_by, invited_user_id, status (pending/accepted/declined), created_at`.
  - RLS : invité voit ses invitations, admins/mods du groupe voient celles du groupe, insertion réservée aux membres actifs.
  - Trigger : à l'acceptation → insère dans `social_group_members` (active).
  - Notification à l'invité.

### 2. Server functions (`src/lib/social-groups.functions.ts`)

Ajouter :
- `inviteToGroup({ group_id, user_ids[] })` — membres actifs uniquement.
- `respondToInvite({ invite_id, decision })`.
- `approveGroupPost({ post_id, decision })` — mods uniquement.
- `deleteGroupPost({ post_id })` — auteur ou mod.
- Étendre `updateGroup` pour gérer `avatar_url`, `cover_url`, `post_approval`.

### 3. UI — `social.groups.$slug.tsx`

**Bannière** :
- Bouton hover « Changer la couverture » (admin) → upload vers `social-groups/{group_id}/cover-{ts}.jpg`.
- Bouton sur l'avatar « Changer la photo » (admin) → upload vers `social-groups/{group_id}/avatar-{ts}.jpg`.
- Composant réutilisable `GroupImageUploader` (compression côté client basique, accepté .jpg/.png/.webp, max 5 MB).

**Bouton « Inviter »** (visible aux membres) → dialog avec recherche utilisateurs (`profiles` par nom), sélection multiple, envoi → notifications.

**Onglet « Demandes »** (mods) : déjà présent, ajouter sous-section « Invitations envoyées en attente » (lecture seule + bouton annuler).

**Onglet « À modérer »** (mods, visible seulement si `post_approval=true` ou s'il existe des posts pending) : liste des posts `pending` avec boutons Approuver / Rejeter.

**Composer** : ajout d'upload d'image (bucket `social-media`), bouton supprimer pour auteur + mod sur chaque post affiché.

**Onglet « Paramètres »** (admin) : nouveau switch « Approbation des publications requise » + remplacement des inputs photo par les uploaders.

**Onglet « Invitations reçues »** : ajouter une petite zone bannière en haut du groupe SI l'utilisateur a une invitation en attente pour ce groupe (Accepter / Refuser). Une page globale d'invitations sort du scope de cette itération.

### 4. Notifications

- Invitation reçue → `group_invite`.
- Post en attente d'approbation → notification aux mods.
- Post approuvé / rejeté → notification à l'auteur.

## Fichiers touchés

- `supabase/migrations/<timestamp>_group_features.sql` (nouveau)
- `src/lib/social-groups.functions.ts` (ajouts)
- `src/routes/_authenticated/social.groups.$slug.tsx` (UI étendue)
- `src/components/social/GroupImageUploader.tsx` (nouveau)
- `src/components/social/InviteToGroupDialog.tsx` (nouveau)

## Hors scope (à voir plus tard si vous voulez)

- Règles du groupe, épinglage de posts, événements, sondages dans les groupes, transfert de propriété, planification de posts, fil d'invitations global, stats admin.

Dites-moi si vous voulez retirer/ajouter des points avant que je commence.
