
CREATE TABLE public.social_post_polls (
  post_id uuid PRIMARY KEY REFERENCES public.social_posts(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (length(question) BETWEEN 1 AND 200),
  closes_at timestamptz NOT NULL,
  allow_multiple boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.social_post_poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_post_polls(post_id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  option_position smallint NOT NULL CHECK (option_position BETWEEN 0 AND 3)
);
CREATE INDEX idx_poll_options_post ON public.social_post_poll_options(post_id);

CREATE TABLE public.social_post_poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_post_polls(post_id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.social_post_poll_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, option_id, user_id)
);
CREATE INDEX idx_poll_votes_post ON public.social_post_poll_votes(post_id);
CREATE INDEX idx_poll_votes_user ON public.social_post_poll_votes(user_id);

ALTER TABLE public.social_post_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_poll_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read polls of visible posts" ON public.social_post_polls
  FOR SELECT TO authenticated, anon
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id));

CREATE POLICY "Author manages own poll" ON public.social_post_polls
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.author_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));

CREATE POLICY "Read poll options of visible posts" ON public.social_post_poll_options
  FOR SELECT TO authenticated, anon
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id));

CREATE POLICY "Author manages own poll options" ON public.social_post_poll_options
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.author_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));

CREATE POLICY "Read own votes" ON public.social_post_poll_votes
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Authenticated vote on open poll" ON public.social_post_poll_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.social_post_polls poll
      WHERE poll.post_id = social_post_poll_votes.post_id
        AND poll.closes_at > now()
    )
    AND EXISTS (
      SELECT 1 FROM public.social_post_poll_options o
      WHERE o.id = option_id AND o.post_id = social_post_poll_votes.post_id
    )
  );

CREATE POLICY "Delete own votes while open" ON public.social_post_poll_votes
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.social_post_polls poll
      WHERE poll.post_id = social_post_poll_votes.post_id AND poll.closes_at > now()
    )
  );

CREATE OR REPLACE FUNCTION public.get_poll_results(_post_id uuid)
RETURNS TABLE (option_id uuid, label text, option_position smallint, votes bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT o.id, o.label, o.option_position, COALESCE(v.cnt, 0)::bigint
  FROM public.social_post_poll_options o
  LEFT JOIN (
    SELECT option_id, COUNT(*) AS cnt
    FROM public.social_post_poll_votes
    WHERE post_id = _post_id
    GROUP BY option_id
  ) v ON v.option_id = o.id
  WHERE o.post_id = _post_id
  ORDER BY o.option_position ASC;
$$;

REVOKE EXECUTE ON FUNCTION public.get_poll_results(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_poll_results(uuid) TO authenticated;
