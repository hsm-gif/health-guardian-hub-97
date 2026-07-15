
# Refonte complète — style moderne "Cloud White"

Objectif : remplacer définitivement l'identité andalouse (lapis/laiton, arches mauresques, zellige, kufic) par un système moderne SaaS, clair, aéré, avec une page d'accueil en bento grid.

## Direction visuelle verrouillée

- **Palette Cloud White** : `#fafbfc` fond, `#e8ecf1` surfaces, `#94a3b8` muted, `#3b82f6` primary (bleu électrique). Mode sombre repensé sur base slate profond + même bleu.
- **Typographie** : Space Grotesk (titres) + DM Sans (texte). Chargées via `<link>` Google Fonts dans `__root.tsx`. Suppression de Cairo/Reem Kufi/Tajawal comme polices par défaut (Cairo conservée uniquement comme fallback RTL pour l'arabe).
- **Formes** : radius 12–16px, bordures 1px `#e8ecf1`, ombres douces multi-couches (`0 1px 2px + 0 8px 24px -8px`), zéro gradient violet, zéro effet glassmorphism gratuit.
- **Motion** : transitions 150–250ms ease-out, hover lift subtil (translateY -2px), aucune arche animée.

## Portée (validée : refonte complète)

### 1. Design system — `src/styles.css`
- Réécrire `@theme inline` + `:root` + `.dark` avec la nouvelle palette (oklch dérivés des hex Cloud White).
- Nouveaux tokens : `--shadow-xs/sm/md/lg`, `--gradient-subtle` (blanc → gris très clair), `--surface-1/2/3`.
- Supprimer : `--ivory`, `--lapis*`, `--emerald-deep`, `--brass*`, `.font-kufic`, sidebar en émeraude.
- `--font-sans: "DM Sans"`, ajout `--font-display: "Space Grotesk"`.
- Nettoyer les blocs andalous, garder uniquement print styles + `.no-scrollbar`.

### 2. Suppression du kit andalou
- Supprimer `src/components/andalusia/` en entier (MoorishArch, ZelligePattern, ArchMedicalMarquee, PlatformLogo/BrandWordmark).
- Créer `src/components/brand/Logo.tsx` + `Wordmark.tsx` : monogramme géométrique moderne (carré arrondi + glyphe "M" sans-serif, accent bleu primary), zéro référence kufique.
- Remplacer tous les imports `@/components/andalusia/*` par le nouveau brand kit (grep sur tout `src/`).

### 3. Routes publiques (refonte visuelle, contenu conservé)
- `src/routes/index.tsx` → hero + **bento grid** de fonctionnalités (tuiles de tailles mixtes : grande tuile hero produit, 2 moyennes, 4 petites), section stats, CTA final.
- `src/routes/about.tsx`, `pricing.tsx`, `contact.tsx`, `faq.tsx`, `press.tsx`, `demo.tsx`, `legal.privacy.tsx`, `legal.terms.tsx` : header/footer unifiés, typographie et espacements harmonisés, retrait de tout élément décoratif andalou.
- `blog.index.tsx` / `blog.$slug.tsx` : cartes et sidebar reprises sur les nouveaux tokens.
- Écrans d'auth (`login`, `signup`, `forgot-password`, `reset-password`, `mfa-challenge`, `supplier-signup`) : layout split-screen épuré, panneau gauche produit / droite formulaire.

### 4. Zone authentifiée
- `src/components/AppHeader.tsx` : refonte visuelle (logo nouveau, nav plus dense, avatar + dropdown modernisés). Aucune logique métier touchée, seulement classes/markup.
- `_authenticated/*` : réharmoniser cartes, boutons, badges via les nouveaux tokens (aucun changement fonctionnel). Les pages consommant déjà les tokens sémantiques (`bg-card`, `text-primary`, etc.) se mettent à jour automatiquement.
- Composants transverses touchés visuellement : `TrialBanner`, `OfflineBanner`, `VerifiedBadge`, `AiUsageWidget`, `BackAndHomeNav`.

### 5. Métadonnées & shell
- `__root.tsx` : `<link>` Google Fonts (preconnect + Space Grotesk + DM Sans), retrait de Cairo/Reem Kufi par défaut (conservé en fallback CSS pour RTL), mise à jour `theme-color` (`#3b82f6`), titre/description modernisés.

## Diagramme bento (page d'accueil)

```text
+-------------------------+-------------+
|      HERO (2x2)         |  Stat  (1)  |
|  Titre + CTA + visuel   +-------------+
|                         |  Feature(1) |
+-----------+-------------+-------------+
| Feature(1)|   Feature (2x1)           |
+-----------+---------------+-----------+
| Testim.(1)| Feature (1)   | CTA (1)   |
+-----------+---------------+-----------+
```

## Détails techniques

- **Fichiers créés** : `src/components/brand/Logo.tsx`, `src/components/brand/Wordmark.tsx`, `src/components/home/BentoGrid.tsx`, `src/components/home/BentoTile.tsx`, `src/components/marketing/PublicHeader.tsx`, `src/components/marketing/PublicFooter.tsx`.
- **Fichiers supprimés** : `src/components/andalusia/` (4 fichiers).
- **Fichiers réécrits** : `src/styles.css`, `src/routes/__root.tsx` (head/links uniquement), `src/routes/index.tsx`, tous les routes publiques listées, `src/components/AppHeader.tsx`.
- **Non touché** : logique métier, server functions (`src/lib/*.functions.ts`), migrations Supabase, types générés, intégrations Supabase, hooks métier, routes API.
- **RTL** : `html[dir="rtl"] body` bascule la font-family sur Cairo pour préserver la lisibilité arabe. Space Grotesk/DM Sans restent la base LTR.
- **Sécurité / perf** : aucune modif backend. Fonts chargés avec `display=swap` + preconnect.

## Ordre d'implémentation

1. Installer/valider fonts via `<link>` + réécrire `src/styles.css` (nouveaux tokens).
2. Créer `brand/Logo` + `brand/Wordmark`, supprimer `andalusia/`, remplacer tous les imports.
3. Nouveaux `PublicHeader` / `PublicFooter` + refonte `index.tsx` (bento).
4. Refonte des autres routes publiques + écrans d'auth.
5. Refonte visuelle `AppHeader` + composants transverses.
6. Vérification build + revue visuelle rapide (home, login, une page interne).

## Hors périmètre

- Pas de changement de contenu éditorial (textes conservés).
- Pas de refonte fonctionnelle des écrans internes (dashboards, patients, reels, live…) — seuls les tokens et le header changent, ce qui les modernise automatiquement.
- Pas de suppression du support arabe/RTL.
