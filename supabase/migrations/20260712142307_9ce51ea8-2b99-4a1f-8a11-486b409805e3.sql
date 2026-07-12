
-- ============ Feed vidéo vertical ============

CREATE TABLE public.short_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  video_url text NOT NULL,
  thumbnail_url text,
  duration_seconds integer NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 180),
  caption text CHECK (char_length(caption) <= 500),
  category text NOT NULL DEFAULT 'social' CHECK (category IN ('social','medical')),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','followers','private')),
  source_type text NOT NULL DEFAULT 'upload' CHECK (source_type IN ('upload','live_replay')),
  source_live_id uuid,
  views_count integer NOT NULL DEFAULT 0,
  likes_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  shares_count integer NOT NULL DEFAULT 0,
  is_pinned boolean NOT NULL DEFAULT false,
  moderation_status text NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending','approved','hidden','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_short_videos_feed ON public.short_videos (created_at DESC) WHERE moderation_status='approved' AND visibility='public';
CREATE INDEX idx_short_videos_author ON public.short_videos (author_id, created_at DESC);
CREATE INDEX idx_short_videos_category ON public.short_videos (category, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.short_videos TO authenticated;
GRANT SELECT ON public.short_videos TO anon;
GRANT ALL ON public.short_videos TO service_role;
ALTER TABLE public.short_videos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public videos are viewable by everyone"
  ON public.short_videos FOR SELECT
  USING (visibility='public' AND moderation_status='approved');
CREATE POLICY "Owners can view their own videos"
  ON public.short_videos FOR SELECT TO authenticated
  USING (author_id = auth.uid());
CREATE POLICY "Users can create their own videos"
  ON public.short_videos FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());
CREATE POLICY "Owners can update their own videos"
  ON public.short_videos FOR UPDATE TO authenticated
  USING (author_id = auth.uid());
CREATE POLICY "Owners can delete their own videos"
  ON public.short_videos FOR DELETE TO authenticated
  USING (author_id = auth.uid());
