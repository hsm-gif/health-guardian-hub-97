## Objectif

Combler 3 écarts identifiés vs Doctolib :
1. **UX patient en retrait** (parcours de prise de RDV, recherche, lisibilité)
2. **App mobile patient peu fluide** (perf, gestes, offline, PWA)
3. **Internationalisation faible** (langues, devises, fuseaux, formats, RTL partiel)

Livraison en 3 lots indépendants, chacun testable seul.

---

## Lot 1 — UX patient niveau Doctolib

### 1.1 Refonte du parcours de recherche & prise de RDV
- Page `/` : barre de recherche unifiée (spécialité + ville + date) avec auto-complétion (debounce 200ms, top résultats récents).
- Page résultats `/search` : filtres latéraux persistants (spécialité, secteur conventionnement, langue parlée, téléconsultation oui/non, distance, prochains créneaux <48h), tri par "premier dispo".
- Carte interactive synchronisée avec la liste (hover = highlight).
- Fiche médecin (`u.$id.$slug.tsx`) : sticky agenda à droite sur desktop, agenda en bas plein écran sur mobile, créneaux groupés par jour avec navigation semaine.
- Confirmation RDV en 2 écrans max (motif + créneau → récap + confirm).

### 1.2 Composants UX manquants
- **Skeleton loaders** systématiques (recherche, agenda, fiches) au lieu de spinners.
- **Empty states** illustrés avec CTA contextuels.
- **Toasts** unifiés (succès vert, erreur rouge, info bleu) avec action "Annuler" pour les actions destructives.
- **Breadcrumbs** sur tous les écrans profonds (>2 niveaux).
- **Command palette** (`⌘K`) pour pros : navigation rapide.

### 1.3 Accessibilité & lisibilité
- Audit a11y (contraste AA, focus visible, ARIA labels sur tous les boutons icônes).
- Typographie : hiérarchie claire (h1 32/h2 24/h3 18/body 16, line-height 1.5).
- Navigation clavier complète sur agenda et formulaires.

---

## Lot 2 — App mobile patient fluide

### 2.1 Performance perçue
- **Code-splitting agressif** par route (déjà partiel avec TanStack, vérifier les `_authenticated/*` patient).
- **Préchargement intelligent** : `Link preload="intent"` sur les CTA principaux.
- **Images responsives** : `srcset` + format AVIF/WebP via `vite-imagetools` pour avatars médecins et logos cliniques.
- **LCP < 2.5s** sur 3G : preload hero, fonts `display: swap`, supprimer JS bloquant.
- **Virtualisation** des longues listes (résultats recherche, historique RDV) via `@tanstack/react-virtual`.

### 2.2 Gestes & ergonomie mobile
- Drawer bottom-sheet (vaul, déjà installé) pour filtres et détails RDV sur mobile.
- Swipe pour naviguer entre jours d'agenda.
- Pull-to-refresh sur listes RDV et notifications.
- Boutons CTA minimum 44×44px, zones tactiles confortables.
- Header sticky compact au scroll.

### 2.3 Mode hors-ligne léger (manifest-only, pas de PWA complète)
- Manifest `manifest.json` + icônes pour "Ajouter à l'écran d'accueil" (installable sans service worker, conforme aux contraintes Lovable).
- Cache react-query persisté (`localStorage`) pour : prochains RDV, ordonnances actives, fiche patient → consultables sans réseau.
- Bandeau "Hors-ligne" discret quand `navigator.onLine === false`.

### 2.4 Notifications & retour visuel
- Notifications push web (opt-in) pour rappels RDV J-1 et changements de statut (avec consentement explicite).
- Haptic feedback (`navigator.vibrate`) sur actions clés mobile (confirmation RDV, ajout panier).

---

## Lot 3 — Internationalisation

### 3.1 Infrastructure i18n
- Audit `src/lib/i18n.tsx` actuel : étendre la liste des langues supportées.
- **Langues cibles V1** : FR (existant), AR (existant, vérifier RTL complet), EN, ES.
- **Langues V2** : DE, IT, PT.
- Extraction de toutes les chaînes en dur restantes via grep `>[A-Z][a-z]+ ` dans `src/routes/` et `src/components/`.
- Fichiers JSON par langue dans `src/locales/{lang}/common.json`, chargement à la demande (dynamic import).

