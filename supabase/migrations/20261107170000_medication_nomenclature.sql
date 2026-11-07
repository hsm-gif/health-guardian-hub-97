-- P4 / M1 (docs/PLAN-PERFECTIONNEMENT.md): standard_medications becomes the
-- reference of medicines, filled by importing the national nomenclature
-- (official file provided by the project owner, decision D5; /admin/medicaments,
-- src/lib/medications/nomenclature.ts). No content is typed by hand.
-- Reads and writes keep the existing policies (read by signed-in accounts,
-- written by the platform admin).

ALTER TABLE public.standard_medications
  ADD COLUMN IF NOT EXISTS registration_number text,
  ADD COLUMN IF NOT EXISTS holder text,
  ADD COLUMN IF NOT EXISTS packaging text,
  ADD COLUMN IF NOT EXISTS list_class text,
  ADD COLUMN IF NOT EXISTS reimbursable boolean,
  ADD COLUMN IF NOT EXISTS reference_price numeric(12, 2),
  ADD COLUMN IF NOT EXISTS marketed boolean NOT NULL DEFAULT true,
  -- Where the line comes from: "nomenclature" import (and its version) or "manuel".
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manuel',
  ADD COLUMN IF NOT EXISTS source_version text,
  ADD COLUMN IF NOT EXISTS imported_at timestamptz;

DO $$ BEGIN
  ALTER TABLE public.standard_medications
    ADD CONSTRAINT standard_medications_list_class_check
    CHECK (list_class IS NULL OR list_class IN ('I', 'II', 'stupefiant'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_standard_medications_registration
  ON public.standard_medications (registration_number) WHERE registration_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_standard_medications_generic
  ON public.standard_medications (lower(generic_name));
CREATE INDEX IF NOT EXISTS idx_standard_medications_atc
  ON public.standard_medications (atc_class);
