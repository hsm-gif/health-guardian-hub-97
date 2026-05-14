-- Social posts
CREATE TABLE public.social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL,
  parent_id uuid REFERENCES public.social_posts(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 1000),
  audience text NOT NULL DEFAULT 'public' CHECK (audience IN ('public','doctors_only','care_team')),
  is_anonymous boolean NOT NULL DEFAULT false,
  sick_severity smallint CHECK (sick_severity BETWEEN 0 AND 3) DEFAULT 0,
  treated boolean NOT NULL DEFAULT false,
  treated_by uuid,
  treated_at timestamptz,
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_social_posts_created ON public.social_posts(created_at DESC);
CREATE INDEX idx_social_posts_author ON public.social_posts(author_id);
CREATE INDEX idx_social_posts_parent ON public.social_posts(parent_id);

ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read public posts" ON public.social_posts
  FOR SELECT TO authenticated
  USING (
    audience = 'public'
    OR author_id = auth.uid()
    OR (audience = 'doctors_only' AND (
        public.has_role(auth.uid(),'doctor')
        OR public.has_role(auth.uid(),'clinic_admin')
    ))
  );

CREATE POLICY "Author inserts own posts" ON public.social_posts
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "Author updates own posts" ON public.social_posts
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "Doctors can mark treated" ON public.social_posts
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'doctor') OR public.has_role(auth.uid(),'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(),'doctor') OR public.has_role(auth.uid(),'clinic_admin'));

CREATE POLICY "Author deletes own posts" ON public.social_posts
  FOR DELETE TO authenticated
  USING (author_id = auth.uid());

CREATE TRIGGER trg_social_posts_updated
  BEFORE UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Reactions
CREATE TABLE public.post_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  reaction text NOT NULL CHECK (reaction IN ('pulse','refer','opinion','sick','treated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id, reaction)
);

CREATE INDEX idx_post_reactions_post ON public.post_reactions(post_id);

ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read reactions on visible posts" ON public.post_reactions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_reactions.post_id));

CREATE POLICY "User adds own reaction" ON public.post_reactions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "User removes own reaction" ON public.post_reactions
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Follows
CREATE TABLE public.follows (
  follower_id uuid NOT NULL,
  followee_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Follows readable" ON public.follows
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "User manages own follow" ON public.follows
  FOR INSERT TO authenticated WITH CHECK (follower_id = auth.uid());

CREATE POLICY "User unfollows" ON public.follows
  FOR DELETE TO authenticated USING (follower_id = auth.uid());