
-- =====================================================
-- CHANTIER 1: Rappels SMS (J-1, H-2)
-- =====================================================

CREATE TABLE public.appointment_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('day_before','hour_before','custom')),
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','cancelled')),
  sms_message_id uuid REFERENCES public.sms_messages(id) ON DELETE SET NULL,
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(appointment_id, kind)
);

CREATE INDEX idx_appointment_reminders_due
  ON public.appointment_reminders (status, scheduled_at)
  WHERE status = 'pending';

ALTER TABLE public.appointment_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patients see their own reminders"
  ON public.appointment_reminders FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.id = appointment_id AND a.patient_id = auth.uid()
  ));

CREATE POLICY "Doctors see reminders of their appointments"
  ON public.appointment_reminders FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.id = appointment_id AND a.doctor_id = auth.uid()
  ));

CREATE POLICY "Platform admin manages all reminders"
  ON public.appointment_reminders FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_appointment_reminders_updated_at
  BEFORE UPDATE ON public.appointment_reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Function: (re)schedule reminders for an appointment
CREATE OR REPLACE FUNCTION public.schedule_appointment_reminders()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  appt_time timestamptz;
  day_before_at timestamptz;
  hour_before_at timestamptz;
BEGIN
  appt_time := NEW.requested_at;

  -- If cancelled or completed, cancel pending reminders
  IF NEW.status IN ('cancelled','rejected','completed','no_show') THEN
    UPDATE public.appointment_reminders
      SET status = 'cancelled', updated_at = now()
      WHERE appointment_id = NEW.id AND status = 'pending';
    RETURN NEW;
  END IF;

  -- Only schedule when confirmed or pending and date is in the future
  IF appt_time IS NULL OR appt_time <= now() THEN
    RETURN NEW;
  END IF;

  -- Compute schedule times: J-1 at 09:00 local-ish (UTC for now), H-2 before appt
  day_before_at := date_trunc('day', appt_time - interval '1 day') + interval '9 hours';
  IF day_before_at <= now() THEN
    day_before_at := now() + interval '1 minute';
  END IF;
  hour_before_at := appt_time - interval '2 hours';

  -- Upsert day_before
  IF day_before_at < appt_time THEN
    INSERT INTO public.appointment_reminders (appointment_id, kind, scheduled_at, status)
    VALUES (NEW.id, 'day_before', day_before_at, 'pending')
    ON CONFLICT (appointment_id, kind) DO UPDATE
      SET scheduled_at = EXCLUDED.scheduled_at,
          status = CASE WHEN appointment_reminders.status = 'pending' THEN 'pending' ELSE EXCLUDED.status END,
          updated_at = now()
      WHERE appointment_reminders.status IN ('pending','cancelled');
  END IF;

  -- Upsert hour_before
  IF hour_before_at > now() THEN
    INSERT INTO public.appointment_reminders (appointment_id, kind, scheduled_at, status)
    VALUES (NEW.id, 'hour_before', hour_before_at, 'pending')
    ON CONFLICT (appointment_id, kind) DO UPDATE
      SET scheduled_at = EXCLUDED.scheduled_at,
          status = CASE WHEN appointment_reminders.status = 'pending' THEN 'pending' ELSE EXCLUDED.status END,
          updated_at = now()
      WHERE appointment_reminders.status IN ('pending','cancelled');
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_appointments_schedule_reminders
  AFTER INSERT OR UPDATE OF status, requested_at ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.schedule_appointment_reminders();

-- =====================================================
-- CHANTIER 2: Téléconsultation auto-créée pour RDV en visio
-- =====================================================

CREATE OR REPLACE FUNCTION public.auto_create_teleconsultation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.service_type = 'teleconsultation'
     AND NOT EXISTS (SELECT 1 FROM public.teleconsultations WHERE appointment_id = NEW.id) THEN
    INSERT INTO public.teleconsultations (doctor_id, appointment_id, patient_id, patient_name, room_name, status)
    VALUES (NEW.doctor_id, NEW.id, NEW.patient_id, NEW.patient_name, 'tc-' || gen_random_uuid()::text, 'pending');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_appointments_auto_teleconsult
  AFTER INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.auto_create_teleconsultation();

-- =====================================================
-- CHANTIER 4: Waitlist intelligente
-- =====================================================

CREATE TABLE public.waitlist_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL,
  patient_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  patient_email text,
  reason text,
  disease_id uuid REFERENCES public.diseases(id) ON DELETE SET NULL,
  preferred_slots jsonb NOT NULL DEFAULT '{}'::jsonb, -- {days: ['mon','tue'], from: '08:00', to: '18:00'}
  earliest_date date,
  latest_date date,
  priority_score int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','notified','booked','expired','cancelled')),
  notified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_waitlist_active ON public.waitlist_entries (doctor_id, status, priority_score DESC);

ALTER TABLE public.waitlist_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patients manage their own waitlist"
  ON public.waitlist_entries FOR ALL TO authenticated
  USING (patient_id = auth.uid())
  WITH CHECK (patient_id = auth.uid());

CREATE POLICY "Doctors see their waitlist"
  ON public.waitlist_entries FOR SELECT TO authenticated
  USING (doctor_id = auth.uid());

CREATE POLICY "Doctors update their waitlist"
  ON public.waitlist_entries FOR UPDATE TO authenticated
  USING (doctor_id = auth.uid())
  WITH CHECK (doctor_id = auth.uid());

CREATE POLICY "Platform admin manages all waitlist"
  ON public.waitlist_entries FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_waitlist_entries_updated_at
  BEFORE UPDATE ON public.waitlist_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Waitlist offers (magic-link tokens for freed slots)
