## Objectif

1. Ajouter un lien de navigation contextuel **"Retour à l'accueil"** (visiteur) / **"Mon profil"** (utilisateur connecté) visible sur le blog et sur toutes les pages.
2. Intégrer des **emplacements publicitaires natifs** dans le blog (index + article) au style portail MSN / Yahoo.

---

## 1. Lien contextuel "Accueil / Profil"

### Nouveau composant `src/components/HomeOrProfileLink.tsx`
- Lit `useAuth()` → si `user` connecté : libellé **« Mon profil »**, icône `UserCircle2`, destination `/profile`.
- Sinon : libellé **« Retour à l'accueil »**, icône `Home`, destination `/`.
- Variantes : `inline` (bouton ghost compact pour intégration dans un header de page) et `floating` (bouton fixe en bas à droite, visible sur mobile/desktop, masqué sur les routes `/`, `/login`, `/signup`, `/_authenticated/...`).

### Intégration globale
- **`src/routes/__root.tsx`** : ajouter `<HomeOrProfileLink variant="floating" />` après `<Outlet />`, juste avant le `<Toaster />`. Présent sur toutes les pages publiques.
- **`src/components/AppHeader.tsx`** : ajouter à côté du logo (desktop) un bouton inline `« Accueil »` ou `« Profil »` selon l'état de session, pour un accès immédiat sans dépendre du logo.

### Intégration spécifique blog
- **`blog.index.tsx`** : ajouter un bouton inline en haut du header de page (à gauche du titre « Blog Santé »).
- **`blog.$slug.tsx`** : remplacer/compléter le `<Link to="/blog">← Retour aux articles</Link>` existant par une rangée de fil d'Ariane comprenant `Accueil → Blog → Article` + bouton « Mon profil » à droite quand l'utilisateur est connecté.

---

## 2. Emplacements publicitaires style MSN / Yahoo

Réutilisation du composant existant `src/components/ads/AdSlot.tsx` (déjà branché sur la table `ad_creatives`, surfaces `feed`/`sidebar`, tracking impression/clic).

### Nouveau composant `src/components/blog/BlogAdBlock.tsx`
- Wrapper visuel sur `AdSlot` avec :
  - libellé « PUBLICITÉ » discret au-dessus (style portail).
  - encadré avec fond subtil `bg-muted/30`, bord arrondi, espacement vertical, badge « Sponsorisé ».
- Variantes : `banner` (pleine largeur, format paysage), `card` (insertion in-feed format carte article), `sidebar` (colonne droite article).

### Placements dans `blog.index.tsx`
- **Bandeau A** entre le hero et le rail « Tendances » → `<BlogAdBlock variant="banner" surface="feed" />`.
- **Cartes in-feed** : injecter une carte sponsorisée tous les 4 articles dans la grille « À la une » et « Plus d'articles » → `<BlogAdBlock variant="card" />` au milieu des `BlogCard`.
- **Bandeau B** entre deux sections par catégorie (après la 2ᵉ) → `<BlogAdBlock variant="banner" />` avec mots-clés dérivés de la catégorie courante (`keywords={[cat]}`).

### Placements dans `blog.$slug.tsx`
- **In-article** : insérer un bloc publicitaire au tiers et aux deux tiers du contenu Markdown (découpe du contenu rendu en sections).
- **Sidebar** : ajouter `<BlogAdBlock variant="sidebar" surface="sidebar" keywords={post.tags} />` dans `BlogSidebar` entre « À lire aussi » et « Tendances ».
- **Footer article** : `<BlogAdBlock variant="banner" />` juste avant la grille « Articles recommandés ».

---

## Détails techniques

- Aucun changement DB nécessaire (table `ad_creatives` et serverFn `pickAdsFor` déjà en place).
- Ciblage contextuel via `keywords={post.tags}` sur la page article pour ressembler à la pub contextuelle MSN/Yahoo.
- Tracking impression/clic déjà géré par `AdSlot`.
- Style : badge « Publicité » discret (gris, uppercase 10px) au-dessus, bordure plus légère que les cartes articles pour différencier visuellement sans masquer.

---

## Fichiers

**Créés**
- `src/components/HomeOrProfileLink.tsx`
- `src/components/blog/BlogAdBlock.tsx`

**Modifiés**
- `src/routes/__root.tsx` — bouton flottant global
- `src/components/AppHeader.tsx` — bouton inline accueil/profil
- `src/components/blog/BlogSidebar.tsx` — slot publicitaire sidebar
- `src/routes/blog.index.tsx` — bandeaux + cartes in-feed + bouton contextuel
- `src/routes/blog.$slug.tsx` — fil d'Ariane + pubs in-article et footer
