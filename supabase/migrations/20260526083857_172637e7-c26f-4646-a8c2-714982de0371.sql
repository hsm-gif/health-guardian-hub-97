
-- Enums
CREATE TYPE public.group_role AS ENUM ('admin', 'moderator', 'member');
CREATE TYPE public.group_privacy AS ENUM ('public', 'private', 'secret');
CREATE TYPE public.group_membership_status AS ENUM ('pending', 'active', 'banned');

-- Tables
CREATE TABLE public.social_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 3 AND 80),
  slug text NOT NULL UNIQUE,
  description text CHECK (description IS NULL OR length(description) <= 500),
  cover_url text,
  avatar_url text,
  privacy public.group_privacy NOT NULL DEFAULT 'public',
  created_by uuid NOT NULL,
  members_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_social_groups_created_by ON public.social_groups(created_by);
CREATE INDEX idx_social_groups_privacy ON public.social_groups(privacy);

CREATE TABLE public.social_group_members (
  group_id uuid NOT NULL REFERENCES public.social_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role public.group_role NOT NULL DEFAULT 'member',
  status public.group_membership_status NOT NULL DEFAULT 'active',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX idx_sgm_user ON public.social_group_members(user_id);

CREATE TABLE public.social_group_posts (
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES public.social_groups(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id)
);
CREATE INDEX idx_sgp_group ON public.social_group_posts(group_id);

CREATE TABLE public.social_group_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.social_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  message text CHECK (message IS NULL OR length(message) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);
CREATE INDEX idx_sgjr_group ON public.social_group_join_requests(group_id);

-- Security definer helpers
CREATE OR REPLACE FUNCTION public.is_group_member(_group_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_group_members
    WHERE group_id = _group_id AND user_id = _user_id AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_group_role(_group_id uuid, _user_id uuid, _role public.group_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_group_members
    WHERE group_id = _group_id AND user_id = _user_id
      AND status = 'active' AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin_or_mod(_group_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.social_group_members
    WHERE group_id = _group_id AND user_id = _user_id
      AND status = 'active' AND role IN ('admin', 'moderator')
  );
$$;

-- Triggers: auto-add creator as admin + maintain members_count + updated_at
CREATE OR REPLACE FUNCTION public.add_group_creator_as_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.social_group_members (group_id, user_id, role, status)
  VALUES (NEW.id, NEW.created_by, 'admin', 'active')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_add_group_creator AFTER INSERT ON public.social_groups
FOR EACH ROW EXECUTE FUNCTION public.add_group_creator_as_admin();

CREATE OR REPLACE FUNCTION public.update_group_members_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
    UPDATE public.social_groups SET members_count = members_count + 1 WHERE id = NEW.group_id;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'active' THEN
    UPDATE public.social_groups SET members_count = GREATEST(members_count - 1, 0) WHERE id = OLD.group_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'active' AND OLD.status <> 'active' THEN
      UPDATE public.social_groups SET members_count = members_count + 1 WHERE id = NEW.group_id;
    ELSIF OLD.status = 'active' AND NEW.status <> 'active' THEN
      UPDATE public.social_groups SET members_count = GREATEST(members_count - 1, 0) WHERE id = NEW.group_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_sgm_count
AFTER INSERT OR UPDATE OR DELETE ON public.social_group_members
FOR EACH ROW EXECUTE FUNCTION public.update_group_members_count();

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_social_groups_updated BEFORE UPDATE ON public.social_groups
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- RLS
ALTER TABLE public.social_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_group_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_group_join_requests ENABLE ROW LEVEL SECURITY;

-- social_groups policies
CREATE POLICY "Groups visible per privacy" ON public.social_groups
FOR SELECT TO authenticated
USING (
  privacy IN ('public', 'private')
  OR public.is_group_member(id, auth.uid())
);

CREATE POLICY "Any authenticated can create groups" ON public.social_groups
FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());

CREATE POLICY "Admins update group" ON public.social_groups
FOR UPDATE TO authenticated
USING (public.has_group_role(id, auth.uid(), 'admin'))
WITH CHECK (public.has_group_role(id, auth.uid(), 'admin'));

CREATE POLICY "Admins delete group" ON public.social_groups
FOR DELETE TO authenticated
USING (public.has_group_role(id, auth.uid(), 'admin'));

-- social_group_members policies
CREATE POLICY "Members visible to group viewers" ON public.social_group_members
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.social_groups g
    WHERE g.id = group_id
      AND (g.privacy IN ('public','private') OR public.is_group_member(g.id, auth.uid()))
  )
);

-- Self-join allowed only for public groups; private/secret go through join_requests
CREATE POLICY "Self join public group" ON public.social_group_members
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND role = 'member'
  AND status = 'active'
  AND EXISTS (SELECT 1 FROM public.social_groups g WHERE g.id = group_id AND g.privacy = 'public')
);

CREATE POLICY "Admins manage members" ON public.social_group_members
FOR INSERT TO authenticated
WITH CHECK (public.has_group_role(group_id, auth.uid(), 'admin'));

CREATE POLICY "Admins update members" ON public.social_group_members
FOR UPDATE TO authenticated
USING (public.has_group_role(group_id, auth.uid(), 'admin'))
WITH CHECK (public.has_group_role(group_id, auth.uid(), 'admin'));

CREATE POLICY "Self leave or admin removes" ON public.social_group_members
FOR DELETE TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_group_role(group_id, auth.uid(), 'admin')
);

-- social_group_posts policies
CREATE POLICY "Group posts visible to viewers" ON public.social_group_posts
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.social_groups g
    WHERE g.id = group_id
      AND (g.privacy = 'public' OR public.is_group_member(g.id, auth.uid()))
  )
);

CREATE POLICY "Active members attach post to group" ON public.social_group_posts
FOR INSERT TO authenticated
WITH CHECK (public.is_group_member(group_id, auth.uid()));

CREATE POLICY "Author or mod removes group post link" ON public.social_group_posts
FOR DELETE TO authenticated
USING (
  public.is_group_admin_or_mod(group_id, auth.uid())
  OR EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.author_id = auth.uid())
);

-- social_group_join_requests policies
CREATE POLICY "Requester or mods view requests" ON public.social_group_join_requests
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
);

CREATE POLICY "Authenticated request to join non-public" ON public.social_group_join_requests
FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.social_groups g WHERE g.id = group_id AND g.privacy IN ('private','secret'))
  AND NOT EXISTS (
    SELECT 1 FROM public.social_group_members m
    WHERE m.group_id = group_id AND m.user_id = auth.uid() AND m.status = 'banned'
  )
);

CREATE POLICY "Requester cancels or mods process" ON public.social_group_join_requests
FOR DELETE TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
);
