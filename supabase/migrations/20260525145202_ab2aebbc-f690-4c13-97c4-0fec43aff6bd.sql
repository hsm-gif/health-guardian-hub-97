
-- 1) Replace doctor-only authoring policy with one that includes suppliers
DROP POLICY IF EXISTS "blog_posts_doctor_own" ON public.blog_posts;

CREATE POLICY "blog_posts_author_own"
ON public.blog_posts
FOR ALL
TO authenticated
USING (
  author_id = auth.uid()
  AND (
    public.has_role(auth.uid(), 'doctor'::public.app_role)
    OR public.has_role(auth.uid(), 'supplier'::public.app_role)
    OR public.has_role(auth.uid(), 'platform_admin'::public.app_role)
  )
)
WITH CHECK (
  author_id = auth.uid()
  AND (
    public.has_role(auth.uid(), 'doctor'::public.app_role)
    OR public.has_role(auth.uid(), 'supplier'::public.app_role)
    OR public.has_role(auth.uid(), 'platform_admin'::public.app_role)
  )
);

-- 2) Public bucket for blog cover images (AI-generated or uploaded)
INSERT INTO storage.buckets (id, name, public)
VALUES ('blog-covers', 'blog-covers', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "blog_covers_public_read" ON storage.objects;
CREATE POLICY "blog_covers_public_read"
ON storage.objects FOR SELECT
USING (bucket_id = 'blog-covers');

DROP POLICY IF EXISTS "blog_covers_auth_insert" ON storage.objects;
CREATE POLICY "blog_covers_auth_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'blog-covers'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "blog_covers_auth_update" ON storage.objects;
CREATE POLICY "blog_covers_auth_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'blog-covers'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "blog_covers_auth_delete" ON storage.objects;
CREATE POLICY "blog_covers_auth_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'blog-covers'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
