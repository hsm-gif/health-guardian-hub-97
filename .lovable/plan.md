## Problème

Le groupe « dede » existe bien en base et vous en êtes admin actif. Le souci n'est pas un problème d'accès aux données — c'est le **même bug de routing** qu'on a corrigé pour `/social`, mais au niveau en-dessous.

`src/routes/_authenticated/social.groups.tsx` est la route parente de `social.groups.$slug.tsx`. Or, ce fichier rend directement la **page de découverte des groupes** au lieu d'un `<Outlet />`. Résultat : quand vous allez sur `/social/groups/dede`, la route enfant correspond bien, mais l'écran continue d'afficher la liste des groupes — la page détail n'a aucun endroit pour s'afficher.

## Plan de correction

1. **Créer `src/routes/_authenticated/social.groups.index.tsx`**
   - Y déplacer tout le contenu actuel de `social.groups.tsx` (page de découverte + bouton « Créer un groupe »).
   - Route : `createFileRoute("/_authenticated/social/groups/")`.
   - S'affichera uniquement sur `/social/groups`.

2. **Transformer `src/routes/_authenticated/social.groups.tsx` en layout**
   - Remplacer son contenu par une route layout minimale qui rend `<Outlet />`.
   - Servira de conteneur pour `/social/groups` et `/social/groups/$slug`.

3. **Aucune modification** nécessaire dans `social.groups.$slug.tsx` ni dans les fonctions serveur — la logique métier et les permissions sont correctes.

## Résultat attendu

```text
/social/groups         -> liste des groupes + bouton Créer
/social/groups/dede    -> page détail du groupe « dede » (onglets Discussion / À propos / Membres / Paramètres)
```

## Fichiers concernés

- `src/routes/_authenticated/social.groups.tsx` (réduit à un layout avec `<Outlet />`)
- `src/routes/_authenticated/social.groups.index.tsx` (nouveau, contenu de la page actuelle)
