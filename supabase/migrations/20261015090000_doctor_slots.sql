-- É5 / 3.2 — Real-time slots and consultation reasons.
-- doctor_availability (weekly hours), doctor_time_off and consultation_reasons
-- are set by the doctor. booked_slots mirrors the taken times (appointments and
-- pending waitlist offers) without any patient data, so visitors can read it and
-- follow it through Supabase Realtime. Free slots are computed by
-- src/lib/slots.ts. Times are stored in UTC; Algeria is UTC+1 all year.

-- ============ WEEKLY AVAILABILITY ============
CREATE TABLE IF NOT EXISTS public.doctor_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0 = Sunday (JS getDay)
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 5 AND 240),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_doctor_availability_doctor ON public.doctor_availability(doctor_id);
ALTER TABLE public.doctor_availability ENABLE ROW LEVEL SECURITY;
CREATE POLICY "availability_public_read" ON public.doctor_availability FOR SELECT TO anon, authenticated USING (active);
CREATE POLICY "availability_doctor_manage" ON public.doctor_availability FOR ALL TO authenticated
  USING (doctor_id = auth.uid()) WITH CHECK (doctor_id = auth.uid());

-- ============ TIME OFF ============
CREATE TABLE IF NOT EXISTS public.doctor_time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_doctor_time_off_doctor ON public.doctor_time_off(doctor_id, ends_at);
ALTER TABLE public.doctor_time_off ENABLE ROW LEVEL SECURITY;
CREATE POLICY "time_off_doctor_manage" ON public.doctor_time_off FOR ALL TO authenticated
  USING (doctor_id = auth.uid()) WITH CHECK (doctor_id = auth.uid());

-- ============ CONSULTATION REASONS ============
CREATE TABLE IF NOT EXISTS public.consultation_reasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL,
  label_ar text,
  duration_minutes integer NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 240),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consultation_reasons_doctor ON public.consultation_reasons(doctor_id);
ALTER TABLE public.consultation_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reasons_public_read" ON public.consultation_reasons FOR SELECT TO anon, authenticated USING (active);
CREATE POLICY "reasons_doctor_manage" ON public.consultation_reasons FOR ALL TO authenticated
  USING (doctor_id = auth.uid()) WITH CHECK (doctor_id = auth.uid());

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS consultation_reason_id uuid REFERENCES public.consultation_reasons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 5 AND 240);

-- ============ BOOKED SLOTS (public mirror, no patient data) ============
CREATE TABLE IF NOT EXISTS public.booked_slots (
  source_id uuid PRIMARY KEY, -- appointments.id or waitlist_offers.id
  source text NOT NULL CHECK (source IN ('appointment', 'waitlist_offer')),
  doctor_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_booked_slots_doctor ON public.booked_slots(doctor_id, starts_at);
ALTER TABLE public.booked_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "booked_slots_public_read" ON public.booked_slots FOR SELECT TO anon, authenticated USING (true);
ALTER TABLE public.booked_slots REPLICA IDENTITY FULL;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.booked_slots;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.appointment_is_active(_status text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _status NOT IN ('cancelled', 'rejected', 'no_show');
$$;

CREATE OR REPLACE FUNCTION public.sync_booked_slot_from_appointment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.booked_slots WHERE source_id = OLD.id;
    RETURN OLD;
  END IF;
  IF NEW.requested_at IS NULL OR NOT public.appointment_is_active(NEW.status) THEN
    DELETE FROM public.booked_slots WHERE source_id = NEW.id;
  ELSE
    INSERT INTO public.booked_slots (source_id, source, doctor_id, starts_at, ends_at)
    VALUES (NEW.id, 'appointment', NEW.doctor_id, NEW.requested_at,
            NEW.requested_at + make_interval(mins => COALESCE(NEW.duration_minutes, 30)))
    ON CONFLICT (source_id) DO UPDATE
      SET doctor_id = EXCLUDED.doctor_id, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_appointments_booked_slot ON public.appointments;
CREATE TRIGGER trg_appointments_booked_slot
  AFTER INSERT OR UPDATE OR DELETE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.sync_booked_slot_from_appointment();

-- A slot offered to the waitlist stays held while the offer is pending.
CREATE OR REPLACE FUNCTION public.sync_booked_slot_from_offer()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.booked_slots WHERE source_id = OLD.id;
    RETURN OLD;
  END IF;
  IF NEW.status = 'sent' AND NEW.slot_at IS NOT NULL THEN
    INSERT INTO public.booked_slots (source_id, source, doctor_id, starts_at, ends_at)
    VALUES (NEW.id, 'waitlist_offer', NEW.doctor_id, NEW.slot_at, NEW.slot_at + interval '30 minutes')
    ON CONFLICT (source_id) DO UPDATE SET starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at;
  ELSE
    DELETE FROM public.booked_slots WHERE source_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_waitlist_offers_booked_slot ON public.waitlist_offers;
CREATE TRIGGER trg_waitlist_offers_booked_slot
  AFTER INSERT OR UPDATE OR DELETE ON public.waitlist_offers
  FOR EACH ROW EXECUTE FUNCTION public.sync_booked_slot_from_offer();

-- No double booking from the public or patients. The doctor (and staff acting
-- as the doctor) may still overbook on purpose. Concurrent bookings of the same
-- doctor are serialised with an advisory lock.
CREATE OR REPLACE FUNCTION public.prevent_double_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _end timestamptz;
BEGIN
  IF NEW.requested_at IS NULL OR NOT public.appointment_is_active(NEW.status) THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.doctor_id THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.requested_at IS NOT DISTINCT FROM NEW.requested_at
     AND public.appointment_is_active(OLD.status) THEN
    RETURN NEW; -- status change on a slot it already holds
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('booking:' || NEW.doctor_id::text));
  _end := NEW.requested_at + make_interval(mins => COALESCE(NEW.duration_minutes, 30));
  IF EXISTS (
    SELECT 1 FROM public.booked_slots b
    WHERE b.doctor_id = NEW.doctor_id
      AND b.source_id <> NEW.id
      AND b.starts_at < _end
      AND b.ends_at > NEW.requested_at
  ) THEN
    RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_appointments_prevent_double_booking ON public.appointments;
CREATE TRIGGER trg_appointments_prevent_double_booking
  BEFORE INSERT OR UPDATE OF requested_at, status, duration_minutes ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_double_booking();

-- Backfill: future active appointments and pending offers.
INSERT INTO public.booked_slots (source_id, source, doctor_id, starts_at, ends_at)
SELECT a.id, 'appointment', a.doctor_id, a.requested_at,
       a.requested_at + make_interval(mins => COALESCE(a.duration_minutes, 30))
FROM public.appointments a
WHERE a.requested_at > now() - interval '1 day' AND public.appointment_is_active(a.status)
ON CONFLICT (source_id) DO NOTHING;

INSERT INTO public.booked_slots (source_id, source, doctor_id, starts_at, ends_at)
SELECT o.id, 'waitlist_offer', o.doctor_id, o.slot_at, o.slot_at + interval '30 minutes'
FROM public.waitlist_offers o
WHERE o.status = 'sent' AND o.slot_at > now()
ON CONFLICT (source_id) DO NOTHING;
