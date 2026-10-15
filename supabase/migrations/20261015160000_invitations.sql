-- É5 / 3.7 — Invitations by e-mail. Who may invite whom (decided by the
-- product owner): platform admin → clinic admins, labs, pharmacists; clinic
-- admin → nurses and staff of the clinic; doctor → secretary. Checked by the
-- server (src/lib/invitations.functions.ts, rules in src/lib/invitation-rules.ts).

CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('clinic_admin', 'lab_technician', 'pharmacist', 'nurse', 'clinic_staff', 'assistant')),
  clinic_id uuid REFERENCES public.clinics(id) ON DELETE SET NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- sent: e-mail invitation for a new account; existing_account: role added to an existing account.
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'existing_account')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_invitations_invited_by ON public.invitations(invited_by, created_at DESC);
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invitations_read" ON public.invitations FOR SELECT TO authenticated
  USING (invited_by = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'));
-- Written by the server only (service role).

-- Account lookup by e-mail for the server only: never callable from a browser.
CREATE OR REPLACE FUNCTION public.user_id_by_email(_email text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.user_id_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_id_by_email(text) TO service_role;
