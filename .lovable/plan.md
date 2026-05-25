
# Refonte du blog — style portail MSN / Yahoo

Objectif : transformer `/blog` (et `/blog/$slug`) d'une grille simple en un **portail éditorial dense** inspiré de MSN, Yahoo News, Apple News et The Verge.

## 1. Page d'accueil du blog (`src/routes/blog.index.tsx`)

Nouvelle architecture en bandes empilées, façon portail :

```text
┌─────────────────────────────────────────────────────────┐
│  Barre de catégories horizontale (scrollable)           │
│  Santé · Prévention · Nutrition · Pédiatrie · ...       │
├─────────────────────────────────────────────────────────┤
│ ┌─────────────────────┐ ┌──────────┐ ┌──────────┐       │
│ │                     │ │ Article  │ │ Article  │       │
│ │   LEAD STORY        │ │  #2      │ │  #3      │       │
│ │   (grande photo,    │ ├──────────┤ ├──────────┤       │
│ │   titre XL)         │ │ Article  │ │ Article  │       │
│ │                     │ │  #4      │ │  #5      │       │
│ └─────────────────────┘ └──────────┘ └──────────┘       │
├─────────────────────────────────────────────────────────┤
│  🔥 TENDANCES — rail horizontal scroll                  │
│  [card][card][card][card][card] →                       │
├─────────────────────────────────────────────────────────┤
│  Bande "À la une" : 4 cartes moyennes en grille         │
├─────────────────────────────────────────────────────────┤
│  Section par catégorie (Nutrition) : 1 héros + 3 liste  │
│  Section par catégorie (Prévention) : idem              │
│  Section par catégorie (Innovations) : idem             │
├─────────────────────────────────────────────────────────┤
│  Grille "Plus d'articles" (12 cartes compactes)         │
└─────────────────────────────────────────────────────────┘
```

Détails visuels :
- Typographie éditoriale serif pour les titres (déjà disponible via tokens), sans-serif pour le corps.
- Cartes denses avec **catégorie en label coloré au-dessus du titre**, méta-infos (auteur médecin + badge vérifié, date, temps de lecture, vues, commentaires) sous le titre.
- Hover : léger zoom image + soulignement titre, pas d'élévation lourde.
- Compteurs `Eye`, `MessageCircle`, `ArrowBigUp` discrets en bas de carte.
- Mode sombre/clair conservé via tokens `src/styles.css`.

Logique de répartition côté client (pas de nouvelle requête serveur) :
- Réutiliser `listPublishedPosts` (déjà appelé) + `listTrendingPosts` (déjà existant).
- Trier/grouper en mémoire : `lead = posts[0]`, `secondary = posts.slice(1,5)`, `trending = listTrendingPosts`, `byCategory = groupBy(tags[0])`, `rest = posts.slice(N)`.
- Si une catégorie a < 4 articles, la section est masquée.

## 2. Barre de catégories

- Nouvelle sous-composant `BlogCategoryBar.tsx` (rail horizontal, sticky sous le header).
- Catégories dérivées des `tags` distincts des posts publiés (côté client, set + tri par fréquence, top 10).
- Filtrage local : clic sur catégorie → filtre la grille principale via `useState`, pas de nouvelle route.

## 3. Page article (`src/routes/blog.$slug.tsx`)

Adopter une mise en page magazine type Yahoo/MSN article :
- **Hero pleine largeur** avec image de couverture + dégradé bas + titre superposé blanc.
- Sous-titre / excerpt en gros sous le hero.
- Bandeau auteur sticky horizontal : avatar + nom + badge vérifié + bouton "Voir profil" + bouton "Suivre" (existe déjà via `MessageUserButton` patterns), + `SharePost` à droite.
- Colonne d'article centrée (max-width ~720px) avec typographie éditoriale agrandie.
- Sidebar droite sur ≥ lg : "À lire aussi" (3 articles de même catégorie), "Tendances" (top 5 par vues).
- En bas de l'article : grille "Articles recommandés" (6 cartes) avant les commentaires.
- Commentaires : conserver le `PostInteractions` existant tel quel.

## 4. Tokens & styles

- Ajouter dans `src/styles.css` quelques tokens dédiés : `--blog-category-accent`, `--blog-hero-overlay`, classes utilitaires pour les labels de catégorie colorés (couleur par hash du tag).
- Aucune couleur en dur dans les composants — uniquement via tokens.

## Fichiers touchés

- **Modifié** : `src/routes/blog.index.tsx` (refonte complète JSX, même data fetch).
- **Modifié** : `src/routes/blog.$slug.tsx` (nouvelle mise en page magazine).
- **Créé** : `src/components/blog/BlogCategoryBar.tsx`.
- **Créé** : `src/components/blog/BlogHeroLead.tsx` (la carte lead géante).
- **Créé** : `src/components/blog/BlogCard.tsx` (carte réutilisable, variantes `lead | medium | compact | rail`).
- **Créé** : `src/components/blog/BlogTrendingRail.tsx`.
- **Créé** : `src/components/blog/BlogCategorySection.tsx` (1 héros + liste à droite).
- **Créé** : `src/components/blog/BlogSidebar.tsx` (pour la page article).
- **Modifié** : `src/styles.css` (tokens et utilitaires).

## Hors scope

- Aucun changement à `blog.functions.ts` (mêmes endpoints réutilisés).
- Aucun changement au schéma DB.
- Aucun changement au système de commentaires/réactions/partage (déjà livré).
- Aucun changement à la page admin / éditeur.

## Note

Souhaites-tu que je te propose 3 directions visuelles rendues (palette/typo/layout MSN vs Yahoo vs The Verge) avant d'implémenter, ou j'implémente directement le portail décrit ci-dessus ?
