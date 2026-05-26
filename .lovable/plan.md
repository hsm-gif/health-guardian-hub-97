## Objectif

Ajouter dans `/social` un système de **groupes** inspiré de Facebook : tout utilisateur peut créer un groupe, devient automatiquement **admin**, et peut gérer ses membres, modérer les publications et nommer d'autres admins/modérateurs.

## Modèle de données (migration)

Trois nouvelles tables + enum :

- `group_role` enum : `admin`, `moderator`, `member`
- `group_privacy` enum : `public` (visible + posts visibles à tous), `private` (visible mais contenu réservé aux membres), `secret` (invisible sauf invitation)
- `group_membership_status` enum : `pending`, `active`, `banned`

**`social_groups`** : `name`, `slug` (unique), `description`, `cover_url`, `avatar_url`, `privacy`, `created_by`, `members_count`
**`social_group_members`** : `group_id`, `user_id`, `role`, `status`, `joined_at` ; PK composite (group_id, user_id)
**`social_group_posts`** : table de liaison `post_id` ↔ `group_id` (un post peut appartenir à un groupe ; on garde `social_posts` intact)
**`social_group_join_requests`** : `group_id`, `user_id`, `message`, `created_at` (pour groupes privés)

Trigger : à la création d'un groupe, insérer automatiquement le créateur comme `admin` / `active` ; trigger de comptage `members_count`.

## Sécurité (RLS) — fonctions security definer

- `public.is_group_member(_group_id uuid, _user_id uuid) returns boolean`
- `public.has_group_role(_group_id uuid, _user_id uuid, _role group_role) returns boolean`
- `public.is_group_admin_or_mod(_group_id uuid, _user_id uuid) returns boolean`

Policies clés :
- **Lecture groupe** : `public`/`private` visibles à tous ; `secret` uniquement aux membres.
- **Lecture posts de groupe** : `public` → tous ; `private`/`secret` → membres actifs uniquement.
- **Création de groupe** : tout authentifié (`auth.uid() = created_by`).
- **Édition/suppression groupe** : `has_group_role(..., 'admin')`.
- **Postage dans le groupe** : membre actif uniquement.
- **Suppression d'un post du groupe / modération** : auteur du post OU `is_group_admin_or_mod`.
- **Promouvoir/rétrograder/exclure membre** : `admin` uniquement.
- **Approuver demande d'adhésion** : `admin` ou `moderator`.

## Server functions (`src/lib/social-groups.functions.ts`)

Opérations sensibles passent par `createServerFn` + `requireSupabaseAuth` :
- `createGroup({ name, description, privacy, avatar_url?, cover_url? })`
- `joinGroup({ group_id, message? })` — direct si `public`, sinon crée une demande
- `leaveGroup({ group_id })` (refusé si seul admin restant)
- `approveJoinRequest({ request_id, decision: "approve" | "reject" })`
- `setMemberRole({ group_id, user_id, role })` (admin seulement)
- `removeMember({ group_id, user_id })` (admin/mod, pas un autre admin)
- `updateGroup({ group_id, ... })`
- `deleteGroupPost({ post_id })` — vérifie modération

Lectures simples (listes de groupes, membres, feed) restent en client Supabase + RLS.

## UI

### 1. Nouvel onglet « Groupes » dans `/social`
Sidebar gauche ajoute un lien **Groupes** + section "Mes groupes" (3-5 derniers avec avatar).

### 2. Nouvelles routes
- `src/routes/_authenticated/social.groups.tsx` — découverte : recherche, "Groupes suggérés", "Mes groupes", bouton **+ Créer un groupe** (dialog).
- `src/routes/_authenticated/social.groups_.$slug.tsx` — page d'un groupe à la Facebook :
  - Bandeau couverture + avatar + nom + privacy badge + bouton **Rejoindre / Demander à rejoindre / Quitter / Inviter**.
  - Onglets : **Discussion** (feed du groupe + composer si membre), **À propos**, **Membres**, **Demandes** (admin/mod), **Paramètres** (admin).
  - Composer réutilise la logique de `social.tsx` mais cible `group_id`.

### 3. Composants
- `src/components/social/CreateGroupDialog.tsx`
- `src/components/social/GroupCard.tsx` (preview pour la découverte)
- `src/components/social/GroupMemberRow.tsx` (avec menu : promouvoir admin/modérateur, rétrograder, exclure)
- `src/components/social/JoinRequestRow.tsx`
- `src/components/social/GroupSettingsForm.tsx`

### 4. Modifications de `social.tsx`
- Le feed principal reste celui de la timeline globale.
- Ajout dans la sidebar de la section "Mes groupes" et lien vers `/social/groups`.
- Aucune régression sur les posts existants (le `group_id` est nullable).

## Validations & garde-fous

- Zod côté serveur : `name` 3–80, `description` ≤ 500, `slug` auto-généré et unique (suffixe numérique si collision).
- Impossible de retirer le dernier admin d'un groupe.
- Upload couverture/avatar : bucket `social-media` existant, sous-dossier `groups/{group_id}/`.
- Un utilisateur banni ne peut plus redemander d'adhésion (vérifié côté serverFn).

## Hors-scope (itérations futures)

- Notifications push pour invitations/approbations
- Règles de groupe affichées avant publication
- Événements / sondages dans un groupe
- Recherche full-text avancée
