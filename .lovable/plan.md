# Wire standard dictionaries into consultation entry

Replace free-text medication and diagnosis inputs in the consultation tabs with the new `MedicationCombobox` / `DiagnosisCombobox` so every new record links to `standard_medications` / `standard_diseases` (and feeds the epidemiology dashboard), while staying backward-compatible with existing free-text records.

## Scope

### 1. `PrescriptionsTab.tsx` — single prescription form
- Replace the "Medication *" `Input` with `<MedicationCombobox>`.
- Track both `medication_id` (FK) and `medication` (denormalized generic/brand label for printing & legacy display).
- On select: set `medication_id`, and auto-fill `form.medication` from the combobox `onMetaChange` (brand or generic).
- Keep existing list rendering (`p.medication`) untouched — old rows still show their text.
- Pass `medication_id` through to the existing create-prescription server fn (extend its input validator to accept optional `medication_id`).

### 2. `VisitsTab.tsx` — visit creation form
- Replace the diagnosis `Textarea` with `<DiagnosisCombobox>` (returns `disease_id`). Keep a small optional "notes" textarea for free-text clinical context (stored in existing `diagnosis` column for back-compat display).
- In the per-row meds repeater, swap the medication `Input` for `<MedicationCombobox>`; store `medication_id` per row alongside the existing `medication` label.
- Extend the visit-create server fn to insert into `diagnoses` (visit's disease_id, is_primary=true) and `prescription_items` (per med row) when ids are present. Free-text fallback preserved when no id is chosen.

### 3. `ScribeTab.tsx` — AI scribe → structured output
- After the AI extracts a suggested diagnosis/medication list, render them as editable rows backed by `DiagnosisCombobox` / `MedicationCombobox` (pre-seeded with the AI's text as the search query) so the doctor confirms a standard code before saving.
- "Save to record" path reuses the same server fn extensions as VisitsTab.

## Out of scope
- Backfilling historical free-text rows (handled separately if requested).
- Editing the dictionaries themselves (already covered by `admin.diseases.tsx` / future med admin).
- Changing the printed prescription layout.

## Technical notes
- `MedicationCombobox` / `DiagnosisCombobox` already exist and use `SmartCombobox` with `allowFreeText={false}` — picker-only, no duplicate-creation UX needed here.
- Server fns to touch: `prescriptions.functions.ts` (create), and the visit-create fn used by `VisitsTab` (and Scribe save). Add optional `medication_id` / `disease_id` to their Zod input validators; insert into `prescription_items` / `diagnoses` when present.
- No schema migration required — `standard_medications`, `standard_diseases`, `diagnoses`, `prescription_items` were created in the epi migration.

## Files

Edit:
- `src/components/patients/PrescriptionsTab.tsx`
- `src/components/patients/VisitsTab.tsx`
- `src/components/patients/ScribeTab.tsx`
- `src/lib/prescriptions.functions.ts` (+ visit-create fn, name TBD after read)

## Open question
Should the diagnosis free-text notes field be kept alongside the picker, or fully replaced by the standard diagnosis only?
