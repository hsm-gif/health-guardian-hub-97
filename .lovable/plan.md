
## Objectif

1. Internationaliser la landing page en 4 langues : **Français (défaut), Arabe (RTL), Anglais, Tamazight (latin)**.
2. Remplacer `PlatformLogo` par un nouveau **monogramme kufique "ML"** pour la marque **MediLink**, et mettre à jour le wordmark partout où il apparaît.

Travail purement présentation — aucune migration, aucune server function, aucun changement métier.

## Phase 1 — i18n landing

### Audit
- Le projet a déjà `src/lib/i18n.tsx` (utilisé ailleurs). Réutiliser ce système, ne pas en créer un nouveau.
- Vérifier les langues déjà supportées ; ajouter `en` et `ber` si absentes, conserver `fr` et `ar`.
- Sélecteur de langue déjà présent dans `LandingNav` — étendre la liste à 4 entrées avec drapeau/code.

### Extraction des chaînes
Toutes les chaînes en dur des composants landing seront déplacées dans le dictionnaire i18n sous la clé racine `landing.*` :

```
landing.nav.{home,features,doctors,blog,faq,contact,login,dashboard}
landing.hero.{eyebrow,title,subtitle,ctaPatient,ctaPro}
landing.trust.{doctors,clinics,teleconsults,label_*}
landing.features.{title,subtitle,items.{appointments,tele,records,prescriptions,lab,pharmacy,rfq,storefronts,ai}.{title,desc}}
landing.audience.{patients,doctors,clinics,suppliers}.{title,desc}
landing.process.{title,steps.{1,2,3}.{title,desc}}
landing.testimonials.{title,items}
landing.cta.{title,subtitle,primary,secondary}
landing.footer.{tagline,col.{platform,pro,legal,contact},rights}
```

Fichiers édités :
- `src/lib/i18n.tsx` : ajouter `en`, `ber` à la liste + bloc `landing.*` dans chaque dictionnaire (fr, ar, en, ber). Traductions humaines (pas auto-translate runtime) pour qualité.
- Composants landing (`src/routes/index.tsx` + les sections inline qu'il contient) : remplacer chaînes littérales par `t("landing.xxx")`.

### Direction RTL
- `__root.tsx` (ou wrapper équivalent) applique déjà `dir` selon la locale (à vérifier). Si non, ajouter `<html dir={locale === 'ar' ? 'rtl' : 'ltr'}>` via head dynamique.
- Les arches mauresques et le pattern zellige sont symétriques → pas d'ajustement. Les flèches/CTA utilisent `rtl:rotate-180` sur icônes directionnelles si besoin.

### Sélecteur de langue
- Dropdown dans la navbar (desktop) + dans le Sheet mobile : `FR · AR · EN · ⵣ` avec libellés natifs (`Français`, `العربية`, `English`, `Tamaziɣt`).
- Persistance via la mécanique existante de `i18n.tsx` (localStorage).

## Phase 2 — Nouveau logo "MediLink"

### Création
Remplacer `src/components/andalusia/PlatformLogo.tsx` par un **monogramme kufique géométrique "ML"** :
- SVG inline 48×48, grille carrée stricte (style kufique carré / square kufic).
- Lettres M et L imbriquées en traits orthogonaux d'épaisseur constante (~6 unités), formant un carré équilibré.
- Petit point/carré accent en laiton (`var(--brass)`) en bas-droite (clin d'œil au i-jīm de la calligraphie arabe + signal médical discret).
- Bordure : fin contour carré optionnel évoquant un cartouche zellige.
- Couleurs via `currentColor` + prop `accent` (laiton par défaut), donc adaptable aux fonds ivoire/lapis/emerald.

Variante `compact` (icône seule, 24px) et variante avec wordmark à droite : `MediLink` en font-kufic, tracking serré, "Medi" en lapis + "Link" en brass.

### Wordmark
- Nouveau composant `BrandWordmark.tsx` : logo + texte "MediLink" cohérent.
- Utilisé dans `LandingNav`, `LandingFooter`, `AppHeader`, `DashboardSidebar`.
- Title de la page (`__root.tsx` head) : remplacer toute occurrence du nom actuel par "MediLink".

### Fichiers
- **Remplacé** : `src/components/andalusia/PlatformLogo.tsx`
- **Nouveau** : `src/components/andalusia/BrandWordmark.tsx`
- **Édités** : `src/components/AppHeader.tsx`, `src/components/dashboard/DashboardSidebar.tsx` (si existe), `src/routes/index.tsx`, `src/routes/__root.tsx` (titres, og:title, manifest name si pertinent)
- **manifest.json** : mettre `name` / `short_name` à "MediLink"

## Hors scope
- Pas de changement de routes, schéma, RLS, server functions.
- Pas de traduction des routes authentifiées (dashboard, admin, etc.) — uniquement landing.
- Pas de favicon retravaillé (peut être généré ultérieurement à partir du nouveau SVG).
- Pas de logo PNG exporté — SVG inline suffit pour le web.

## Validation
- Switcher entre les 4 langues : vérifier que toutes les chaînes basculent, que le layout reste stable, que RTL inverse correctement la navbar et les grilles.
- Logo : vérifier rendu sur fond ivoire (navbar), lapis (CTA band), emerald (footer/sidebar) — contraste OK partout.
