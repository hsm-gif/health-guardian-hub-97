# MediLink — Audit & Remediation Plan

This plan executes the 4 phases requested. Scope is restricted to what currently exists in the repo (TanStack Start + Lovable Cloud/Supabase, roles: `clinic_admin`, `doctor`, `lab_technician`, `patient`).

---

## Phase 1 — Structural Audit & Gap Analysis

### 1.1 Current state (mapped from `src/routes/`)

| Area | Routes present | Roles |
|---|---|---|
| Public | `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/book/$doctorId` | anon |
| Doctor | `/dashboard`, `/patients`, `/patients_/$id`, `/appointments`, `/settings/prescription` | doctor, clinic_admin |
| Admin | `/admin/doctors`, `/admin/diseases`, `/admin/pricing`, `/admin/billing-codes`, `/admin/label-templates`, `/admin/suppliers` | clinic_admin |
| Lab | `/lab/samples`, `/lab/invoices` | lab_technician, clinic_admin |
| Procurement | `/suppliers`, `/suppliers/orders` | doctor, lab_tech, admin |
| Patient | `/patient` | patient |
| Account | `/change-password` | all |

### 1.2 Orphan elements / dead ends

| # | Element | Location | Issue |
|---|---|---|---|
| O1 | "Pricing", "About", "Contact", "Privacy" footer links | `routes/index.tsx` | No target routes |
| O2 | "App Store / Google Play" badges | landing footer | No mobile build / no link |
| O3 | "Partner / Join as professional" CTA | landing hero | Routes to `/signup` but no role chooser |
| O4 | Patient portal: "Messages", "Results", "Invoices", "Appointments" tiles | `/patient` | No dedicated sub-pages |
| O5 | Doctor dashboard quick-actions (reports, analytics) | `/dashboard` | No `/reports` route |
| O6 | Lab sample row → "Print label" | `/lab/samples` | Works, but no batch print page |
| O7 | Lab sample row → "View results / attach result PDF" | `/lab/samples` | No `/lab/results` |
| O8 | Invoice row → "Record payment" / "View PDF" | `/lab/invoices` | Payment modal present, public PDF link missing |
| O9 | Supplier order row → "Receive / Mark received" | `/suppliers/orders` | Status transitions UI incomplete |
| O10 | Header avatar → "Profile", "Notifications" | `AppHeader` | No `/profile`, `/notifications` |
| O11 | Admin nav → "Users & roles", "Audit log", "Reports" | header | Tables exist (`user_roles`, `admin_actions`) but no UI |
| O12 | Patient profile in doctor view → "Send message" | `patients_/$id` | No messaging system |
| O13 | 404 page | router | No `notFoundComponent` on root |
| O14 | Error boundary | per-route | Missing `errorComponent` on data routes |

### 1.3 Workflow fragmentation

```mermaid
flowchart LR
  A[Patient books] --> B[Appointment pending]
  B --> C[Doctor confirms]
  C --> D[Visit recorded]
  D -.missing.-> E[Lab order]
  E --> F[Sample collected]
  F -.missing.-> G[Result entry]
  G -.missing.-> H[Result released to patient]
  H --> I[Invoice]
  I -.missing.-> J[Payment receipt to patient portal]
```

Gaps: **doctor → lab order**, **lab result entry**, **result release to patient portal**, **payment receipt visibility**, **internal messaging across roles**.

---

## Phase 2 — Architectural Perfection & Remediation

### 2.1 Target sitemap

