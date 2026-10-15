-- É10 — Language of the interface, saved by the app when the user displays it
-- in a language (src/components/LanguageSync.tsx). SMS are written in this
-- language; null (never saved) keeps them in French. profiles.language is
-- not used for this: it defaults to 'ar' for every account.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ui_language text
  CHECK (ui_language IS NULL OR ui_language IN ('ar', 'fr', 'en', 'ber'));

COMMENT ON COLUMN public.profiles.ui_language IS 'Language last chosen in the app; language of SMS (null: French)';
