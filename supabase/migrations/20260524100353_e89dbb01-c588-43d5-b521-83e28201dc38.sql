
-- Extend teleconsultations
ALTER TABLE public.teleconsultations
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS share_token text,
  ADD COLUMN IF NOT EXISTS patient_email text,
  ADD COLUMN IF NOT EXISTS reminder_sent_24h boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reminder_sent_15m boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS waiting_room_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS teleconsultations_share_token_key
  ON public.teleconsultations(share_token) WHERE share_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_teleconsultations_scheduled
  ON public.teleconsultations(scheduled_at) WHERE status = 'scheduled';

-- Update status check to include 'scheduled'
ALTER TABLE public.teleconsultations DROP CONSTRAINT IF EXISTS teleconsultations_status_check;
ALTER TABLE public.teleconsultations ADD CONSTRAINT teleconsultations_status_check
  CHECK (status = ANY (ARRAY['pending','scheduled','live','ended','cancelled']));

-- Participants (lobby / admission)
CREATE TABLE IF NOT EXISTS public.teleconsultation_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id uuid NOT NULL REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'patient' CHECK (role IN ('patient','doctor','guest')),
  admitted boolean NOT NULL DEFAULT false,
  requested_at timestamptz NOT NULL DEFAULT now(),
  admitted_at timestamptz,
  UNIQUE (teleconsultation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tc_participants_tc ON public.teleconsultation_participants(teleconsultation_id);

ALTER TABLE public.teleconsultation_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participant can view own row"
  ON public.teleconsultation_participants FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Doctor can view participants of own teleconsultations"
  ON public.teleconsultation_participants FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
  ));

CREATE POLICY "User can request to join"
  ON public.teleconsultation_participants FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Doctor can admit"
  ON public.teleconsultation_participants FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
  ));

-- Helper: find user id by email (security definer to read auth.users)
CREATE OR REPLACE FUNCTION public.find_user_id_by_email(_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(_email) LIMIT 1;
$$;
