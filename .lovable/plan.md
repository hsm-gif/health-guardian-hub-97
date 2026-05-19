# Plan — Corriger les rôles et les accès

## Constat (problèmes identifiés)

En auditant les contrôles d'accès, deux problèmes principaux apparaissent :

### 1. Confusion entre `clinic_admin` et "admin plateforme"
L'enum `app_role` en base contient : `clinic_admin, doctor, assistant, patient, lab_technician, supplier`. Il n'existe **aucun rôle "admin plateforme"**. Pourtant les pages sous `/admin/*` (publicités, codes de facturation, maladies, validation des médecins, modèles d'étiquettes, tarifs, fournisseurs) sont des fonctions **plateforme** (gérer tous les cabinets), pas des fonctions d'un cabinet précis.

Aujourd'hui le garde de `_authenticated.tsx` fait :
```ts
ADMIN_ONLY_PREFIXES = ["/admin"] // exige roles.includes("clinic_admin")
```
→ **n'importe quel propriétaire de cabinet** voit le back-office plateforme.

De plus, le trigger `handle_new_user_roles` donne au tout premier utilisateur **à la fois** `clinic_admin` ET `doctor`, ce qui mélange les deux casquettes dans tous les tests UI (`isDoctor` est vrai, `isAdmin` aussi).

### 2. Les pages `/clinic/*` ne sont pas protégées
`clinic.manage`, `clinic.queue`, `clinic.inventory`, `clinic.analytics`, `clinic.*` n'ont **aucun garde de rôle** (ni dans le layout `_authenticated.tsx`, ni en tête de fichier). Un médecin sans droits d'administration du cabinet peut ouvrir « Gérer le cabinet », inventaire, analytics, etc.

### 3. Références mortes / incohérentes à un rôle `admin`
- `src/routes/u.$id.tsx:321`, `src/routes/_authenticated/profile.tsx:406`, `src/routes/_authenticated/social.tsx:637` testent `roles.includes("admin")` — ce rôle n'existe pas en base, le code est mort.
- `src/lib/auth.tsx` déclare `"admin"` dans le type `AppRole` mais il n'est jamais attribué.

## Cible

| Rôle | Périmètre | Accès |
|---|---|---|
| `platform_admin` (nouveau) | Plateforme entière | `/admin/*` uniquement (+ pages publiques) |
| `clinic_admin` | Son/ses cabinets | `/dashboard`, `/clinic/*`, `/patients`, `/appointments`, `/settings`, `/messages`, `/social`, `/profile` |
| `doctor` | Son/ses cabinets en tant que praticien | `/dashboard`, `/patients`, `/appointments`, `/settings`, `/messages`, `/social`, `/profile`. **Pas** `/clinic/manage`, `/clinic/inventory`, `/clinic/analytics`. Lecture seule de `/clinic/queue` autorisée. **Aucun** accès à `/admin/*` |
| `lab_technician` | Labo | `/lab/*`, `/suppliers`, `/messages`, `/profile` |
| `supplier` | Boutique | `/shop/*`, `/my-orders`, `/suppliers/orders`, `/profile` |
| `patient` | Espace patient | `/patient`, `/messages`, `/profile`, `/notifications`, `/change-password` |

Règle de base : **`clinic_admin` n'implique plus jamais `platform_admin`**.

## Travaux

### A. Base de données (une seule migration)
1. Ajouter la valeur `platform_admin` à l'enum `app_role`.
2. Mettre à jour `handle_new_user_roles` : si **aucun** utilisateur n'a `platform_admin`, donner `platform_admin` au tout premier inscrit (et seulement celui-là). Ne plus auto-attribuer `clinic_admin` + `doctor` au premier compte.
3. Backfill ciblé : promouvoir explicitement le compte demandé par le propriétaire (ex. `houssam` / `lam.choubane@gmail.com`) en `platform_admin`. Garder son `clinic_admin` s'il l'a déjà.
4. Vérifier les politiques RLS qui s'appuient sur `has_role(uid,'clinic_admin')` pour des données globales (publicités, codes de facturation, maladies, label_templates, pricing, supplier admin) et les basculer sur `has_role(uid,'platform_admin')`.

### B. Front — types et helpers d'auth (`src/lib/auth.tsx`)
- Étendre `AppRole` avec `platform_admin`, retirer le `"admin"` mort.
- Exposer des helpers explicites : `isPlatformAdmin`, `isClinicAdmin`, `isDoctor`, `isLab`, `isSupplier`, `isPatient`. Tous les composants doivent passer par ces helpers — fin des `roles.includes(...)` éparpillés.
- `pickPrimary` : prioriser `platform_admin > clinic_admin > doctor > lab_technician > supplier > patient`.

### C. Garde de routes (`src/routes/_authenticated.tsx`)
Refondre les listes de préfixes :
```
PLATFORM_ADMIN_PREFIXES   = ["/admin"]
CLINIC_ADMIN_PREFIXES     = ["/clinic/manage", "/clinic/inventory", "/clinic/analytics"]
DOCTOR_OR_ADMIN_PREFIXES  = ["/dashboard","/patients","/appointments","/settings","/clinic/queue"]
```
- `/admin/*` → exige `platform_admin`, sinon redirection `/dashboard` (ou `/patient` selon rôle).
- `/clinic/manage|inventory|analytics` → exige `clinic_admin`.
- `/clinic/queue` → autorisé à `doctor` et `clinic_admin`.
- Conserver les redirections existantes pour patient / lab_technician / supplier.

### D. Gardes locaux dans les pages
- `src/routes/_authenticated/admin.*` : remplacer tous les `roles.includes("clinic_admin")` par `isPlatformAdmin`.
- `src/routes/_authenticated/clinic.manage.tsx`, `clinic.inventory.tsx`, `clinic.analytics.tsx` : ajouter un garde `isClinicAdmin` (équivalent à ce que fait déjà `admin.sms.tsx`).
- `src/routes/_authenticated/clinic.queue.tsx` : autoriser doctor + clinic_admin; masquer les actions destructrices (reset file, supprimer service) aux non clinic_admin.
- Nettoyer les références mortes à `"admin"` dans `u.$id.tsx`, `profile.tsx`, `social.tsx` → utiliser `isPlatformAdmin`.

### E. Navigation (`src/components/AppHeader.tsx`)
- Calculer `isPlatformAdmin` et `isClinicAdmin` séparément.
- L'onglet/section **"Admin plateforme"** n'apparaît que si `isPlatformAdmin`.
- Les tuiles **"Gérer cabinet / Inventaire / Analytics"** n'apparaissent que si `isClinicAdmin`.
- Un médecin pur ne voit ni l'un ni l'autre — uniquement Dashboard, Patients, RDV, File d'attente (lecture), Messages, Social, Profil.
- Recalculer les `primaryTabs` mobiles pour chaque rôle en conséquence.

### F. Redirections post-login (`src/routes/login.tsx`)
Ordre de redirection :
1. `platform_admin` → `/admin`
2. `clinic_admin` ou `doctor` → `/dashboard`
3. `lab_technician` → `/lab`
4. `supplier` → `/shop`
5. `patient` → `/patient`

### G. Vérification
- Créer 5 comptes de test (un par rôle), parcourir chaque section, confirmer les redirections / 403.
- Lancer le linter Supabase pour détecter les RLS qui resteraient sur l'ancien `clinic_admin` pour des tables globales.
- Vérifier visuellement la navbar pour chaque rôle.

## Hors périmètre
- Pas de refonte visuelle.
- Pas de modification du modèle `clinic_members` (rôles internes à un cabinet : super_admin/admin/manager/staff) — c'est un sujet distinct.
- Pas de changement aux fonctionnalités elles-mêmes, seulement aux droits d'accès.
