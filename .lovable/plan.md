## Public Health & Epidemiology KPI Dashboard

A new admin/clinic surface that turns existing consultations + prescriptions into structured public-health intelligence: standardized dictionaries (ICD-10 / RxNorm), anomaly detection, demographic breakdowns, and one-click reporting to a health authority.

### What already exists (reuse, don't duplicate)

- `diseases` table (id, name_fr, name_ar) — extend with ICD-10 + category, keep RLS.
- `patients` (gender, date_of_birth, address) — add optional `postal_code`, `region` for geo grouping.
- `visits` + `prescriptions` (free-text `medication`) — keep, but add structured FK columns.
- `medical_codes`, `billing_codes` — leave untouched (different domain).
- Route convention: new file `src/routes/_authenticated/admin.epidemiology.tsx` (gated by `platform_admin` like `admin.kpi.tsx`).

### 1. Schema migration

New tables:
- `standard_diseases` — `icd10_code` (unique), `name_fr`, `name_ar`, `category` (infectious / chronic / mental / …), `is_notifiable` boolean. Seed ~80 common ICD-10 codes.
- `standard_medications` — `rxnorm_id` / `national_code` (unique), `generic_name`, `brand_name`, `atc_class`, `requires_prescription`.
- `diagnoses` — `consultation_id` (FK visits), `disease_id` (FK standard_diseases), `is_primary`, `certainty`.
- `prescription_items` — `consultation_id` (FK visits), `medication_id` (FK standard_medications), `dosage`, `frequency`, `duration_days`, `quantity`.
- `epi_alert_rules` — per-clinic threshold config: `disease_id`, `window_days`, `min_cases`, `pct_spike`, `scope` (clinic / region / national), `notify_authority` bool.
- `epi_alerts` — generated anomalies: `rule_id`, `disease_id`, `detected_at`, `case_count`, `baseline`, `demographic` jsonb, `status` (open / acknowledged / reported), `report_payload` jsonb.

Non-destructive additions:
- `prescriptions.medication_id uuid` (nullable FK) — legacy `medication` text stays for backfill.
- `visits.has_structured_diagnosis boolean default false`.
- `patients.postal_code text`, `patients.region text`.

RLS:
- Dictionaries (`standard_diseases`, `standard_medications`): public SELECT (active rows), platform_admin write.
- `diagnoses` / `prescription_items`: doctor owns via parent visit/prescription (`is_visit_owner(...)`); clinic_admin + platform_admin read aggregated via SECURITY DEFINER RPCs only — no broad SELECT.
- `epi_alert_rules`: clinic_admin manages own clinic's rules; platform_admin manages global.
- `epi_alerts`: platform_admin full; clinic_admin sees own scope.

Aggregation RPCs (SECURITY DEFINER, return only counts — never PII):
- `epi_diagnoses_by_demographic(from, to, region?)` → rows of `{disease_id, age_bucket, sex, count}`.
- `epi_top_medications(from, to, limit)` → `{medication_id, count}`.
- `epi_seasonal_trend(disease_id, year)` → daily counts vs same week prior year.
- `epi_treatment_failure(window_days=14)` → patients with same disease_id within window across visits.
- `epi_detect_anomalies()` → runs all active rules, inserts into `epi_alerts`. Called by `/api/public/hooks/epi-scan` (cron).

### 2. Server functions

`src/lib/epidemiology.functions.ts` (all `createServerFn` + `requireSupabaseAuth`):
- `getEpiKpis(range)` — scorecards: total diagnoses this week vs last, top medication, open alert count.
- `getDemographicBreakdown(range, diseaseId?)` — calls `epi_diagnoses_by_demographic`.
- `getTopMedications(range)` — pie data.
- `getSeasonalTrend(diseaseId)` — line series current vs last year.
- `getTreatmentFailures(range)` — bar/table.
- `listAlerts(status?)`, `acknowledgeAlert(id)`, `generateAuthorityReport(alertId)` — builds a signed PDF/JSON payload, marks `status='reported'`.
- `listAlertRules()`, `upsertAlertRule(payload)`, `deleteAlertRule(id)`.
- `searchStandardMedications(q)`, `searchStandardDiseases(q)` — for autocomplete pickers.

Public route `src/routes/api/public/hooks/epi-scan.ts` — HMAC-verified cron that calls `epi_detect_anomalies()`.

### 3. UI — `/admin/epidemiology`

Layout (Shadcn + Tailwind, semantic tokens only):
- **Header** — title, `DateRangePicker` (preset: 7d / 30d / 90d / YTD), region filter, bell icon with `<AlertsPopover>` showing open alerts count.
- **Hero Alert Banner** — conditional `<EpiAlertBanner>` rendered when any `epi_alerts.status='open'`. Destructive-tinted card with summary text + "Generate & Send Report to Health Authority" button → calls `generateAuthorityReport`.
- **KPI Scorecards row** — 3 cards: Total Diagnoses (with WoW delta arrow), Top Prescribed Medication, Active Alerts.
- **Charts grid** (2×2 on lg, stacked on mobile), all Recharts:
  - `DemographicBarChart` — grouped bars, X = age bucket (0-9, 10-18, 19-39, 40-64, 65+), color = sex.
  - `MedicationPieChart` — top 5 + "Other".
  - `SeasonalTrendChart` — dual-line (this year vs last year) with disease selector.
  - `TreatmentFailureChart` — bar of failure rate % per disease.
- **Alert Rules card** — list + "New rule" button opening `<AlertRuleDialog>` (disease combobox, threshold inputs, window days, notify-authority switch).

### 4. Doctor consultation enhancements

In existing `src/components/patients/PrescriptionsTab.tsx` and `ScribeTab.tsx`:
- Add `<MedicationCombobox>` (built on existing `SmartCombobox` pattern) that searches `standard_medications` — replaces free-text `medication` field. Falls back to free text only when no match (flagged for later cleanup).
- Add `<DiagnosisCombobox>` to visits — writes a row in `diagnoses`.

### 5. Files to create / edit

Create:
- `supabase/migrations/<ts>_epidemiology.sql` — tables, RLS, RPCs, seed dictionaries.
- `src/lib/epidemiology.functions.ts`
- `src/routes/_authenticated/admin.epidemiology.tsx`
- `src/routes/api/public/hooks/epi-scan.ts`
- `src/components/epi/EpiAlertBanner.tsx`
- `src/components/epi/EpiScorecards.tsx`
- `src/components/epi/DemographicBarChart.tsx`
- `src/components/epi/MedicationPieChart.tsx`
- `src/components/epi/SeasonalTrendChart.tsx`
- `src/components/epi/TreatmentFailureChart.tsx`
- `src/components/epi/AlertRuleDialog.tsx`
- `src/components/epi/MedicationCombobox.tsx`
- `src/components/epi/DiagnosisCombobox.tsx`

Edit:
- `src/components/patients/PrescriptionsTab.tsx` — swap text input for `MedicationCombobox`.
- `src/components/patients/VisitsTab.tsx` — add diagnosis picker.
- `src/components/AppHeader.tsx` — add admin nav entry "Épidémiologie".

### Open questions before I build

1. Audience for the dashboard — platform_admin only, or also clinic_admin (scoped to their clinic)?
2. "Send report to Health Authority" — generate a downloadable PDF/CSV only, or also POST to a configurable webhook endpoint?
3. ICD-10 / RxNorm seed — start with a curated ~80 disease + ~150 med subset (FR/AR labels), or import a full dataset later?
4. Should I migrate existing free-text `prescriptions.medication` rows to `prescription_items` via a best-effort match script, or only apply structure to new prescriptions going forward?
