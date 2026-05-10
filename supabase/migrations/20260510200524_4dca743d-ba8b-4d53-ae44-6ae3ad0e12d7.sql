ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS prescription_header text,
  ADD COLUMN IF NOT EXISTS prescription_footer text;