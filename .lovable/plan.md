## Objectif

Regrouper toutes les fonctionnalités de gestion (KPIs, stock, file d'attente, rendez-vous, patients, ordonnances, factures, analyses) à l'intérieur du **mini-site clinique** (`/clinic/manage`) sous forme d'onglets unifiés, et permettre au médecin propriétaire de désigner des gestionnaires (clinic_members) avec droits dédiés.

## Structure cible

Refonte de `src/routes/_authenticated/clinic.manage.tsx` en hub à onglets :

```text
/clinic/manage
├── Aperçu (KPIs)           ← extrait de clinic.analytics
├── Rendez-vous             ← extrait de appointments
├── File d'attente          ← extrait de clinic.queue
├── Patients                ← extrait de patients
├── Stock                   ← extrait de clinic.inventory
├── Ordonnances (paramètres)← extrait de settings.prescription
├── Factures                ← extrait de lab.invoices
├── Analyses                ← extrait de clinic.analytics (graphes détaillés)
├── Mini-site (profil clinique, vitrine actuelle)
└── Équipe                  ← NOUVEAU : gestion des membres
```

Les anciennes routes (`/appointments`, `/clinic/queue`, `/patients`, `/clinic/inventory`, `/settings/prescription`, `/lab/invoices`, `/clinic/analytics`) restent accessibles mais le menu principal renvoie désormais vers `/clinic/manage?tab=…`.

## Onglet Équipe (nouveau)

Le médecin propriétaire peut :
- inviter un utilisateur existant par email
- lui assigner un rôle clinic_members : `admin`, `manager`, `staff`
- modifier/retirer un membre
- voir la liste des membres actifs

Permissions appliquées via la table `clinic_members` déjà existante (enum `clinic_member_role: super_admin | admin | manager | staff`) :
- **super_admin / owner** : tout, y compris gérer l'équipe
- **admin** : tout sauf gérer l'équipe et supprimer la clinique
- **manager** : RDV, file, patients, stock, factures, analyses (lecture+écriture)
- **staff** : RDV, file, patients (lecture+écriture limitée), stock (lecture)

## Détails techniques

1. **Refactor `clinic.manage.tsx`** en shell à onglets (`<Tabs>` shadcn) avec query param `?tab=` pour deep-link. Chaque onglet importe un composant extrait dans `src/components/clinic/`:
   - `OverviewTab.tsx`, `AppointmentsTab.tsx`, `QueueTab.tsx`, `PatientsTab.tsx`, `InventoryTab.tsx`, `PrescriptionSettingsTab.tsx`, `InvoicesTab.tsx`, `AnalyticsTab.tsx`, `SiteTab.tsx`, `TeamTab.tsx`.
   - Logique extraite des pages existantes (pas de réécriture fonctionnelle).

2. **Hook `useClinicAccess(clinicId)`** : renvoie `{ role, can: { manageTeam, manageInventory, manageBilling, … } }` en lisant `clinic_members` + `clinics.owner_id`.

3. **Server functions** dans `src/lib/clinic-team.functions.ts` :
   - `listClinicMembers({ clinicId })`
   - `inviteClinicMember({ clinicId, email, role })` (lookup user par email, insert dans clinic_members)
   - `updateClinicMemberRole({ memberId, role })`
   - `removeClinicMember({ memberId })`
   Toutes protégées par `requireSupabaseAuth` + vérification owner/super_admin.

4. **Migration SQL** :
   - Policies RLS sur `clinic_members` : owner peut tout, membres peuvent lire la liste de leur clinique.
   - Mise à jour des RLS de `clinic_inventory`, `appointments`, `clinic_revenues`, etc. pour autoriser les `clinic_members` selon leur rôle via une fonction `public.clinic_user_role(_clinic_id uuid, _user_id uuid) returns clinic_member_role`.

5. **Navigation (`AppHeader.tsx`)** : pour les rôles `doctor`/`clinic_admin`, remplacer les entrées séparées (Patients, RDV, File, Stock, Analyses, Factures, Ordonnances) par une seule entrée **"Ma clinique"** → `/clinic/manage`. Garder Dashboard et Social.

6. Les routes individuelles existantes ne sont pas supprimées (rétrocompatibilité liens existants) mais déclassées du menu.

## Hors-scope

- Pas de changement de logique métier dans les écrans extraits.
- Pas d'invitation par email externe (l'utilisateur doit déjà avoir un compte).
- Pas de refonte visuelle des écrans existants au-delà de l'intégration en onglets.

## Question

Confirmez-vous les **4 rôles** proposés (owner, admin, manager, staff) avec la répartition de permissions ci-dessus, ou souhaitez-vous une matrice différente ?