
CREATE POLICY "Reels: users upload in own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'reels' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Reels: users update own files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'reels' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Reels: users delete own files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'reels' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Reels: authenticated read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'reels');
