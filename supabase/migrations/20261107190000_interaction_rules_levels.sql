-- P4 / M2 (docs/PLAN-PERFECTIONNEMENT.md): interaction rules by DCI or ATC
-- class, graded on the four levels of the ANSM thesaurus, imported from a
-- cited source by the platform admin (/admin/medicaments, decision D5).
-- The check (src/lib/medications/interactions.ts) compares the DCI and the
-- ATC code of the prescribed medicines, no longer a substring of the name.
-- The 20 older rules keep their severity; their level stays empty until the
-- thesaurus is imported.

ALTER TABLE public.drug_interaction_rules
  ADD COLUMN IF NOT EXISTS level text,
  ADD COLUMN IF NOT EXISTS atc_a text,
  ADD COLUMN IF NOT EXISTS atc_b text,
  ADD COLUMN IF NOT EXISTS source_version text,
  ADD COLUMN IF NOT EXISTS imported_at timestamptz;

DO $$ BEGIN
  ALTER TABLE public.drug_interaction_rules
    ADD CONSTRAINT drug_interaction_rules_level_check
    CHECK (level IS NULL OR level IN ('contraindication', 'not_recommended', 'precaution', 'consider'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