### 3.2 RTL complet
- Audit visuel de tous les écrans en arabe : alignements, icônes directionnelles (chevrons), marges logiques (`ms-*` / `me-*` au lieu de `ml-*` / `mr-*`).
- Tester `dir="rtl"` sur tous les composants shadcn personnalisés.

### 3.3 Formats locaux
- Étendre `src/lib/format.ts` : `formatCurrency(amount, currency, lang)`, `formatPhone`, `formatAddress` par pays.
- **Devises** : DZD, EUR, USD, MAD, TND minimum. Détection auto via pays storefront, override utilisateur.
- **Fuseaux horaires** : tous les RDV stockés UTC (vérifier), affichés dans le fuseau utilisateur via `Intl.DateTimeFormat` + `timeZone`.
- **Téléphones** : `libphonenumber-js` pour validation/formatage selon pays.

### 3.4 Sélecteur langue/pays
- Sélecteur dans `AppHeader.tsx` (drapeau + code langue) et footer.
- Préférence persistée côté user (`profiles.preferred_language`, `profiles.preferred_country`) + cookie fallback.
- Détection initiale via `Accept-Language` côté SSR.

### 3.5 SEO international
- Balises `hreflang` par route via `head()` TanStack.
- URLs localisées optionnelles (`/fr/...`, `/en/...`) — V2 si besoin.
- `og:locale` et `og:locale:alternate` dans les meta.

---

## Détails techniques

### Fichiers principaux à créer/modifier

**Lot 1** :
- `src/routes/index.tsx` — barre recherche unifiée
- `src/routes/search.tsx` — nouvelle page résultats (à créer)
- `src/routes/u.$id.$slug.tsx` — agenda sticky responsive
- `src/components/ui/skeleton.tsx` — variantes prêtes (card, list, agenda)
- `src/components/CommandPalette.tsx` — nouveau, `cmdk` déjà via shadcn

**Lot 2** :
- `vite.config.ts` — ajout `vite-imagetools`
- `src/lib/query-client.ts` — persister via `@tanstack/query-sync-storage-persister`
- `src/components/mobile/BottomSheet.tsx` — wrapper vaul
- `src/hooks/use-pull-refresh.ts` — nouveau
- `public/manifest.json` — manifest installable (sans SW)
- `src/routes/__root.tsx` — link manifest, theme-color

**Lot 3** :
- `src/lib/i18n.tsx` — refactor multi-lang
- `src/locales/{fr,ar,en,es}/common.json` — extraction
- `src/lib/format.ts` — currency/phone/timezone
- `src/components/LanguageSwitcher.tsx` — nouveau
- Migration DB : ajout `preferred_language`, `preferred_country`, `preferred_currency` sur `profiles`
- `bun add libphonenumber-js @tanstack/query-sync-storage-persister vite-imagetools @tanstack/react-virtual`

### Mesure de succès (à instrumenter via `storefront_events` adapté pour analytics globales)
- Lot 1 : taux de conversion recherche → RDV confirmé, temps moyen prise de RDV.
- Lot 2 : LCP / INP mobile (Web Vitals), bounce rate mobile.
- Lot 3 : répartition trafic par langue, taux d'erreur formulaires par locale.

---

## Ordre de livraison recommandé

1. **Lot 1.1 + 1.2** (parcours RDV + composants UX) — impact utilisateur immédiat
2. **Lot 2.1 + 2.2** (perf + gestes mobiles)
3. **Lot 3.1 + 3.3 + 3.4** (i18n EN/ES + formats + switcher)
4. **Lot 1.3** (a11y) + **Lot 2.3** (offline) + **Lot 3.2** (RTL audit)
5. **Lot 2.4** (push) + **Lot 3.5** (SEO i18n)

Chaque sous-lot est mergeable indépendamment.

---

## Questions pour cadrer avant build

1. **Langues prioritaires V1** : confirmer FR + AR + EN + ES, ou autres priorités (DE pour marché européen ?) ?
2. **Périmètre mobile** : on reste sur web responsive + PWA installable, ou tu veux qu'on évalue React Native plus tard ?
3. **Refonte parcours RDV** : tu veux qu'on parte d'une maquette Doctolib comme référence visuelle ou on définit notre propre direction ?