CREATE POLICY "Admins can moderate videos"
  ON public.short_videos FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_short_videos_updated
  BEFORE UPDATE ON public.short_videos
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Likes
CREATE TABLE public.short_video_likes (
  video_id uuid NOT NULL REFERENCES public.short_videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (video_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.short_video_likes TO authenticated;
GRANT SELECT ON public.short_video_likes TO anon;
GRANT ALL ON public.short_video_likes TO service_role;
ALTER TABLE public.short_video_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Likes are publicly viewable" ON public.short_video_likes FOR SELECT USING (true);
CREATE POLICY "Users manage their own likes" ON public.short_video_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users remove their own likes" ON public.short_video_likes FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Comments
CREATE TABLE public.short_video_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.short_videos(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_svc_video ON public.short_video_comments (video_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.short_video_comments TO authenticated;
GRANT SELECT ON public.short_video_comments TO anon;
GRANT ALL ON public.short_video_comments TO service_role;
ALTER TABLE public.short_video_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Comments publicly viewable" ON public.short_video_comments FOR SELECT USING (NOT is_hidden);
CREATE POLICY "Users write own comments" ON public.short_video_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "Users delete own comments" ON public.short_video_comments FOR DELETE TO authenticated USING (author_id = auth.uid());
CREATE POLICY "Admins moderate comments" ON public.short_video_comments FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'));

-- Views (1x/day per user+video)
CREATE TABLE public.short_video_views (
  video_id uuid NOT NULL REFERENCES public.short_videos(id) ON DELETE CASCADE,
  viewer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  view_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (video_id, viewer_id, view_date)
);
GRANT SELECT, INSERT ON public.short_video_views TO authenticated;
GRANT ALL ON public.short_video_views TO service_role;
ALTER TABLE public.short_video_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users record own views" ON public.short_video_views FOR INSERT TO authenticated WITH CHECK (viewer_id = auth.uid());
CREATE POLICY "Owners view video stats" ON public.short_video_views FOR SELECT TO authenticated
  USING (viewer_id = auth.uid() OR EXISTS (SELECT 1 FROM public.short_videos v WHERE v.id = video_id AND v.author_id = auth.uid()));

-- Counters via triggers
CREATE OR REPLACE FUNCTION public.short_video_bump_counter()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid;
  delta int;
  col text := TG_ARGV[0];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_id := NEW.video_id; delta := 1;
  ELSIF TG_OP = 'DELETE' THEN
    v_id := OLD.video_id; delta := -1;
  END IF;
  EXECUTE format('UPDATE public.short_videos SET %I = GREATEST(0, %I + $1) WHERE id = $2', col, col)
    USING delta, v_id;
  RETURN NULL;
END; $$;
REVOKE EXECUTE ON FUNCTION public.short_video_bump_counter() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_svl_bump AFTER INSERT OR DELETE ON public.short_video_likes
  FOR EACH ROW EXECUTE FUNCTION public.short_video_bump_counter('likes_count');
CREATE TRIGGER trg_svc_bump AFTER INSERT OR DELETE ON public.short_video_comments
  FOR EACH ROW EXECUTE FUNCTION public.short_video_bump_counter('comments_count');
CREATE TRIGGER trg_svv_bump AFTER INSERT ON public.short_video_views
  FOR EACH ROW EXECUTE FUNCTION public.short_video_bump_counter('views_count');

-- ============ Live streaming ============

CREATE TABLE public.live_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text CHECK (char_length(description) <= 2000),
  category text NOT NULL DEFAULT 'social' CHECK (category IN ('social','medical')),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','live','ended','cancelled')),
  livekit_room text NOT NULL UNIQUE,
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','followers','private')),
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  viewer_count integer NOT NULL DEFAULT 0,
  viewer_count_peak integer NOT NULL DEFAULT 0,
  total_gifts_coins integer NOT NULL DEFAULT 0,
  replay_video_id uuid REFERENCES public.short_videos(id) ON DELETE SET NULL,
  cover_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_live_status ON public.live_streams (status, category, started_at DESC);
CREATE INDEX idx_live_host ON public.live_streams (host_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_streams TO authenticated;
GRANT SELECT ON public.live_streams TO anon;
GRANT ALL ON public.live_streams TO service_role;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public live streams viewable" ON public.live_streams FOR SELECT
  USING (visibility='public');
CREATE POLICY "Host views own streams" ON public.live_streams FOR SELECT TO authenticated
  USING (host_id = auth.uid());
CREATE POLICY "Users create own streams" ON public.live_streams FOR INSERT TO authenticated
  WITH CHECK (host_id = auth.uid());
CREATE POLICY "Host updates own streams" ON public.live_streams FOR UPDATE TO authenticated
  USING (host_id = auth.uid());
CREATE POLICY "Host deletes own streams" ON public.live_streams FOR DELETE TO authenticated
  USING (host_id = auth.uid());
CREATE POLICY "Admins moderate streams" ON public.live_streams FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(),'platform_admin'));

CREATE TRIGGER trg_live_streams_updated
  BEFORE UPDATE ON public.live_streams
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_live_medical_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.category = 'medical' THEN
    IF NOT (
      public.has_role(NEW.host_id, 'doctor')
      OR public.has_role(NEW.host_id, 'clinic_admin')
      OR public.has_role(NEW.host_id, 'lab_technician')
      OR public.has_role(NEW.host_id, 'lab_biologist')
      OR public.has_role(NEW.host_id, 'platform_admin')
    ) THEN
      RAISE EXCEPTION 'Only medical professionals can host medical live streams';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.enforce_live_medical_role() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_live_enforce_role
  BEFORE INSERT OR UPDATE OF category ON public.live_streams
  FOR EACH ROW EXECUTE FUNCTION public.enforce_live_medical_role();

CREATE TABLE public.live_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 300),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lcm_stream ON public.live_chat_messages (stream_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_chat_messages TO authenticated;
GRANT SELECT ON public.live_chat_messages TO anon;
GRANT ALL ON public.live_chat_messages TO service_role;
ALTER TABLE public.live_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Chat publicly viewable" ON public.live_chat_messages FOR SELECT USING (NOT is_hidden);
CREATE POLICY "Users chat as themselves" ON public.live_chat_messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Host or user deletes chat" ON public.live_chat_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.live_streams s WHERE s.id = stream_id AND s.host_id = auth.uid()));
CREATE POLICY "Host or admin hides chat" ON public.live_chat_messages FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.live_streams s WHERE s.id = stream_id AND s.host_id = auth.uid())
         OR public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.live_viewers (
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (stream_id, user_id, joined_at)
);
GRANT SELECT, INSERT, UPDATE ON public.live_viewers TO authenticated;
GRANT ALL ON public.live_viewers TO service_role;
ALTER TABLE public.live_viewers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own presence" ON public.live_viewers FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.live_streams s WHERE s.id = stream_id AND s.host_id = auth.uid()));
CREATE POLICY "Users insert own presence" ON public.live_viewers FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users update own presence" ON public.live_viewers FOR UPDATE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.gift_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label_fr text NOT NULL,
  label_ar text NOT NULL,
  icon text NOT NULL,
  coin_cost integer NOT NULL CHECK (coin_cost >= 0),
  animation_type text NOT NULL DEFAULT 'float' CHECK (animation_type IN ('float','burst','rain','shine')),
  category text NOT NULL DEFAULT 'social' CHECK (category IN ('social','medical','both')),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.gift_catalog TO anon, authenticated;
GRANT ALL ON public.gift_catalog TO service_role;
ALTER TABLE public.gift_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Gift catalog public" ON public.gift_catalog FOR SELECT USING (is_active);
CREATE POLICY "Admins manage gifts" ON public.gift_catalog FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin')) WITH CHECK (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.user_coins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 100 CHECK (balance >= 0),
  total_earned integer NOT NULL DEFAULT 100,
  total_spent integer NOT NULL DEFAULT 0,
  daily_last_reset date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_coins TO authenticated;
GRANT ALL ON public.user_coins TO service_role;
ALTER TABLE public.user_coins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own coins" ON public.user_coins FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE TRIGGER trg_user_coins_updated BEFORE UPDATE ON public.user_coins
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.live_gifts_sent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  gift_id uuid NOT NULL REFERENCES public.gift_catalog(id),
  qty integer NOT NULL DEFAULT 1 CHECK (qty > 0 AND qty <= 100),
  coin_cost integer NOT NULL CHECK (coin_cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lgs_stream ON public.live_gifts_sent (stream_id, created_at DESC);
GRANT SELECT, INSERT ON public.live_gifts_sent TO authenticated;
GRANT SELECT ON public.live_gifts_sent TO anon;
GRANT ALL ON public.live_gifts_sent TO service_role;
ALTER TABLE public.live_gifts_sent ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Gifts publicly viewable" ON public.live_gifts_sent FOR SELECT USING (true);
CREATE POLICY "Sender inserts own gifts" ON public.live_gifts_sent FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid());

CREATE OR REPLACE FUNCTION public.send_live_gift(_stream_id uuid, _gift_code text, _qty integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _gift record;
  _cost integer;
  _new_balance integer;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _qty IS NULL OR _qty < 1 OR _qty > 100 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
  SELECT * INTO _gift FROM public.gift_catalog WHERE code = _gift_code AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown gift'; END IF;
  _cost := _gift.coin_cost * _qty;
  INSERT INTO public.user_coins(user_id, balance, total_earned)
    VALUES (_uid, 100, 100) ON CONFLICT (user_id) DO NOTHING;
  UPDATE public.user_coins
    SET balance = balance - _cost, total_spent = total_spent + _cost, updated_at = now()
    WHERE user_id = _uid AND balance >= _cost
    RETURNING balance INTO _new_balance;
  IF _new_balance IS NULL THEN RAISE EXCEPTION 'Insufficient coins'; END IF;
  INSERT INTO public.live_gifts_sent(stream_id, sender_id, gift_id, qty, coin_cost)
    VALUES (_stream_id, _uid, _gift.id, _qty, _cost);
  UPDATE public.live_streams SET total_gifts_coins = total_gifts_coins + _cost WHERE id = _stream_id;
  RETURN jsonb_build_object('balance', _new_balance, 'cost', _cost);
END; $$;
REVOKE EXECUTE ON FUNCTION public.send_live_gift(uuid,text,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_live_gift(uuid,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_daily_coins()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _row record;
  _bonus integer := 100;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO public.user_coins(user_id, balance, total_earned, daily_last_reset)
    VALUES (_uid, _bonus, _bonus, CURRENT_DATE) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO _row FROM public.user_coins WHERE user_id = _uid FOR UPDATE;
  IF _row.daily_last_reset IS NOT NULL AND _row.daily_last_reset >= CURRENT_DATE THEN
    RETURN jsonb_build_object('claimed', false, 'balance', _row.balance);
  END IF;
  UPDATE public.user_coins
    SET balance = balance + _bonus, total_earned = total_earned + _bonus,
        daily_last_reset = CURRENT_DATE, updated_at = now()
    WHERE user_id = _uid RETURNING balance INTO _row.balance;
  RETURN jsonb_build_object('claimed', true, 'balance', _row.balance, 'bonus', _bonus);
END; $$;
REVOKE EXECUTE ON FUNCTION public.claim_daily_coins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_coins() TO authenticated;

ALTER TABLE public.short_videos
  ADD CONSTRAINT short_videos_source_live_fk
  FOREIGN KEY (source_live_id) REFERENCES public.live_streams(id) ON DELETE SET NULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.live_chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_gifts_sent;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_streams;

INSERT INTO public.gift_catalog (code, label_fr, label_ar, icon, coin_cost, animation_type, category, sort_order) VALUES
  ('rose', 'Rose', 'وردة', '🌹', 5, 'float', 'both', 1),
  ('clap', 'Applaudissements', 'تصفيق', '👏', 10, 'burst', 'both', 2),
  ('heart', 'Cœur', 'قلب', '❤️', 20, 'float', 'both', 3),
  ('star', 'Étoile', 'نجمة', '⭐', 50, 'shine', 'both', 4),
  ('trophy', 'Trophée', 'كأس', '🏆', 100, 'burst', 'both', 5),
  ('crown', 'Couronne', 'تاج', '👑', 500, 'shine', 'both', 6),
  ('stethoscope', 'Stéthoscope', 'سماعة طبية', '🩺', 30, 'float', 'medical', 7),
  ('brain', 'Cerveau brillant', 'دماغ لامع', '🧠', 80, 'shine', 'medical', 8);
