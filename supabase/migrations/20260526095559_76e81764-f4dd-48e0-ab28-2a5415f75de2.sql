
-- 1) Storage bucket for group avatars/covers
INSERT INTO storage.buckets (id, name, public)
VALUES ('social-groups', 'social-groups', true)
ON CONFLICT (id) DO NOTHING;

-- Public read
CREATE POLICY "social-groups read public"
ON storage.objects FOR SELECT
USING (bucket_id = 'social-groups');

-- Admins of a group can upload/update/delete files under <group_id>/...
CREATE POLICY "social-groups admins write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'social-groups'
  AND public.has_group_role(((storage.foldername(name))[1])::uuid, auth.uid(), 'admin'::group_role)
);

CREATE POLICY "social-groups admins update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'social-groups'
  AND public.has_group_role(((storage.foldername(name))[1])::uuid, auth.uid(), 'admin'::group_role)
);

CREATE POLICY "social-groups admins delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'social-groups'
  AND public.has_group_role(((storage.foldername(name))[1])::uuid, auth.uid(), 'admin'::group_role)
);

-- 2) Post approval flag
ALTER TABLE public.social_groups
  ADD COLUMN IF NOT EXISTS post_approval boolean NOT NULL DEFAULT false;

-- 3) Group post status
DO $$ BEGIN
  CREATE TYPE public.group_post_status AS ENUM ('approved','pending','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.social_group_posts
  ADD COLUMN IF NOT EXISTS status public.group_post_status NOT NULL DEFAULT 'approved';

CREATE INDEX IF NOT EXISTS idx_sgp_status ON public.social_group_posts(group_id, status);

-- Trigger: set pending when approval is required and author is not mod/admin
CREATE OR REPLACE FUNCTION public.sgp_set_initial_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  needs_approval boolean;
  author uuid;
BEGIN
  SELECT post_approval INTO needs_approval
    FROM public.social_groups WHERE id = NEW.group_id;
  IF needs_approval IS TRUE THEN
    SELECT author_id INTO author FROM public.social_posts WHERE id = NEW.post_id;
    IF author IS NOT NULL
       AND NOT public.is_group_admin_or_mod(NEW.group_id, author) THEN
      NEW.status := 'pending';
      -- Notify mods
      INSERT INTO public.notifications (user_id, kind, title, body, link)
      SELECT m.user_id, 'group_post_pending',
             'Publication à approuver',
             'Une publication attend votre approbation',
             '/social/groups/' || g.slug || '?tab=moderation'
      FROM public.social_group_members m
      JOIN public.social_groups g ON g.id = NEW.group_id
      WHERE m.group_id = NEW.group_id
        AND m.status = 'active'
        AND m.role IN ('admin','moderator');
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sgp_initial_status ON public.social_group_posts;
CREATE TRIGGER trg_sgp_initial_status
BEFORE INSERT ON public.social_group_posts
FOR EACH ROW EXECUTE FUNCTION public.sgp_set_initial_status();

-- Replace visibility policy to hide pending/rejected from non-author/non-mod
DROP POLICY IF EXISTS "Group posts visible to viewers" ON public.social_group_posts;
CREATE POLICY "Group posts visible to viewers"
ON public.social_group_posts FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.social_groups g
    WHERE g.id = social_group_posts.group_id
      AND (g.privacy = 'public'::group_privacy OR public.is_group_member(g.id, auth.uid()))
  )
  AND (
    status = 'approved'
    OR public.is_group_admin_or_mod(group_id, auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.social_posts p
      WHERE p.id = social_group_posts.post_id AND p.author_id = auth.uid()
    )
  )
);

-- 4) Invitations
DO $$ BEGIN
  CREATE TYPE public.group_invite_status AS ENUM ('pending','accepted','declined','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.social_group_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.social_groups(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL,
  invited_user_id uuid NOT NULL,
  status public.group_invite_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sgi_pending
  ON public.social_group_invites(group_id, invited_user_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_sgi_user ON public.social_group_invites(invited_user_id);
CREATE INDEX IF NOT EXISTS idx_sgi_group ON public.social_group_invites(group_id);

ALTER TABLE public.social_group_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Invitee or group mods view invites"
ON public.social_group_invites FOR SELECT TO authenticated
USING (
  invited_user_id = auth.uid()
  OR invited_by = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
);

CREATE POLICY "Active members invite"
ON public.social_group_invites FOR INSERT TO authenticated
WITH CHECK (
  invited_by = auth.uid()
  AND public.is_group_member(group_id, auth.uid())
  AND invited_user_id <> auth.uid()
);

CREATE POLICY "Invitee responds or inviter/mod cancels"
ON public.social_group_invites FOR UPDATE TO authenticated
USING (
  invited_user_id = auth.uid()
  OR invited_by = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
)
WITH CHECK (
  invited_user_id = auth.uid()
  OR invited_by = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
);

CREATE POLICY "Inviter or mod deletes invite"
ON public.social_group_invites FOR DELETE TO authenticated
USING (
  invited_by = auth.uid()
  OR public.is_group_admin_or_mod(group_id, auth.uid())
);

-- Trigger: when accepted, add as active member; notify on insert
CREATE OR REPLACE FUNCTION public.sgi_handle_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  gname text; gslug text; iname text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT name, slug INTO gname, gslug FROM public.social_groups WHERE id = NEW.group_id;
    SELECT full_name INTO iname FROM public.profiles WHERE id = NEW.invited_by;
    INSERT INTO public.notifications (user_id, kind, title, body, link)
    VALUES (
      NEW.invited_user_id,
      'group_invite',
      'Invitation à un groupe',
      COALESCE(iname,'Un membre') || ' vous invite à rejoindre « ' || gname || ' »',
      '/social/groups/' || gslug
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'accepted' AND OLD.status = 'pending' THEN
      INSERT INTO public.social_group_members (group_id, user_id, role, status)
      VALUES (NEW.group_id, NEW.invited_user_id, 'member', 'active')
      ON CONFLICT (group_id, user_id) DO UPDATE
        SET status = 'active' WHERE social_group_members.status <> 'banned';
      NEW.responded_at := now();
    ELSIF NEW.status IN ('declined','cancelled') AND OLD.status = 'pending' THEN
      NEW.responded_at := now();
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sgi_change ON public.social_group_invites;
CREATE TRIGGER trg_sgi_change
BEFORE INSERT OR UPDATE ON public.social_group_invites
FOR EACH ROW EXECUTE FUNCTION public.sgi_handle_change();