CREATE TABLE public.waitlist_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  waitlist_entry_id uuid NOT NULL REFERENCES public.waitlist_entries(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL,
  freed_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  slot_at timestamptz NOT NULL,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','accepted','expired','cancelled')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  accepted_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  sms_message_id uuid REFERENCES public.sms_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_waitlist_offers_active ON public.waitlist_offers (status, expires_at);

ALTER TABLE public.waitlist_offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patient sees own offers"
  ON public.waitlist_offers FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.waitlist_entries w
    WHERE w.id = waitlist_entry_id AND w.patient_id = auth.uid()
  ));

CREATE POLICY "Doctors see offers they generated"
  ON public.waitlist_offers FOR SELECT TO authenticated
  USING (doctor_id = auth.uid());

CREATE POLICY "Platform admin all offers"
  ON public.waitlist_offers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

-- Priority score computation
CREATE OR REPLACE FUNCTION public.compute_waitlist_priority(_entry_id uuid)
RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  age_days int;
  flexibility int;
  honored_count int;
  noshow_count int;
  score int := 0;
  rec public.waitlist_entries%ROWTYPE;
BEGIN
  SELECT * INTO rec FROM public.waitlist_entries WHERE id = _entry_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Age in queue: 1pt/day capped 30
  age_days := LEAST(30, GREATEST(0, EXTRACT(DAY FROM (now() - rec.created_at))::int));
  score := score + age_days;

  -- Flexibility (more allowed days → higher)
  flexibility := LEAST(15, COALESCE(jsonb_array_length(rec.preferred_slots->'days'), 7) * 2);
  score := score + flexibility;

  -- Past behavior
  IF rec.patient_id IS NOT NULL THEN
    SELECT COUNT(*) INTO honored_count
      FROM public.appointments
      WHERE patient_id = rec.patient_id AND status = 'completed';
    score := score + LEAST(15, honored_count * 3);

    SELECT COUNT(*) INTO noshow_count
      FROM public.appointments
      WHERE patient_id = rec.patient_id AND status = 'no_show';
    score := score - noshow_count * 5;
  END IF;

  RETURN GREATEST(0, score);
END;
$$;

-- Trigger to recompute score on insert/update of waitlist
CREATE OR REPLACE FUNCTION public.set_waitlist_priority()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.priority_score := public.compute_waitlist_priority(NEW.id);
  RETURN NEW;
END;
$$;

-- Apply after insert so id exists; for update we use BEFORE
CREATE OR REPLACE FUNCTION public.recompute_waitlist_priority_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.waitlist_entries
    SET priority_score = public.compute_waitlist_priority(NEW.id)
    WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_waitlist_priority_after_insert
  AFTER INSERT ON public.waitlist_entries
  FOR EACH ROW EXECUTE FUNCTION public.recompute_waitlist_priority_after_insert();

-- Promote waitlist when appointment cancelled
CREATE OR REPLACE FUNCTION public.promote_waitlist_on_cancel()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  candidate record;
  offer_count int := 0;
BEGIN
  IF NEW.status NOT IN ('cancelled','no_show') OR OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;

  FOR candidate IN
    SELECT w.id, w.patient_phone, w.patient_name, w.doctor_id
    FROM public.waitlist_entries w
    WHERE w.doctor_id = NEW.doctor_id
      AND w.status = 'waiting'
      AND (w.earliest_date IS NULL OR NEW.requested_at::date >= w.earliest_date)
      AND (w.latest_date IS NULL OR NEW.requested_at::date <= w.latest_date)
    ORDER BY w.priority_score DESC, w.created_at ASC
    LIMIT 3
  LOOP
    INSERT INTO public.waitlist_offers (waitlist_entry_id, doctor_id, freed_appointment_id, slot_at)
    VALUES (candidate.id, candidate.doctor_id, NEW.id, NEW.requested_at);

    UPDATE public.waitlist_entries
      SET status = 'notified', notified_at = now(), expires_at = now() + interval '30 minutes'
      WHERE id = candidate.id;

    offer_count := offer_count + 1;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_appointments_promote_waitlist
  AFTER UPDATE OF status ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.promote_waitlist_on_cancel();

-- =====================================================
-- pg_cron setup
-- =====================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Schedule SMS reminders dispatch every 5 min
SELECT cron.schedule(
  'dispatch-sms-reminders',
  '*/5 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://project--fd34352a-1199-443d-af26-c47f8e6f18e3.lovable.app/api/public/hooks/sms-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9od3ZmYmlvbmF4and3Y2Nnc2xrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0MjQ1NTQsImV4cCI6MjA5NDAwMDU1NH0.1gwz6NelKuHOL2-edLgKv-h0-JemYreHBWzJC9SONxo"}'::jsonb,
    body := '{}'::jsonb
  ) as request_id;
  $cron$
);

-- Schedule waitlist offer expiry every 5 min
SELECT cron.schedule(
  'expire-waitlist-offers',
  '*/5 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://project--fd34352a-1199-443d-af26-c47f8e6f18e3.lovable.app/api/public/hooks/waitlist-expire',
    headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9od3ZmYmlvbmF4and3Y2Nnc2xrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0MjQ1NTQsImV4cCI6MjA5NDAwMDU1NH0.1gwz6NelKuHOL2-edLgKv-h0-JemYreHBWzJC9SONxo"}'::jsonb,
    body := '{}'::jsonb
  ) as request_id;
  $cron$
);