```text
/                              landing
├── /pricing                   public pricing
├── /about                     public about
├── /contact                   public contact
├── /legal/privacy             privacy
├── /legal/terms               terms
├── /login /signup /forgot /reset
├── /book/$doctorId            booking
└── (authenticated)
    ├── /dashboard             doctor home
    ├── /patients · /patients/$id
    ├── /appointments
    ├── /lab
    │   ├── /samples           (existing)
    │   ├── /results           NEW — entry & release
    │   ├── /invoices          (existing)
    │   └── /labels/batch      NEW — batch label print
    ├── /suppliers · /suppliers/orders
    ├── /admin
    │   ├── /doctors /diseases /pricing /billing-codes
    │   ├── /label-templates /suppliers
    │   ├── /users             NEW — role mgmt
    │   ├── /audit             NEW — admin_actions log
    │   └── /reports           NEW — financial + activity
    ├── /patient               (existing tiles)
    │   ├── /patient/results   NEW
    │   ├── /patient/invoices  NEW
    │   └── /patient/appointments NEW
    ├── /network               NEW — social graph hub
    │   ├── /network/feed
    │   ├── /network/messages
    │   ├── /network/cases
    │   └── /network/directory
    ├── /profile               NEW
    ├── /notifications         NEW
    └── /settings/*            (prescription + new tabs)
```

### 2.2 Missing-node specifications

| URI | Title | Objective | Key components | Data source |
|---|---|---|---|---|
| `/pricing` | Pricing | Public plans + lab tariff snapshot | Plan cards, FAQ | static + `billing_codes` |
| `/about`, `/contact`, `/legal/*` | Static | SEO, trust | Markdown sections, contact form | `contact_messages` (new) |
| `/lab/results` | Lab Results | Enter result values per sample, attach PDF, release to patient | DataTable(samples=processing), result form, file upload | `lab_results` (new), `medical-files` bucket |
| `/lab/labels/batch` | Batch Labels | Print 50×30mm labels for many samples | Multi-select table, PDF preview | `lab_samples`, `label_templates` |
| `/admin/users` | Users & Roles | Invite users, assign roles | UserTable, RoleSelect, invite modal | `user_roles`, server fn admin |
| `/admin/audit` | Audit Log | Forensic trail | Filterable log table | `admin_actions` |
| `/admin/reports` | Reports | Revenue, samples, AR | KPI cards, charts (Recharts) | aggregations server fn |
| `/patient/results` | My Results | Released results download | Result cards, PDF link | `lab_results` (released=true) |
| `/patient/invoices` | My Invoices | View + download | Invoice list, PDF | `invoices`, `payments` |
| `/patient/appointments` | My Appointments | Upcoming + history, cancel | Calendar/list | `appointments` |
| `/network/feed` | Clinical Feed | Asynchronous announcements & case posts | Post composer, timeline | `network_posts` (new) |
| `/network/messages` | Secure Inbox | 1:1 / group DM | Conversation list, thread, composer | `conversations`, `messages` (new) |
| `/network/cases` | Case Threads | Patient-linked discussion (de-identified by default) | Thread w/ attachments, masked patient ref | `case_threads`, `case_thread_messages` |
| `/network/directory` | Directory | Find colleagues by role/specialty | Search, filter, profile drawer | `profiles`, `user_roles` |
| `/profile` | Profile | Edit personal+pro info, status | Form, avatar, status toggle | `profiles` |
| `/notifications` | Notifications | All system events | Grouped list, mark read | `notifications` (new) |

### 2.3 Routing resolution (orphan → target)

| Orphan | Wire to |
|---|---|
| Footer Pricing/About/Contact/Privacy | `/pricing`, `/about`, `/contact`, `/legal/privacy` |
| Patient tiles | `/patient/results`, `/patient/invoices`, `/patient/appointments` |
| Doctor "Send message" on patient | `/network/messages?to=<userId>` |
| Header avatar menu | `/profile`, `/notifications`, `/change-password`, signOut |
| Admin nav | `/admin/users`, `/admin/audit`, `/admin/reports` |
| Sample row "Result" | `/lab/results?sample=<id>` |
| Invoice row "PDF" | server fn `getInvoicePdf` |
| Supplier order row | inline status mutator on `/suppliers/orders` |
| Root 404 | `__root.tsx` `notFoundComponent` |

---

## Phase 3 — Elite UI/UX Design System

