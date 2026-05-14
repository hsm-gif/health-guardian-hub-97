
ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS image_url text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('social-media', 'social-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read social media"
ON storage.objects FOR SELECT
USING (bucket_id = 'social-media');

CREATE POLICY "Users upload own social media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'social-media' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users delete own social media"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'social-media' AND auth.uid()::text = (storage.foldername(name))[1]);
