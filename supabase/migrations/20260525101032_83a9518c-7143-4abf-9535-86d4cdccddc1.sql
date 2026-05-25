
ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS author_role text,
  ADD COLUMN IF NOT EXISTS clinic_id uuid REFERENCES public.clinics(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cover_alt text,
  ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vote_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comment_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS featured_rank integer;

CREATE INDEX IF NOT EXISTS idx_blog_posts_featured ON public.blog_posts(featured_rank) WHERE featured_rank IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_blog_posts_author ON public.blog_posts(author_id);

DROP POLICY IF EXISTS "blog_posts_author_full" ON public.blog_posts;
CREATE POLICY "blog_posts_admin_all" ON public.blog_posts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'platform_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'platform_admin'::app_role));
CREATE POLICY "blog_posts_doctor_own" ON public.blog_posts
  FOR ALL TO authenticated
  USING (author_id = auth.uid() AND (has_role(auth.uid(), 'doctor'::app_role) OR has_role(auth.uid(), 'platform_admin'::app_role)))
  WITH CHECK (author_id = auth.uid() AND (has_role(auth.uid(), 'doctor'::app_role) OR has_role(auth.uid(), 'platform_admin'::app_role)));

CREATE TABLE IF NOT EXISTS public.blog_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.blog_comments(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','hidden')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_comments_post ON public.blog_comments(post_id, created_at);
ALTER TABLE public.blog_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "blog_comments_public_read" ON public.blog_comments FOR SELECT USING (status = 'approved');
CREATE POLICY "blog_comments_own_read" ON public.blog_comments FOR SELECT TO authenticated USING (author_id = auth.uid());
CREATE POLICY "blog_comments_moderator_read" ON public.blog_comments FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'platform_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.blog_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));
CREATE POLICY "blog_comments_insert" ON public.blog_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "blog_comments_moderate" ON public.blog_comments FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'platform_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.blog_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));
CREATE POLICY "blog_comments_delete" ON public.blog_comments FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR has_role(auth.uid(), 'platform_admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.blog_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.blog_votes (
  post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
ALTER TABLE public.blog_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "blog_votes_read_all" ON public.blog_votes FOR SELECT USING (true);
CREATE POLICY "blog_votes_own_write" ON public.blog_votes FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.blog_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
  viewer_hash text NOT NULL,
  view_day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  viewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_views_post_time ON public.blog_views(post_id, viewed_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_blog_views_dedup ON public.blog_views(post_id, viewer_hash, view_day);
ALTER TABLE public.blog_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "blog_views_admin_read" ON public.blog_views FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'platform_admin'::app_role));

CREATE OR REPLACE FUNCTION public.blog_comment_count_refresh()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  pid := COALESCE(NEW.post_id, OLD.post_id);
  UPDATE public.blog_posts
    SET comment_count = (SELECT count(*) FROM public.blog_comments WHERE post_id = pid AND status = 'approved')
    WHERE id = pid;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_blog_comments_count ON public.blog_comments;
CREATE TRIGGER trg_blog_comments_count
  AFTER INSERT OR UPDATE OR DELETE ON public.blog_comments
  FOR EACH ROW EXECUTE FUNCTION public.blog_comment_count_refresh();

CREATE OR REPLACE FUNCTION public.blog_vote_score_refresh()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  pid := COALESCE(NEW.post_id, OLD.post_id);
  UPDATE public.blog_posts
    SET vote_score = COALESCE((SELECT sum(value)::int FROM public.blog_votes WHERE post_id = pid), 0)
    WHERE id = pid;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_blog_votes_score ON public.blog_votes;
CREATE TRIGGER trg_blog_votes_score
  AFTER INSERT OR UPDATE OR DELETE ON public.blog_votes
  FOR EACH ROW EXECUTE FUNCTION public.blog_vote_score_refresh();

CREATE OR REPLACE FUNCTION public.refresh_trending_posts()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.blog_posts SET featured_rank = NULL WHERE featured_rank IS NOT NULL;
  WITH ranked AS (
    SELECT id,
      row_number() OVER (
        ORDER BY (
          view_count * 0.6
          + vote_score * 5
          + GREATEST(0, 30 - EXTRACT(EPOCH FROM (now() - COALESCE(published_at, created_at))) / 86400) * 2
        ) DESC
      ) AS rk
    FROM public.blog_posts
    WHERE status = 'published'
  )
  UPDATE public.blog_posts p
    SET featured_rank = ranked.rk::int
    FROM ranked
    WHERE p.id = ranked.id AND ranked.rk <= 10;
END $$;

INSERT INTO storage.buckets (id, name, public) VALUES ('blog-media', 'blog-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "blog_media_public_read" ON storage.objects FOR SELECT USING (bucket_id = 'blog-media');
CREATE POLICY "blog_media_authoring_write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'blog-media' AND (storage.foldername(name))[1] = auth.uid()::text
    AND (has_role(auth.uid(), 'doctor'::app_role) OR has_role(auth.uid(), 'platform_admin'::app_role)));
CREATE POLICY "blog_media_authoring_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'blog-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "blog_media_authoring_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'blog-media' AND ((storage.foldername(name))[1] = auth.uid()::text OR has_role(auth.uid(), 'platform_admin'::app_role)));
