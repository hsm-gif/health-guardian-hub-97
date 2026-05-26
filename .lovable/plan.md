## Objectif

Garantir, sur toutes les pages de la plateforme (public ou connecté, tous rôles), un accès permanent à deux actions de navigation :

1. **Retour** vers la page précédente
2. **Accueil** (page d'accueil publique `/` si non connecté, sinon tableau de bord adapté au rôle)

Aujourd'hui, seul un bouton flottant "Profil/Accueil" existe (`HomeOrProfileLink`) — il n'y a pas d'action "Retour" cohérente, et la cible "Accueil" pour un utilisateur connecté est `/profile` au lieu du dashboard de son rôle.

## Approche

### 1. Nouveau composant `BackAndHomeNav`

`src/components/BackAndHomeNav.tsx` — remplace `HomeOrProfileLink` pour la navigation transversale. Deux variantes :

- **`floating`** : pilule flottante en bas (RTL/LTR aware) avec deux boutons côte à côte : ← Retour | ⌂ Accueil
- **`inline`** : deux petits `Button ghost` utilisables dans le header desktop

Comportement :

- **Bouton Retour** :
  - Si `window.history.length > 1` ET la dernière entrée appartient à l'app → `router.history.back()`
  - Sinon → fallback vers la "home cible" (voir ci-dessous)
  - Désactivé visuellement quand on est déjà à la home cible
- **Bouton Accueil** :
  - Non connecté → `/`
  - `isPlatformAdmin` → `/admin`
  - `isClinicAdmin` ou `isDoctor` → `/dashboard`
  - `isPatient` → `/patient`
  - `isLab` → `/lab`
  - `isSupplier` → `/shop`
  - Sinon connecté → `/profile`

### 2. Affichage / masquage

Pilule flottante masquée uniquement sur :
- routes d'authentification (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/mfa-challenge`, `/verify-prescription/*`)
- la home cible elle-même (évite un bouton "Accueil" sur la page d'accueil)
- les écrans plein-écran de téléconsultation (`/teleconsultation/$id`) pour ne pas gêner la vidéo

Visible partout ailleurs, y compris pages publiques (`/pricing`, `/about`, `/blog/*`, `/p/*`, `/shop/*`, etc.) et pages authentifiées.

### 3. Intégration

- `src/routes/__root.tsx` : remplacer `<HomeOrProfileLink variant="floating" />` par `<BackAndHomeNav variant="floating" />`
- `src/components/AppHeader.tsx` : remplacer le `<HomeOrProfileLink variant="inline" />` du header desktop par `<BackAndHomeNav variant="inline" />`, et ajouter une version compacte (icônes seules) dans la barre mobile à côté du menu burger pour que le retour reste accessible sans ouvrir le drawer
- L'ancien `HomeOrProfileLink.tsx` est supprimé (plus utilisé)

### 4. Détails UX

- Respect RTL : la pilule flottante est en `bottom-4 end-4`, icônes inversées (← devient → en RTL)
- Marges : `bottom-20` sur mobile pour ne pas chevaucher la `BottomTabBar` du header
- `aria-label` traduits (FR par défaut, en accord avec l'i18n existant du header)
- `no-print` pour ne pas apparaître dans les exports PDF
- `tabIndex` et focus visible pour l'accessibilité clavier

## Hors périmètre

- Pas de refonte de la barre de navigation existante ni de la `BottomTabBar`
- Pas de modification des routes ou de la logique métier
- Pas d'historique de navigation persisté (on s'appuie sur l'historique navigateur natif via TanStack Router)

## Fichiers touchés

- **créé** : `src/components/BackAndHomeNav.tsx`
- **édité** : `src/routes/__root.tsx`, `src/components/AppHeader.tsx`
- **supprimé** : `src/components/HomeOrProfileLink.tsx`
