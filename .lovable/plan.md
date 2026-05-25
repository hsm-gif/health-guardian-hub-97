# Blog médical — dashboard de rédaction & engagement

## Objectif
Étendre le blog existant pour permettre aux **administrateurs plateforme ET aux médecins** de rédiger des articles riches (photos, vidéos, embeds), afficher le profil de l'auteur (médecin / cabinet) avec lien direct, ouvrir les **commentaires** et **votes**, compter les **lectures** et **promouvoir** automatiquement les articles les plus consultés. Bouton de raccourci "Rédiger un article" sur le dashboard médecin.

## Modèle de données (migration)

Nouvelles colonnes sur `blog_posts` :
- `author_role` text — `'platform_admin' | 'doctor'`
- `clinic_id` uuid null — lien vers le cabinet du médecin (FK `clinics.id`)
- `cover_alt` text — accessibilité
- `view_count` int default 0
- `vote_score` int default 0 (cache: upvotes − downvotes)
- `comment_count` int default 0
- `featured_rank` int null — calculé périodiquement pour le carrousel "Tendances"

Nouvelles tables :
- `blog_comments` (id, post_id, author_id, parent_id null, body, status `pending|approved|hidden`, created_at)
- `blog_votes` (post_id, user_id, value `1|-1`, PK composite) — un vote par utilisateur
- `blog_views` (id, post_id, viewer_hash, viewed_at) — dédup 24 h par hash (ip+ua) pour anti-spam

RLS :
- `blog_posts` : politique élargie — un médecin (rôle `doctor`) peut INSERT/UPDATE ses propres articles ; admin garde le contrôle total. Lecture publique des `published`.
- `blog_comments` : lecture publique des `approved` ; auteur peut créer si authentifié ; admin/auteur de l'article peuvent modérer.
- `blog_votes` : authentifié uniquement ; user_id = auth.uid().
- `blog_views` : insert public (anon ok), select admin uniquement.

Triggers :
- recalcul `comment_count` sur insert/delete de `blog_comments` (status approved).
- recalcul `vote_score` sur insert/update/delete de `blog_votes`.

Fonction SQL `refresh_trending_posts()` : top 10 par formule `view_count * 0.6 + vote_score * 5 + recency_decay`, met à jour `featured_rank`. Appelée à chaque incrément de vue (throttlée côté serveur).

## Server functions (`src/lib/blog.functions.ts`)

Ajouts :
- `listMyPosts()` — articles du médecin connecté (drafts + publiés).
- `upsertPost` étendu : accepte `clinic_id`, autorise rôle `doctor` (gate `assertCanAuthor`).
- `recordView({ slug })` — public, dédup 24 h par hash, incrémente `view_count`, appelle `refresh_trending_posts` si seuil atteint.
- `listTrendingPosts({ limit })` — public, `featured_rank IS NOT NULL ORDER BY featured_rank`.
- `togglePostVote({ post_id, value })` — auth.
- `listComments({ post_id })` — public, status approved, threaded.
- `addComment({ post_id, parent_id?, body })` — auth ; status `approved` par défaut sauf si nouvel utilisateur (`pending`).
- `moderateComment({ id, status })` — admin ou auteur de l'article.
- `getPostBySlug` étendu : joint le profil auteur (`profiles.full_name`, `avatar_url`, rôle) + clinique (`name, slug`) pour affichage de la carte auteur.

## Éditeur riche (composant `src/components/blog/RichEditor.tsx`)

Basé sur **Tiptap** (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-link`, `@tiptap/extension-youtube`, `@tiptap/extension-placeholder`, `@tiptap/extension-typography`).

Barre d'outils flottante :
- titres H2/H3, gras/italique/souligné, listes, citations, code
- insertion d'image (upload vers bucket `blog-media` via signed URL — drag & drop + paste)
- insertion vidéo YouTube/Vimeo (URL → embed)
- séparateur, lien
- bouton "Insérer mon profil/cabinet" qui injecte une carte spéciale `<author-card />` rendue côté lecture en lien vers `/book/$doctorId` ou `/clinic/$slug`

Le contenu est stocké en **HTML sanitizé** (DOMPurify côté serveur) dans `content_md` (renommé conceptuellement, schéma inchangé). Conversion une-fois des anciens markdown via `marked` au rendu si la valeur ne commence pas par `<`.

Bucket Storage `blog-media` : public-read, write authentifié, RLS par dossier `{user_id}/...`.

## Pages

### `/_authenticated/doctor.blog.tsx` (nouveau — médecin)
Liste "Mes articles" + bouton "Nouvel article" → éditeur plein écran. Statut, vues, score, commentaires en attente.

### `/_authenticated/doctor.blog.edit.$id.tsx` et `.new.tsx`
Éditeur Tiptap pro : panneau latéral pour titre, slug auto, excerpt, cover image (upload), tags, SEO, statut, sélection clinique. Aperçu en direct.

### `/_authenticated/admin.blog.tsx` (existant — refactor)
Remplacer `<Textarea>` par le même `<RichEditor>`. Ajouter colonnes vues / score / commentaires + bouton modération.

### `/_authenticated/admin.blog.comments.tsx` (nouveau)
File d'attente de modération globale.

### `/blog/$slug.tsx` (existant — enrichi)
- rendu HTML sanitizé
- **carte auteur** : avatar, nom, rôle, lien vers profil médecin (`/book/$doctorId`) ou cabinet (`/clinic/$slug`)
- compteur de lectures, badge "Tendance" si `featured_rank ≤ 10`
- boutons vote ↑/↓ (auth requis, redirige sinon)
- fil de **commentaires** threadé (1 niveau de réponse), formulaire en bas
- `recordView` appelé une fois au mount

### `/blog/index.tsx` (existant — enrichi)
- bandeau "Tendances" en haut (carrousel des `listTrendingPosts`)
- chaque carte affiche vues + score
- filtre par tag conservé

### `/_authenticated/dashboard.tsx` (médecin)
Ajouter une carte CTA proéminente "Rédiger un article" (icône `PenSquare`) → `/_authenticated/doctor/blog/new`. Visible uniquement si rôle `doctor`.

## Sécurité & qualité
- HTML sanitizé serveur via `isomorphic-dompurify` avant insert/update.
- Upload limité à 10 Mo, MIME image/* et video/mp4 uniquement.
- Rate-limit `addComment` (1 / 10 s par user), `recordView` (1 / slug / 24 h / hash).
- Validation Zod sur tous les endpoints.

## Hors périmètre
- Notifications email pour commentaires (peut être ajouté plus tard).
- Versioning d'article / draft autosave (uniquement save manuel pour l'instant).
- Traduction multi-langue des articles.

## Question ouverte
Les commentaires de **patients non vérifiés** doivent-ils être en `pending` (modération a priori) ou `approved` immédiatement avec signalement a posteriori ? Mon défaut : **approved immédiatement** + bouton signalement, pour ne pas freiner l'engagement. Dites-moi si vous préférez modération a priori.
