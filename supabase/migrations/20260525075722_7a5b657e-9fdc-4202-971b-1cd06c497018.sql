-- Make chat-attachments private
UPDATE storage.buckets SET public = false WHERE id = 'chat-attachments';

-- Drop overly-permissive public read policy
DROP POLICY IF EXISTS "chat attachments public read" ON storage.objects;

-- Allow conversation participants to read attachment objects.
-- Path format: <user_id>/<conversation_id>/<filename>
CREATE POLICY "chat attachments participants read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'chat-attachments'
  AND public.is_conversation_participant(
    ((storage.foldername(name))[2])::uuid,
    auth.uid()
  )
);