### 3.1 Visual language (extend `src/styles.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `oklch(0.99 0.005 220)` | `oklch(0.18 0.02 230)` | app surface |
| `--foreground` | `oklch(0.20 0.03 230)` | `oklch(0.96 0.01 220)` | text |
| `--primary` (clinical blue) | `oklch(0.58 0.14 235)` | `oklch(0.70 0.14 235)` | CTAs |
| `--primary-soft` | `oklch(0.95 0.03 235)` | `oklch(0.28 0.05 235)` | tints |
| `--accent` (calm teal) | `oklch(0.72 0.10 195)` | `oklch(0.70 0.10 195)` | highlights |
| `--success` (soft green) | `oklch(0.70 0.13 155)` | — | results OK |
| `--warning` (amber) | `oklch(0.78 0.14 75)` | — | pending |
| `--destructive` (medical red) | `oklch(0.58 0.20 25)` | — | critical/STAT |
| `--info` | `oklch(0.72 0.10 245)` | — | informational |
| `--muted` | `oklch(0.96 0.005 220)` | `oklch(0.24 0.02 230)` | chrome |
| `--ring` | `--primary` | — | a11y focus |

Typography: **Inter** (UI), **IBM Plex Sans Arabic** (RTL), tabular-nums for numeric tables. Scale: 12/14/16/18/22/28/36 with line-height 1.45.
Spacing: 4-pt grid, container max-w 1280, density "comfortable" default + "compact" toggle (saved per user).
Radii: `sm 6 / md 10 / lg 14 / xl 20`. Shadows: tier-elev (sm/md/lg) using `oklch alpha`.

### 3.2 Component library (shadcn/Radix + Tailwind)

| Component | Spec |
|---|---|
| `Button` | variants: default, soft, outline, ghost, destructive, success; sizes sm/md/lg/icon; loading spinner state |
| `StatCard` | label, value, delta, sparkline; semantic color via `tone` prop |
| `DataTable` | sticky header, column visibility, density toggle, multi-select, server pagination, CSV export |
| `FormField` | label · helper · error · required marker · inline validation · async availability check |
| `Combobox` | virtualized 1k+ items, keyboard, recents, "create new" |
| `Drawer` (right) | for entity quick view (patient, sample, supplier) |
| `Modal` | confirm with destructive accent, keyboard `Esc`/`Enter` |
| `StatusBadge` | maps to semantic tokens; STAT pulse animation |
| `EmptyState` | icon + title + action |
| `Toast` (sonner) | success/info/warn/error with role=status |
| `CommandPalette` | global `⌘K` jump menu |

### 3.3 Ergonomic comfort

- **Keyboard map** (global): `⌘K` palette · `g d` dashboard · `g p` patients · `g l` lab · `g m` messages · `n` new (context) · `/` focus search · `?` shortcuts modal.
- **Auto-complete**: patient search across name/phone/MRN with debounced server fn; recent first.
- **Smart defaults**: tube color suggested from test type; STAT urgency surfaces top of queue.
- **Density & A11y**: comfortable/compact density toggle; high-contrast theme; AA contrast everywhere; min target 40px; `prefers-reduced-motion` respected; full RTL parity (already in i18n).
- **Inline save** with optimistic UI + undo toast (5 s).
- **Loading**: skeletons, never spinners >300 ms.

---

## Phase 4 — Secure Network Integration ("Medical Social Graph")

### 4.1 Architecture

```mermaid
flowchart TD
  subgraph Roles
    D[Doctor] --- L[Lab Tech] --- A[Admin] --- P[Patient]
  end
  D <-->|DM, case threads| L
  D <-->|DM, announcements| A
  L <-->|DM, sample notes| A
  D <-->|patient channel only| P
  A -->|broadcast| Roles
```

Modes:
1. **Direct messages** (1:1, group) — staff↔staff free; staff↔patient gated to assigned patients only.
2. **Case threads** — anchored to `patient_id` or `lab_sample_id`; default **de-identified view** (initials + MRN suffix), with "reveal PHI" requiring justification logged to `admin_actions`.
3. **Announcements / Feed** — admin/doctor post → audience by role and/or department; read-only for patients.
4. **Directory & presence** — searchable profiles with specialty, status (`available`/`on_call`/`busy`/`off`).

