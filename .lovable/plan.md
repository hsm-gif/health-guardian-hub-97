## Améliorations commentaires + partage du blog

### 1. Base de données (nouvelle migration)

Ajouter une table `blog_comment_reactions` pour les réactions style Facebook :

```sql
create type blog_reaction_kind as enum ('like','love','haha','wow','sad','angry');

create table public.blog_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.blog_comments(id) on delete cascade,
  user_id uuid not null,
  kind blog_reaction_kind not null,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

alter table public.blog_comment_reactions enable row level security;

-- lecture publique des compteurs / propres réactions modifiables
create policy "reactions are readable" on public.blog_comment_reactions for select using (true);
create policy "user can insert own" on public.blog_comment_reactions for insert with check (auth.uid() = user_id);
create policy "user can update own" on public.blog_comment_reactions for update using (auth.uid() = user_id);
create policy "user can delete own" on public.blog_comment_reactions for delete using (auth.uid() = user_id);

create index on public.blog_comment_reactions(comment_id);
```

Les **réponses imbriquées** (commentaire sur commentaire) utilisent déjà la colonne `parent_id` existante de `blog_comments` — pas besoin de schéma supplémentaire.

### 2. Server functions (`src/lib/blog.functions.ts`)

- Étendre `listComments` pour retourner aussi : `author_verified` (depuis `profiles.verified_badge`), `author_is_doctor` (depuis `user_roles`), agrégat des réactions par `kind` et la réaction de l'utilisateur courant si connecté.
- Ajouter `toggleCommentReaction({ comment_id, kind })` — insert/update/delete selon l'état actuel (même `kind` = retirer).
- `addComment` accepte déjà `parent_id` — aucun changement, mais on l'utilisera côté UI pour répondre à n'importe quel commentaire (pas seulement aux racines).

### 3. UI commentaires (`src/components/blog/PostInteractions.tsx`)

Refonte de `CommentItem` :
- **Auteur** : avatar + nom cliquable → `/u/$id` (profil public), `<VerifiedBadge verified={...} />` à droite du nom si vérifié, petit libellé "Médecin" si applicable.
- **Barre de réactions** style Facebook : bouton "J'aime" par défaut avec popover au survol/clic montrant 6 émojis (👍 ❤️ 😂 😮 😢 😡). Compteurs affichés à côté. Réaction active mise en évidence.
- **Bouton Répondre** : ouvre un mini-éditeur inline (réutilise `addComment` avec `parent_id`). Les réponses peuvent elles-mêmes être répondues (rendu récursif limité visuellement à 3 niveaux d'indentation pour rester lisible, mais le threading reste illimité).
- Les réponses chargent et affichent leurs propres réactions.

### 4. Partage style X/Twitter (`src/components/blog/SharePost.tsx` — nouveau)

Composant bouton + popover affiché sous le titre de l'article :
- **Copier le lien** (clipboard) avec toast.
- **X (Twitter)** : `https://twitter.com/intent/tweet?text=...&url=...`
- **Facebook** : `https://www.facebook.com/sharer/sharer.php?u=...`
- **LinkedIn** : `https://www.linkedin.com/sharing/share-offsite/?url=...`
- **WhatsApp** : `https://wa.me/?text=...`
- **Telegram** : `https://t.me/share/url?url=...&text=...`
- **Email** : `mailto:?subject=...&body=...`
- Utilise `navigator.share()` si disponible (mobile) en option principale, sinon affiche le popover. Style identique à l'icône "Share" minimaliste de X.

Intégré dans `src/routes/blog.$slug.tsx` à côté de la métadonnée (date / temps de lecture).

### 5. Détails techniques

- **VerifiedBadge** : composant déjà présent (`src/components/VerifiedBadge.tsx`), réutilisé tel quel.
- **Lien profil** : utilise la route existante `/u/$id` (`src/routes/u.$id.tsx`).
- **Popover** : `@/components/ui/popover` (shadcn déjà disponible).
- **Sécurité** : rate-limit existant sur `addComment` reste actif ; les réactions sont protégées par les politiques RLS (`auth.uid() = user_id`).

### Fichiers touchés

- `supabase/migrations/<nouvelle>.sql` (créé)
- `src/lib/blog.functions.ts` (étendu)
- `src/components/blog/PostInteractions.tsx` (refonte commentaires)
- `src/components/blog/SharePost.tsx` (créé)
- `src/routes/blog.$slug.tsx` (intégration bouton partage)
