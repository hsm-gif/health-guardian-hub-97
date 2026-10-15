-- New roles for prescription access (secret médical, step 3). Kept alone in
-- this migration: a new enum value cannot be used in the transaction that
-- adds it (policies and functions using them come in the next migration).
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'nurse';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'pharmacist';
