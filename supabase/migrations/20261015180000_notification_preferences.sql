-- É7 / 4.6 — Notification preferences. Each account mutes whole categories
-- of in-app notifications; the platform and security category can never be
-- muted. SMS reminders keep their own consent (Loi 18-07, /settings/data).
-- The filter is applied in the database, so every sender respects it.

CREATE OR REPLACE FUNCTION public.notification_category(_kind text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _kind IN ('appointment', 'teleconsultation', 'teleconsultation_reminder', 'waitlist_offer', 'vacation', 'room')
      THEN 'appointments'
    WHEN _kind IN ('lab_result', 'prescription', 'vaccination', 'record_share') THEN 'health'
    WHEN _kind IN ('message', 'direct') THEN 'messages'
    WHEN _kind IN ('task', 'secretariat', 'invitation') THEN 'work'
    WHEN _kind IN ('like', 'love', 'haha', 'wow', 'sad', 'angry', 'comment', 'follow',
                   'group_invite', 'group_join_request', 'group_post_pending') THEN 'community'
    WHEN _kind IN ('storefront_order', 'storefront_order_update', 'product', 'supplier', 'sponsored') THEN 'shop'
    ELSE 'platform'
  END;
$$;

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  muted text[] NOT NULL DEFAULT '{}'
    CHECK (muted <@ ARRAY['appointments', 'health', 'messages', 'work', 'community', 'shop']),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notification preferences" ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notifications_respect_preferences()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.notification_preferences np
    WHERE np.user_id = NEW.user_id
      AND public.notification_category(NEW.kind) = ANY (np.muted)
  ) THEN
    RETURN NULL; -- muted by the recipient: not stored, not shown
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_preferences ON public.notifications;
CREATE TRIGGER trg_notifications_preferences
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.notifications_respect_preferences();
