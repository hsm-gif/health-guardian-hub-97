
-- Enum for clinic member roles
CREATE TYPE public.clinic_member_role AS ENUM ('super_admin', 'admin', 'manager', 'staff');

-- Main clinics table
CREATE TABLE public.clinics (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  owner_id UUID NOT NULL,
  name TEXT NOT NULL,
  bio TEXT,
  specialties TEXT[] NOT NULL DEFAULT '{}',
  equipment TEXT[] NOT NULL DEFAULT '{}',
  images TEXT[] NOT NULL DEFAULT '{}',
  cover_image TEXT,
  logo_url TEXT,
  address TEXT,
  city TEXT,
  country TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  phone TEXT,
  phone_country_code TEXT,
  email TEXT,
  website TEXT,
  hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_clinics_owner ON public.clinics(owner_id);
CREATE INDEX idx_clinics_slug ON public.clinics(slug);

-- Members table
CREATE TABLE public.clinic_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role public.clinic_member_role NOT NULL DEFAULT 'staff',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, user_id)
);

CREATE INDEX idx_clinic_members_user ON public.clinic_members(user_id);
CREATE INDEX idx_clinic_members_clinic ON public.clinic_members(clinic_id);

-- Services
CREATE TABLE public.clinic_services (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'DZD',
  duration_minutes INTEGER,
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_clinic_services_clinic ON public.clinic_services(clinic_id);

-- Security-definer helpers (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_clinic_member(_clinic_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = _clinic_id AND user_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.clinics
    WHERE id = _clinic_id AND owner_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.clinic_member_has_role(_clinic_id UUID, _user_id UUID, _roles public.clinic_member_role[])
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clinics
    WHERE id = _clinic_id AND owner_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = _clinic_id AND user_id = _user_id AND role = ANY(_roles)
  );
$$;

-- Triggers
CREATE TRIGGER trg_clinics_updated_at BEFORE UPDATE ON public.clinics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_clinic_services_updated_at BEFORE UPDATE ON public.clinic_services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-add owner as super_admin member on clinic creation
CREATE OR REPLACE FUNCTION public.add_clinic_owner_member()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.clinic_members (clinic_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'super_admin')
  ON CONFLICT (clinic_id, user_id) DO UPDATE SET role = 'super_admin';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_clinics_add_owner AFTER INSERT ON public.clinics
  FOR EACH ROW EXECUTE FUNCTION public.add_clinic_owner_member();

-- Enable RLS
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_services ENABLE ROW LEVEL SECURITY;

-- Clinics policies
CREATE POLICY "Public can view active clinics" ON public.clinics
  FOR SELECT USING (active = true OR owner_id = auth.uid() OR public.is_clinic_member(id, auth.uid()));

CREATE POLICY "Authenticated users create clinics" ON public.clinics
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owner updates clinic" ON public.clinics
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.clinic_member_has_role(id, auth.uid(), ARRAY['super_admin','admin']::clinic_member_role[]))
  WITH CHECK (owner_id = auth.uid() OR public.clinic_member_has_role(id, auth.uid(), ARRAY['super_admin','admin']::clinic_member_role[]));

CREATE POLICY "Owner deletes clinic" ON public.clinics
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- clinic_members policies
CREATE POLICY "Members of clinic can view membership" ON public.clinic_members
  FOR SELECT USING (user_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid()));

CREATE POLICY "Super admins manage members" ON public.clinic_members
  FOR ALL TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin']::clinic_member_role[]));

-- clinic_services policies
CREATE POLICY "Public can view active services" ON public.clinic_services
  FOR SELECT USING (active = true OR public.is_clinic_member(clinic_id, auth.uid()));

CREATE POLICY "Admins manage services" ON public.clinic_services
  FOR ALL TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));

-- Storage bucket for clinic media
INSERT INTO storage.buckets (id, name, public) VALUES ('clinic-media', 'clinic-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Clinic media public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'clinic-media');

CREATE POLICY "Authenticated upload to own clinic folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'clinic-media' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Authenticated update own clinic media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'clinic-media' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Authenticated delete own clinic media" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'clinic-media' AND auth.uid()::text = (storage.foldername(name))[1]);
