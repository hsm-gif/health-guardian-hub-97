
CREATE TABLE IF NOT EXISTS public.teleconsultation_guest_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id uuid NOT NULL REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  guest_name text NOT NULL,
  guest_role text NOT NULL DEFAULT 'family' CHECK (guest_role IN ('family','translator','second_opinion','other')),
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tc_guest_invites_tc ON public.teleconsultation_guest_invites(teleconsultation_id);
CREATE INDEX IF NOT EXISTS idx_tc_guest_invites_token ON public.teleconsultation_guest_invites(token);

ALTER TABLE public.teleconsultation_guest_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctor manages own TC guest invites"
ON public.teleconsultation_guest_invites
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_guest_invites.teleconsultation_id
      AND t.doctor_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_guest_invites.teleconsultation_id
      AND t.doctor_id = auth.uid()
  )
);
