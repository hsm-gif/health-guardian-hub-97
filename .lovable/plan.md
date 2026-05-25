## Comparison with the reference health-app drawer

| Reference drawer item | Status in our app (patient role) |
|---|---|
| Profile header chip (avatar, name, phone, rating, edit) | Partial — `/profile` exists, but not surfaced at the top of the drawer |
| **Mes demandes** → tabs Demandes / Réservations / Devis | Partial — `/appointments` covers Réservations; no "Devis" (quotes) view for patients |
| **Mes résultats** | Missing — no dedicated patient page; results exist only via tokenised link `r/$token` and inside the portal Files tab |
| **Transactions** | Missing for patients — `/billing` is clinic-only |
| **Assistance** | Present — `/support` |
| **Qui sommes nous ?** | Present — `/about` |
| **Paramètres** (Langue / Se déconnecter / Supprimer mon compte) | Partial — language toggle and logout exist in the header, no consolidated settings page, **no self-service account deletion** |
| **Version x.y.z** footer | Missing — drawer has no version line |

## What to add

### 1. New patient routes
- `src/routes/_authenticated/patient.results.tsx` — "Mes résultats". Lists the patient's lab results + uploaded medical files (reuse data already shown in the portal Files tab). Each row: date, type, lab/clinic, download / view button.
- `src/routes/_authenticated/patient.transactions.tsx` — "Transactions". Lists the patient's invoices / payments (appointments paid, lab invoices, shop orders). Read-only history with date, label, amount, status.
- `src/routes/_authenticated/patient.requests.tsx` — "Mes demandes". Tabbed view:
  - **Demandes** → service requests created by the patient (reuses `ServiceRequestSection` data)
  - **Réservations** → upcoming + past appointments (compact list, links to `/appointments`)
  - **Devis** → optional, hidden if no quotes exist for the patient (no patient-facing quote model today — render empty state "Aucun devis")
- `src/routes/_authenticated/settings.account.tsx` — "Paramètres" hub: Language selector (wired to existing `useI18n`), Change password link, **Delete my account** (destructive flow).

### 2. Account deletion flow
- Server function `requestAccountDeletion` in `src/lib/patient-account.functions.ts`, protected by `requireSupabaseAuth`:
  - Soft-delete: set `profiles.account_status = 'pending_deletion'` and `deletion_requested_at = now()`
  - Sign the user out client-side after success
  - Confirmation dialog with typed phrase ("SUPPRIMER") before submission
- Migration: add `deletion_requested_at timestamptz` to `profiles` if absent (will confirm before writing); no hard delete from `auth.users` here (kept for admin reconciliation, matching the 30-day grace pattern).

### 3. Drawer changes (`src/components/AppHeader.tsx`)
For patients only, replace the current generic drawer footer items with a health-app style stack:
- Top: profile chip (avatar, full name, phone, rating if present) linking to `/profile` with an edit pencil
- Items: Mes demandes, Mes résultats, Transactions, Assistance, Qui sommes nous ?, Paramètres
- Footer: `Version 1.0.0` reading from `package.json` version exposed via Vite `define`

Other roles keep their current drawer untouched.

### Out of scope
- Patient-facing "Devis" backend model (tab will render an empty state for now)
- Hard auth-user deletion (handled by admin reconciliation, not user-triggered)
- Redesign of any non-patient role drawer

### Files to create / edit
- create: `src/routes/_authenticated/patient.results.tsx`, `src/routes/_authenticated/patient.transactions.tsx`, `src/routes/_authenticated/patient.requests.tsx`, `src/routes/_authenticated/settings.account.tsx`
- edit: `src/components/AppHeader.tsx` (patient drawer), `src/lib/patient-account.functions.ts` (deletion fn), `src/lib/i18n.tsx` (new labels)
- migration: add `deletion_requested_at` to `profiles` (only if column missing)

### Open question
The reference app's "Devis" tab — should patients actually be able to request quotes (e.g. for a procedure / package), or keep it as an empty placeholder for now?