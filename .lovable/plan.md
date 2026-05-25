
## Objectif

1. Autoriser les **fournisseurs** (`supplier`) à rédiger des articles de blog (en plus des médecins et admins).
2. Ajouter dans l'éditeur la possibilité de **générer un article complet et une image de couverture par IA**, accessible aux médecins, fournisseurs et admins.
3. Afficher à chaque utilisateur un **compteur de tokens / images** mensuel, plafonné selon son abonnement. L'infra existe déjà : `ai_usage_counters`, `ai_usage_logs`, `subscription_plans.text_tokens_monthly / image_count_monthly`, et `src/lib/ai-quota.ts` (`assertQuota` + `recordUsage`).

## 1. Base de données (migration)

- Mettre à jour la politique RLS `blog_posts_doctor_own` → la renommer `blog_posts_author_own` et autoriser `doctor`, `supplier`, `platform_admin` en `USING` + `WITH CHECK`.
- `author_role` est un `text` libre → aucune contrainte CHECK à modifier, on y écrira `'supplier'` quand l'auteur est fournisseur.
- Créer (si absent) un bucket Storage public `blog-covers` + policies (lecture publique, écriture authentifiée dans son propre dossier `{user_id}/...`) pour stocker les images générées par IA.

## 2. Server functions (TanStack `createServerFn`)

**`src/lib/blog.functions.ts`** (modifié) :
- `upsertPost` : ajouter `supplier` à la liste des rôles autorisés, et écrire `author_role = 'supplier'` quand c'est le cas.

**`src/lib/blog-ai.functions.ts`** (créé) :
- `generateBlogArticle({ topic, language: 'fr' | 'ar', tone, length })`
  - `requireSupabaseAuth` → vérifie le rôle (doctor/supplier/admin) → `assertQuota({ tokens: estimate })` → `generateText` via Lovable AI Gateway, modèle par défaut `google/gemini-3-flash-preview`, avec `Output.object` schéma Zod `{ title, slug, excerpt, content_md, tags[], seo_title, seo_description }` → `recordUsage({ feature: 'blog_article', tokens_in, tokens_out })`.
  - Retourne le brouillon que l'éditeur pré‑remplit.
- `generateBlogImage({ prompt, postSlug? })`
  - `assertQuota({ images: 1 })` → appel `https://ai.gateway.lovable.dev/v1/chat/completions` avec `google/gemini-3.1-flash-image-preview` et `modalities: ["image","text"]`, on lit le data‑URL renvoyé dans le delta, on l'upload via `supabaseAdmin.storage.from('blog-covers').upload(...)` → `recordUsage({ feature: 'blog_image', image_count: 1 })`.
  - Retourne `{ url, alt }` à coller dans `cover_url` / `cover_alt`.
- `getMyAiUsage()` (GET, auth) : retourne `{ plan_code, plan_name, text_tokens_used, text_tokens_monthly, image_count_used, image_count_monthly, period_end }` pour le widget compteur.

Erreurs `QuotaExceededError` : renvoyées avec un message clair, affichées en toast côté UI avec lien `/pricing`.

## 3. UI

- **Gate de la page éditeur** (`src/routes/_authenticated/admin.blog.tsx`) : autoriser `isPlatformAdmin || isDoctor || isSupplier` (les non‑admins voient seulement leurs articles via `listMyPosts`, déjà en place).
- **Lien de navigation** : ajouter "Mon blog" dans la sidebar / menu utilisateur, visible si l'utilisateur peut être auteur.
- **Éditeur** (`admin.blog.tsx`) :
  - Bouton **"Générer avec l'IA"** → ouvre `AiArticleDialog` (sujet, langue FR/AR, ton, longueur) → appelle `generateBlogArticle` → remplit titre, slug, excerpt, contenu, tags, SEO.
  - Bouton **"Générer la couverture IA"** à côté du champ `cover_url` → appelle `generateBlogImage` avec un prompt pré‑rempli depuis le titre.
- **Widget compteur** (`src/components/AiUsageWidget.tsx`) :
  - Deux barres de progression : tokens texte (used / monthly) et images (used / monthly), période, code du plan, lien "Mettre à niveau".
  - Inséré en haut de l'éditeur blog et sur `/_authenticated/profile.tsx`.

## 4. Vérification

- `psql` pour vérifier la RLS mise à jour.
- Connecté en tant que supplier : ouvrir `/admin/blog`, générer un article + une couverture, sauvegarder en brouillon puis publier.
- Vérifier que le widget compteur reflète l'usage immédiatement.

## Fichiers touchés

- Migration : RLS `blog_posts`, bucket `blog-covers`.
- `src/lib/blog.functions.ts` (modifié), `src/lib/blog-ai.functions.ts` (créé).
- `src/components/AiUsageWidget.tsx` (créé), `src/components/blog/AiArticleDialog.tsx` (créé).
- `src/routes/_authenticated/admin.blog.tsx` (gate + boutons IA + widget).
- `src/routes/_authenticated/profile.tsx` (widget).
- `src/components/AppHeader.tsx` ou sidebar (lien "Mon blog" pour suppliers/doctors).
