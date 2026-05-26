## Problème

`/social` est actuellement une route parente qui affiche directement le fil d’actualité. Les routes enfants `/social/groups` et `/social/groups/$slug` existent, mais la route parente ne rend pas d’`<Outlet />`. Résultat : quand vous cliquez sur **Groupes**, l’URL peut changer vers `/social/groups`, mais l’écran continue d’afficher la même page que `/social`.

## Plan de correction

1. **Créer une vraie page index pour le fil social**
   - Ajouter `src/routes/_authenticated/social.index.tsx`.
   - Y déplacer le contenu actuel du fil d’actualité depuis `src/routes/_authenticated/social.tsx`.
   - Cette page sera affichée uniquement sur `/social`.

2. **Transformer `src/routes/_authenticated/social.tsx` en layout parent**
   - Remplacer son contenu par une route layout minimale avec `<Outlet />`.
   - Cette route servira uniquement de conteneur pour :
     - `/social`
     - `/social/groups`
     - `/social/groups/$slug`

3. **Vérifier le lien Groupes**
   - Garder le lien `to="/social/groups"`.
   - Après correction, cliquer sur **Groupes** affichera la page `Groupes` avec le bouton **Créer un groupe**.

## Résultat attendu

```text
/social                 -> fil d’actualité
/social/groups          -> liste des groupes + bouton Créer un groupe
/social/groups/$slug    -> page détail d’un groupe
```

## Fichiers concernés

- `src/routes/_authenticated/social.tsx`
- `src/routes/_authenticated/social.index.tsx`