### 4.2 New tables (sketch)

| Table | Key columns |
|---|---|
| `conversations` | id, kind(`dm`,`group`,`case`), case_patient_id?, case_sample_id?, created_by |
| `conversation_members` | conversation_id, user_id, role_in_thread, last_read_at, muted |
| `messages` | id, conversation_id, sender_id, body, attachments jsonb, priority(`normal`,`high`,`stat`), created_at, edited_at |
| `network_posts` | id, author_id, audience_roles[], department?, body, attachments, created_at |
| `post_reactions` / `post_comments` | standard |
| `notifications` | id, user_id, kind, payload, read_at |
| `presence` | user_id, status, updated_at |

RLS principles:
- Members-only `SELECT`/`INSERT` on `messages`/`conversations`.
- Patient↔staff DMs allowed iff staff has a row in `patients`/`appointments` linking them.
- Case threads: PHI columns returned via security-definer fn that checks role + audit-logs reveals.
- All writes go through `createServerFn` with `requireSupabaseAuth` — no direct client mutations on PHI fields.

### 4.3 UI specification

| Surface | Layout |
|---|---|
| **Inbox** `/network/messages` | 3-pane: conversations list (left, search + filters: unread/STAT/case), thread (center, virtualized, read receipts, typing, priority chip), context panel (right: patient/sample card if case) |
| **Composer** | Markdown-lite, attachments (medical-files bucket, signed URLs), priority selector, "@mention" with autocomplete, "redact PHI" toggle |
| **Case Feed** `/network/cases` | Timeline cards keyed to patient/sample, status chips, participants avatars, jump-to-thread |
| **Announcements** `/network/feed` | Pinned + chronological; reactions; audience badge |
| **Directory** `/network/directory` | Grid + filter (role, specialty, status); profile drawer with quick-message CTA |
| **Notifications** `/notifications` | Grouped by day, type filter, mark all read |

Interaction: priority `stat` triggers toast + `prefers-reduced-motion`-safe pulse and (where supported) browser notification. Read receipts honor "patient" privacy — staff don't see patient read state by default.

### 4.4 Compliance & security

- **Default minimization**: case threads show de-identified labels; "reveal" is a guarded action audited in `admin_actions` with reason.
- **Access control**: server fns enforce role checks (`has_role`) + relationship checks (assigned doctor, member of conversation).
- **Encryption**: TLS in transit (platform); at rest via Supabase storage + DB encryption; attachments served via short-lived signed URLs (≤5 min).
- **Retention**: configurable per workspace; soft-delete + scheduled hard-delete server fn.
- **Patient channel guardrails**: patients can only initiate to staff who treated them; no group with multiple patients; outbound rate-limited.
- **Auditing**: every PHI-revealing read and every DELETE writes an `admin_actions` row.
- **Rate limiting / abuse**: server fn middleware (per-user token bucket).
- **Email/SMS bridges**: opt-in only; never include PHI in notification body — only deep links.

---

## Implementation order (proposed)

1. **Foundation** — design tokens refresh in `styles.css`; add `notFoundComponent`/`errorComponent`; CommandPalette; profile + notifications shells.
2. **Patient portal completeness** — `/patient/{results,invoices,appointments}`.
3. **Lab loop closure** — `lab_results` table + `/lab/results` + `/lab/labels/batch` + result release to patient.
4. **Admin completeness** — `/admin/{users,audit,reports}`.
5. **Public pages** — `/pricing`, `/about`, `/contact`, `/legal/*`.
6. **Social graph v1** — schema (`conversations`, `messages`, `notifications`, `presence`), `/network/{messages,directory}`.
7. **Social graph v2** — `case threads`, `feed/announcements`, PHI reveal+audit, attachments.
8. **Polish** — keyboard map, density toggle, high-contrast theme, RTL audit.

This plan is broad; recommend executing in the order above as separate iterations rather than one mega-change. Tell me which step to start with (default: **Step 1 — Foundation**).
