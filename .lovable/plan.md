## Vision

Redesign the public landing page and the authenticated dashboard with a "WHO × Andalusia" aesthetic: ivory backgrounds, lapis blue + emerald + brass/gold, Moorish horseshoe-arch shapes, subtle zellige SVG patterns, modern Kufic-flavored headings, smooth Framer Motion fades.

The work is **purely presentational** — no schema, no server functions, no business logic changes. All existing routes, auth, RLS, server functions stay untouched. I only rewrite the visual layer of the landing route, refresh the dashboard shell, and add reusable design primitives.

## Design tokens

Add to `src/styles.css` (new tokens, do not break existing semantic ones):

```
--ivory: #FDFBF7
--lapis: oklch(0.32 0.13 265)      /* deep blue-900 feel */
--emerald-deep: oklch(0.38 0.10 165)
--brass: oklch(0.78 0.13 75)       /* amber-500 */
--brass-ink: oklch(0.55 0.14 70)   /* amber-600 */
```

Plus a `.font-kufic` utility mapping to a geometric display font (Reem Kufi via Google Fonts, loaded in `__root.tsx` head). Body stays Inter/Cairo (already configured).

A subtle zellige pattern as an inline SVG component `src/components/andalusia/ZelligePattern.tsx` (8-point star tessellation, ~6% opacity, used as absolute background layer).

A reusable `MoorishArch` wrapper component that applies `rounded-t-[4rem] rounded-b-lg` (or `rounded-t-[50%]` variant) with proper overflow + shadow.

## Phase 1 — Landing page (`src/routes/index.tsx`)

Sections, top-to-bottom:

1. **Sticky Navbar** (`src/components/landing/LandingNav.tsx`)
   - Ivory/translucent with backdrop blur, lapis text.
   - Custom inline-SVG logo: 8-point Andalusian star with a centered medical cross stroke.
   - Links: Accueil, Fonctionnalités, Médecins, Blog, FAQ, Contact.
   - Right side: language switcher (reuse existing i18n) + brass-gold "Connexion / Tableau de bord" button (routes to `/dashboard` if session, `/login` otherwise).
   - Mobile: hamburger → Sheet drawer.

2. **Hero** (`src/components/landing/LandingHero.tsx`)
   - Split-screen grid (`lg:grid-cols-2`), zellige SVG as faint background.
   - Left: kufic h1 ("La santé, avec la rigueur de l'OMS et l'âme d'al-Andalus"), lapis subtext, two CTAs (brass primary "Trouver un médecin", outline lapis "Espace professionnel").
   - Right: image container with `rounded-t-[50%] rounded-b-2xl` arch, brass keyline, soft shadow.
   - Framer Motion: staggered fade + slide-up on mount.

3. **Trust strip**: small row of metrics (médecins vérifiés, cliniques, téléconsultations) — WHO-style structured stats.

4. **Functionality grid** (`src/components/landing/FeatureGrid.tsx`)
   - 3×3 (responsive 1/2/3 cols) of feature cards based on actual platform capabilities seen in the codebase: Rendez-vous, Téléconsultation, Dossier patient, Ordonnances vérifiables, Laboratoire (résultats), Pharmacie & inventaire, RFQ fournisseurs, Storefronts cliniques, IA clinique (RAG/Scribe).
   - Each card: arch-topped (`rounded-tl-3xl rounded-br-3xl`), ivory bg, lapis title, soft border. Icon (Lucide) inside a circular deep-lapis container with brass icon color.

5. **"Pour qui ?" segments**: 4 tiles — Patients, Médecins, Cliniques, Laboratoires & Fournisseurs.

6. **Process band**: 3-step "Comment ça marche" with arched number medallions.

7. **Testimonials / press**: ivory cards with kufic pull-quote treatment (links to `/press`).

8. **Final CTA**: full-width lapis band with zellige pattern, brass CTA buttons.

