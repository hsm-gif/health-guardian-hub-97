
## 1. Polls dans les publications (style X / Twitter)

### Base de données (migration)
- `social_post_polls` — un par post : `post_id (PK, FK→social_posts)`, `question text`, `closes_at timestamptz`, `allow_multiple bool default false`
- `social_post_poll_options` — `id, poll_post_id, label text, position int` (2 à 4 options)
- `social_post_poll_votes` — `poll_post_id, option_id, user_id`, contrainte d'unicité `(poll_post_id, user_id)` quand `allow_multiple=false`
- RLS :
  - Lecture des polls / options : suivre la visibilité du post parent (réutilise les policies existantes via `EXISTS social_posts`)
  - Vote : authentifié, `user_id = auth.uid()`, refusé si `closes_at < now()`
  - Création poll / options : auteur du post uniquement
- Fonction `security definer` `get_poll_results(_post_id uuid)` → renvoie `[{option_id, label, votes, percent}]` + total, agrégé côté SQL (évite de lire tous les votes côté client)

### Server functions (`src/lib/social-polls.functions.ts`)
- `createPostWithPoll` (étend la création) : crée le post + poll + options dans une transaction logique (validation Zod : 2-4 options, longueur ≤ 80, durée 1h/6h/1j/3j/7j)
- `votePoll({ post_id, option_ids[] })` : valide ouverture, applique unicité, autorise changement de vote tant que sondage ouvert
- `getPollResults({ post_id })` : appelle la RPC, renvoie aussi `my_vote`

### UI
- **Composer** (`social.tsx` / `CreatePostDialog`) : nouveau bouton « Sondage » qui ouvre un panneau avec champ question, 2-4 options (ajouter/retirer), durée (select), case « choix multiples ». Désactive l'upload image quand un sondage est actif (cohérent avec X).
- **PostCard** : si `poll` présent, rend un bloc :
  - Avant vote : liste cliquable d'options (pleine largeur, bordure)
  - Après vote ou sondage fermé : barres de progression + pourcentage + total de votes + temps restant / « Terminé »
  - Réutilise `useQuery` + invalidation à la mutation
- Restriction métier : bouton « Sondage » visible uniquement pour `doctor`, `clinic_admin`, `supplier`, `lab_technician`, `platform_admin` (médecins & prestataires)

## 2. Lien direct vers les publications partagées depuis le profil utilisateur (style LinkedIn)

Le profil public existe déjà à `/u/$id` mais ne montre pas les publications.

### Changements
- Ajout d'un onglet / section « Publications » sur `/u/$id` :
  - Liste paginée des `social_posts` de cet auteur, audience = `public`, non anonymes, triés `created_at desc`
  - Limite initiale 10, bouton « Voir plus »
  - Réutilise un composant `<PostCard>` extrait depuis `social.tsx` (refactor léger) pour rendre identique au feed (texte, image, sondage, réactions, lien vers le post)
- Bouton « Partager » sur chaque post (déjà dans le feed) copie l'URL `/u/{authorId}#post-{postId}` et scroll vers l'ancre — ancres `id="post-{id}"` ajoutées sur PostCard
- Sur `/profile` (page perso), même section « Mes publications » au-dessus des préférences pour cohérence

### SEO / partage
- `head()` de `/u/$id` enrichi via `loader` : ajoute `og:description` = bio du médecin, `og:image` = avatar_url

## 3. Hors scope
- Notifications de vote / fermeture de sondage
- Édition d'un sondage après publication (standard X : impossible)
- Republication / repost (LinkedIn « reshare »)
- Analytique avancée des sondages

## Détails techniques
- Refactor : extraire `PostCard`, `Reactions`, `CommentList` de `social.tsx` vers `src/components/social/PostCard.tsx` pour réutilisation sur `/u/$id` et `/profile`
- Validation Zod côté serveur pour tous les inputs polls
- Realtime non requis pour MVP (revalidation via `queryClient.invalidateQueries(["poll", postId])` après vote)
