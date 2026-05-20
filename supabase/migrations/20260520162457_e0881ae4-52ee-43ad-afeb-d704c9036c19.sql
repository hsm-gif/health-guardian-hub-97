
ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS hashtags text[] DEFAULT '{}';
CREATE INDEX IF NOT EXISTS idx_social_posts_hashtags ON public.social_posts USING GIN(hashtags);

CREATE TABLE IF NOT EXISTS public.post_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_post_reports_status ON public.post_reports(status);
ALTER TABLE public.post_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "post_reports_insert_self" ON public.post_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "post_reports_admin_read" ON public.post_reports FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "post_reports_admin_update" ON public.post_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.moderation_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  toxicity_score numeric,
  categories jsonb DEFAULT '{}'::jsonb,
  action text NOT NULL DEFAULT 'none',
  decided_by uuid REFERENCES auth.users(id),
  automated boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mod_target ON public.moderation_decisions(target_type, target_id);
ALTER TABLE public.moderation_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mod_admin_all" ON public.moderation_decisions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
