-- Printed documents designed by the organisation (demande du porteur du
-- projet, 16 oct. 2026): header, footer, logo and contact details of the
-- prescriptions of a clinic, of the documents of a laboratory (a lab is a
-- clinic whose staff are lab members) and of the documents of a pharmacy (a
-- pharmacy is the pharmacist's account).
--
-- No medical data here: what is stored is printed on every document, like
-- the public page of a clinic. Any signed-in account reads it (the
-- receptionist printing for a doctor, the patient printing a lab report);
-- only the clinic's administrators (owner, admin) or the pharmacist write it.

CREATE TABLE IF NOT EXISTS public.document_letterheads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('prescription', 'lab', 'pharmacy')),
  org_name text CHECK (char_length(org_name) <= 160),
  subtitle text CHECK (char_length(subtitle) <= 200),
  logo_url text CHECK (char_length(logo_url) <= 1000 AND logo_url ~ '^https?://'),
  logo_position text NOT NULL DEFAULT 'start' CHECK (logo_position IN ('start', 'center', 'end')),
  address text CHECK (char_length(address) <= 300),
  phone text CHECK (char_length(phone) <= 60),
  email text CHECK (char_length(email) <= 160),
  website text CHECK (char_length(website) <= 200),
  -- N° d'agrément, d'inscription à l'ordre, registre de commerce, NIF…
  registration text CHECK (char_length(registration) <= 160),
  header_text text CHECK (char_length(header_text) <= 600),
  footer_text text CHECK (char_length(footer_text) <= 600),
  -- Print-safe colours, all at 4.5:1 or more on white (src/lib/letterhead.ts).
  accent text NOT NULL DEFAULT 'ink' CHECK (accent IN ('ink', 'lapis', 'emerald', 'terracotta')),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- A clinic designs its prescriptions and lab documents; a pharmacist, the pharmacy's.
  CONSTRAINT document_letterheads_owner CHECK (
    (clinic_id IS NOT NULL AND user_id IS NULL AND kind IN ('prescription', 'lab'))
    OR (user_id IS NOT NULL AND clinic_id IS NULL AND kind = 'pharmacy')
  ),
  CONSTRAINT document_letterheads_clinic_kind UNIQUE (clinic_id, kind),
  CONSTRAINT document_letterheads_user_kind UNIQUE (user_id, kind)
);

ALTER TABLE public.document_letterheads ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_edit_letterhead(_clinic_id uuid, _user_id uuid, _actor uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_clinic_id IS NOT NULL AND public.is_clinic_member(_clinic_id, _actor, 'admin'))
      OR (_user_id IS NOT NULL AND _user_id = _actor AND public.has_role(_actor, 'pharmacist'));
$$;
REVOKE ALL ON FUNCTION public.can_edit_letterhead(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_edit_letterhead(uuid, uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Letterheads are read by signed-in accounts" ON public.document_letterheads;
CREATE POLICY "Letterheads are read by signed-in accounts" ON public.document_letterheads
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Letterheads are written by their administrators" ON public.document_letterheads;
CREATE POLICY "Letterheads are written by their administrators" ON public.document_letterheads
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_letterhead(clinic_id, user_id, auth.uid()));

DROP POLICY IF EXISTS "Letterheads are updated by their administrators" ON public.document_letterheads;
CREATE POLICY "Letterheads are updated by their administrators" ON public.document_letterheads
  FOR UPDATE TO authenticated
  USING (public.can_edit_letterhead(clinic_id, user_id, auth.uid()))
  WITH CHECK (public.can_edit_letterhead(clinic_id, user_id, auth.uid()));

DROP POLICY IF EXISTS "Letterheads are deleted by their administrators" ON public.document_letterheads;
CREATE POLICY "Letterheads are deleted by their administrators" ON public.document_letterheads
  FOR DELETE TO authenticated
  USING (public.can_edit_letterhead(clinic_id, user_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.touch_document_letterhead()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS document_letterheads_touch ON public.document_letterheads;
CREATE TRIGGER document_letterheads_touch
  BEFORE INSERT OR UPDATE ON public.document_letterheads
  FOR EACH ROW EXECUTE FUNCTION public.touch_document_letterhead();

-- Prescription letterhead of a doctor: the one of the clinic they own, else of
-- a clinic they practise in. Same information as the clinic's public page.
CREATE OR REPLACE FUNCTION public.doctor_letterhead(_doctor_id uuid)
RETURNS SETOF public.document_letterheads
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.*
  FROM public.document_letterheads l
  JOIN public.clinic_doctors cd ON cd.clinic_id = l.clinic_id
  WHERE l.kind = 'prescription'
    AND cd.doctor_id = _doctor_id
    AND cd.status = 'active'
  ORDER BY cd.is_owner DESC, cd.created_at ASC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.doctor_letterhead(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.doctor_letterhead(uuid) TO authenticated;
