ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lovable_realtime_authorize_read"  ON realtime.messages;
DROP POLICY IF EXISTS "lovable_realtime_authorize_write" ON realtime.messages;

CREATE OR REPLACE FUNCTION public.realtime_topic_clinic_id()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(substring(realtime.topic() from 'queue-mgmt-(.*)'), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.realtime_topic_conversation_id()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(substring(realtime.topic() from 'messages-(.*)'), '')::uuid;
$$;

CREATE POLICY "lovable_realtime_authorize_read"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  (
    realtime.topic() LIKE 'messages-%'
    AND public.is_conversation_participant(public.realtime_topic_conversation_id(), auth.uid())
  )
  OR realtime.topic() = ('messages-list-' || auth.uid()::text)
  OR realtime.topic() = ('header-unread-' || auth.uid()::text)
  OR (
    realtime.topic() LIKE 'queue-mgmt-%'
    AND EXISTS (
      SELECT 1 FROM public.clinics c
      WHERE c.id = public.realtime_topic_clinic_id() AND c.owner_id = auth.uid()
      UNION ALL
      SELECT 1 FROM public.clinic_members m
      WHERE m.clinic_id = public.realtime_topic_clinic_id() AND m.user_id = auth.uid()
    )
  )
);

CREATE POLICY "lovable_realtime_authorize_write"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  (
    realtime.topic() LIKE 'messages-%'
    AND public.is_conversation_participant(public.realtime_topic_conversation_id(), auth.uid())
  )
  OR realtime.topic() = ('messages-list-' || auth.uid()::text)
  OR realtime.topic() = ('header-unread-' || auth.uid()::text)
  OR (
    realtime.topic() LIKE 'queue-mgmt-%'
    AND EXISTS (
      SELECT 1 FROM public.clinics c
      WHERE c.id = public.realtime_topic_clinic_id() AND c.owner_id = auth.uid()
      UNION ALL
      SELECT 1 FROM public.clinic_members m
      WHERE m.clinic_id = public.realtime_topic_clinic_id() AND m.user_id = auth.uid()
    )
  )
);