9. **Footer** (`src/components/landing/LandingFooter.tsx`)
   - Emerald-deep background, zellige pattern overlay, geometric brass divider lines.
   - Columns: Plateforme, Pro, Légal, Contact. Locale switcher. Copyright.

`src/routes/index.tsx` becomes a thin composition of these sections, keeps existing `head()` SEO meta (refined titles only).

## Phase 2 — Dashboard shell

Touch only the shell, not the data widgets inside.

1. **`src/components/AppHeader.tsx`** (existing)
   - Reskin: ivory translucent, lapis text, brass active underline on links, gold pill for user menu trigger. Keep all existing routing/logic.

2. **New `src/components/dashboard/DashboardSidebar.tsx`**
   - Deep-emerald (`bg-[--emerald-deep]`) panel, ivory text.
   - Geometric SVG divider strips between menu groups (thin brass line + central 8-point star).
   - Collapsible via existing shadcn `Sidebar` primitive.
   - Menu groups derived from role (reuses existing role logic from `auth.tsx`): Patient, Médecin, Clinique, Labo, Admin.
   - Wired into `src/routes/_authenticated.tsx` layout (currently header-only) — adds a `SidebarProvider` + `Outlet` with a two-column layout on `md+`, drawer on mobile.

3. **`src/routes/_authenticated/dashboard.tsx`** reskin
   - Top **ProfileCard**: arched avatar container (`rounded-t-[3rem]`), name, verified badge, role chips, quick stats (RDV à venir, messages non lus, ordonnances actives) — reads from existing server fns, no new ones.
   - **Quick actions** row: brass-bordered tiles (Nouveau RDV, Téléconsultation, Ordonnance, Patient).
   - **Clinical data area**: WHO-style structured cards/tables for: prochains RDV, derniers résultats labo, alertes (CDS), stock critique (si clinique). All using existing data hooks — no schema work.

4. **Empty / loading states**: ivory skeletons with arch silhouettes.

## Responsiveness & a11y

- Mobile-first: hero stacks, grid collapses to 1 col, sidebar becomes Sheet.
- Respect existing RTL (`html[dir="rtl"]`) — arches and arrows mirror, zellige is symmetric so unaffected.
- All interactive elements keep visible focus rings (brass).
- Color contrast checked for lapis-on-ivory and ivory-on-emerald.

## Files

**New**
- `src/components/andalusia/ZelligePattern.tsx`
- `src/components/andalusia/MoorishArch.tsx`
- `src/components/andalusia/PlatformLogo.tsx`
- `src/components/landing/LandingNav.tsx`
- `src/components/landing/LandingHero.tsx`
- `src/components/landing/FeatureGrid.tsx`
- `src/components/landing/AudienceSegments.tsx`
- `src/components/landing/ProcessBand.tsx`
- `src/components/landing/FinalCTA.tsx`
- `src/components/landing/LandingFooter.tsx`
- `src/components/dashboard/DashboardSidebar.tsx`
- `src/components/dashboard/ProfileCard.tsx`
- `src/components/dashboard/QuickActions.tsx`

**Edited**
- `src/styles.css` (new tokens + kufic font utility)
- `src/routes/__root.tsx` (Google Fonts link: Reem Kufi)
- `src/routes/index.tsx` (full rewrite, compose new sections)
- `src/routes/_authenticated.tsx` (add SidebarProvider + sidebar layout)
- `src/components/AppHeader.tsx` (restyle only)
- `src/routes/_authenticated/dashboard.tsx` (restyle + ProfileCard, same data)

**Not touched**: routeTree, supabase types, any `.functions.ts`, RLS, migrations, business logic.

## Dependencies

`framer-motion` and `lucide-react` — verify presence in `package.json`; install only if missing. No other new deps.

## Out of scope (explicit)

- No new server functions, migrations, or schema changes.
- No changes to other authenticated routes (admin/*, clinic/*, patients/*, etc.) — they keep current styling; only the shell around them changes.
- No copy translation work beyond the landing page strings (FR primary, AR mirror via existing i18n keys added as needed).
