## Diagnostic

Le sélecteur de langue fonctionne bien (le state `lang` change et `document.documentElement.dir` bascule à `rtl`), mais **le refactor "Cloud White" a introduit beaucoup de texte français en dur** dans les pages refaites — d'où l'impression "rien ne change quand je clique sur العربية". En plus, deux problèmes techniques amplifient l'effet :

1. **Textes hard-codés en français** dans `src/routes/index.tsx` (et probablement `about.tsx`, `contact.tsx`, `pricing.tsx`, `dashboard.tsx`) :
   - Hero/Bento : `"Produit"`, `"Découvrir"`, `"Voir la démo"`.
   - Section FinalCTA entière : titre H2, sous-titre, boutons "Créer un compte" / "Nous contacter".
   - Footer : titres colonnes `"Produit"`/`"Société"/`"Légal"`, liens `"Démo"`/`"Presse"`/`"Confidentialité"`/`"Conditions"`, mentions `"© MediLink"` et `"Fait avec soin…"`.
   - `aria-label`s : `"Menu"`, `"Fermer"`.

2. **Flash d'hydratation** : `RootShell` sert `<html lang="ar" dir="rtl">` en SSR, puis `I18nProvider` re-détecte la langue au premier `useEffect` et flippe éventuellement à `ltr`. Résultat : la page monte en RTL, puis saute en LTR (ou l'inverse) — l'utilisateur voit un "flash" et croit que le clic ne prend jamais.

3. **Layout RTL du Bento** : quelques cartes utilisent `flex items-start gap-4` et des marges directionnelles Tailwind (`ml-*`, `pl-*`) qui ne se retournent pas automatiquement. Les icônes lucide s'auto-mirrorent déjà via la règle globale (bien), mais l'ordre visuel des tuiles multi-colonnes reste à valider en RTL.

## Ce que je vais faire

### 1. i18n complet des pages du portail refait

Remplacer toute chaîne française littérale par `t("clé")` dans :
- `src/routes/index.tsx` (Hero, Bento, FinalCTA, Footer, mobile sheet).
- `src/routes/about.tsx`, `src/routes/contact.tsx`, `src/routes/pricing.tsx`.
- `src/routes/_authenticated/dashboard.tsx` (sidebar, cartes profil, actions rapides, titres de sections).

Ajouter les nouvelles clés (`landing_final_cta_title`, `landing_final_cta_sub`, `landing_footer_col_product`, `landing_footer_made_with`, `landing_bento_discover`, `common_menu`, `common_close`, etc.) dans les **4 dictionnaires** de `src/lib/i18n.tsx` : `ar`, `fr`, `en`, `ber`.

### 2. Fix du flash d'hydratation RTL

- Injecter dans `RootShell` un `<script>` inline exécuté avant hydratation qui lit `localStorage.lang` (fallback `navigator.language`) et positionne `document.documentElement.lang`/`dir` immédiatement. Le résultat : plus de saut visible entre le rendu SSR (RTL par défaut) et l'état final choisi par l'utilisateur.
- Aligner `detectInitialLang` dans `src/lib/i18n.tsx` sur la même logique pour éviter la divergence.

### 3. Audit et corrections RTL layout

- Convertir en propriétés logiques (`ms-*` / `me-*` / `ps-*` / `pe-*` / `start-*` / `end-*`) les marges/padding directionnels des composants Bento, Hero, LandingNav, LandingFooter et du header dashboard.
- Vérifier que `tracking-[0.2em]` et `tracking-tight` sont bien annulés en `dir="rtl"` (déjà couverts par `[class*="tracking-"]` mais confirmer sur les titres Bento).
- Sur le Wordmark et le sélecteur de langue mobile, vérifier l'ordre d'affichage et l'alignement.

### 4. Vérification automatisée

Étendre le harness `tests/visual-rtl/` :
- Ajouter un check DOM : après chargement RTL, extraire toutes les chaînes latines visibles (>3 lettres) et échouer si l'une correspond à un mot français connu ("Produit", "Découvrir", "Confidentialité", etc.). Cela attrape les régressions de texte hard-codé.
- Régénérer les baselines RTL une fois les corrections appliquées et relancer `node tests/visual-rtl/run.mjs` pour confirmer.

## Portée hors périmètre (à décider séparément)

Les pages admin (`admin.*`), clinic (`clinic.*`) et patient (`patient.*`) contiennent **beaucoup** de texte historiquement non traduit. Les traiter dans le même passage triplerait la charge. Je propose de les laisser telles quelles pour l'instant et d'ouvrir un chantier séparé "i18n complet des espaces authentifiés" si vous le souhaitez.

## Détails techniques (pour référence)

- Fichiers modifiés (attendu) : `src/lib/i18n.tsx`, `src/routes/__root.tsx`, `src/routes/index.tsx`, `src/routes/about.tsx`, `src/routes/contact.tsx`, `src/routes/pricing.tsx`, `src/routes/_authenticated/dashboard.tsx`, `src/styles.css` (uniquement si un ajustement d'override RTL est requis), `tests/visual-rtl/capture.mjs` (+ nouvel `assert-no-french.mjs`).
- Pas de changement backend, pas de migration, pas de nouvelles dépendances.
- Le script anti-flash inline dans `RootShell` reste minimal (< 200 octets) et ne dépend d'aucun module.
