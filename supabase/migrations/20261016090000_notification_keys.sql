-- É10 — Notifications in the reader's language. Senders now store a
-- translation key and its parameters; title/body keep a French text for
-- older rows and other readers. Parameters: ISO dates are formatted by the
-- reader, {"$t": "key"} values are translated, any other value is shown as is.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS title_key text,
  ADD COLUMN IF NOT EXISTS body_key text,
  ADD COLUMN IF NOT EXISTS params jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.notifications.title_key IS 'Translation key of the title (src/i18n/notifications.ts); title holds the French text';
COMMENT ON COLUMN public.notifications.body_key IS 'Translation key of the body; null when body is free text (a reason typed by a person)';
COMMENT ON COLUMN public.notifications.params IS 'Values for the {placeholders} of title_key and body_key';

-- The notifications page lists the latest rows of one user.
CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);
