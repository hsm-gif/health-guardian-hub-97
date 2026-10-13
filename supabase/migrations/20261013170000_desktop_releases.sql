-- MediLink Desktop — update server (docs/PLAN-V2.md, lot D1).
-- Each row is one installer build for one platform. Its status decides who is
-- offered it:
--   draft      uploaded, offered to nobody
--   beta       offered on the "beta" channel only
--   stable     offered on both channels
--   suspended  withdrawn (defective build); never offered again
-- The update manifest is served by /api/public/desktop/update/{channel}/{platform}/*.yml
-- with the service role, so only platform admins need table access.

CREATE TABLE IF NOT EXISTS public.desktop_releases (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version          text NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'),
  platform         text NOT NULL CHECK (platform IN ('win', 'mac', 'linux')),
  status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'beta', 'stable', 'suspended')),
  file_name        text NOT NULL,             -- e.g. MediLink-Setup-1.1.0.exe
  storage_path     text NOT NULL,             -- path in the desktop-releases bucket
  blockmap_path    text,                      -- enables differential downloads
  sha512           text NOT NULL,             -- base64, as produced by electron-builder
  size             bigint NOT NULL CHECK (size > 0),
  release_notes_fr text,
  release_notes_ar text,
  rollout_percent  int NOT NULL DEFAULT 100 CHECK (rollout_percent BETWEEN 1 AND 100),
  -- Installs older than this version must update (security fix): no "later" button.
  min_version      text CHECK (min_version IS NULL OR min_version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'),
  created_by       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  published_at     timestamptz,
  UNIQUE (version, platform)
);
CREATE INDEX IF NOT EXISTS idx_desktop_releases_offer ON public.desktop_releases(platform, status);

ALTER TABLE public.desktop_releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage desktop releases" ON public.desktop_releases;
CREATE POLICY "Admins manage desktop releases" ON public.desktop_releases
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

-- Private bucket: installers are downloaded through short-lived signed URLs.
-- 500 MB per file; the project-wide upload limit (Storage settings) must allow it.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('desktop-releases', 'desktop-releases', false, 524288000)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "Admins upload desktop releases" ON storage.objects;
CREATE POLICY "Admins upload desktop releases" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'desktop-releases' AND public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Admins read desktop releases" ON storage.objects;
CREATE POLICY "Admins read desktop releases" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'desktop-releases' AND public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "Admins delete desktop releases" ON storage.objects;
CREATE POLICY "Admins delete desktop releases" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'desktop-releases' AND public.has_role(auth.uid(), 'platform_admin'));
