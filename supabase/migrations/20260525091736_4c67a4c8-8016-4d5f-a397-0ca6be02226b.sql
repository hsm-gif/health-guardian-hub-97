DROP POLICY IF EXISTS "lovable_realtime_public_waitingroom" ON realtime.messages;

CREATE POLICY "lovable_realtime_public_waitingroom"
ON realtime.messages
FOR SELECT
TO anon, authenticated
USING (realtime.topic() LIKE 'wr-%');