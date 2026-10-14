-- É5 / 3.6 — Secretary (app_role 'assistant'): a doctor delegates their agenda,
-- availability and waiting queue. No access to the medical record: no policy
-- below touches patients, visits, prescriptions, files, lab or AI tables, and
-- the 'assistant' role is not used by any of their existing policies.

CREATE TABLE IF NOT EXISTS public.doctor_assistants (
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assistant_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Clinic memberships created for the queue, removed with the link.
  added_clinic_member_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (doctor_id, assistant_id),
  CHECK (doctor_id <> assistant_id)
);
CREATE INDEX IF NOT EXISTS idx_doctor_assistants_assistant ON public.doctor_assistants(assistant_id);
ALTER TABLE public.doctor_assistants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "assistants_read_own_links" ON public.doctor_assistants FOR SELECT TO authenticated
  USING (doctor_id = auth.uid() OR assistant_id = auth.uid());
-- Writes go through add_assistant_by_email / remove_assistant.

CREATE OR REPLACE FUNCTION public.is_assistant_of(_doctor_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_assistants
    WHERE doctor_id = _doctor_id AND assistant_id = _user_id
  );
$$;
REVOKE ALL ON FUNCTION public.is_assistant_of(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_assistant_of(uuid, uuid) TO authenticated;

-- ============ AGENDA ============
CREATE POLICY "assistant_views_doctor_appointments" ON public.appointments FOR SELECT TO authenticated
  USING (public.is_assistant_of(doctor_id, auth.uid()));
CREATE POLICY "assistant_updates_doctor_appointments" ON public.appointments FOR UPDATE TO authenticated
  USING (public.is_assistant_of(doctor_id, auth.uid()))
  WITH CHECK (public.is_assistant_of(doctor_id, auth.uid()));
-- Booking by phone, already confirmed (the public insert policy only allows
-- "pending"). Like the doctor, the secretary may overbook on purpose
-- (prevent_double_booking below).
CREATE POLICY "assistant_creates_doctor_appointments" ON public.appointments FOR INSERT TO authenticated
  WITH CHECK (public.is_assistant_of(doctor_id, auth.uid()));

CREATE POLICY "assistant_manages_availability" ON public.doctor_availability FOR ALL TO authenticated
  USING (public.is_assistant_of(doctor_id, auth.uid()))
  WITH CHECK (public.is_assistant_of(doctor_id, auth.uid()));
CREATE POLICY "assistant_manages_time_off" ON public.doctor_time_off FOR ALL TO authenticated
  USING (public.is_assistant_of(doctor_id, auth.uid()))
  WITH CHECK (public.is_assistant_of(doctor_id, auth.uid()));
CREATE POLICY "assistant_manages_reasons" ON public.consultation_reasons FOR ALL TO authenticated
  USING (public.is_assistant_of(doctor_id, auth.uid()))
  WITH CHECK (public.is_assistant_of(doctor_id, auth.uid()));

-- ============ DELEGATION ============
-- A doctor adds a secretary by the e-mail of an existing account. The account
-- gets the 'assistant' role and, for the waiting queue, 'staff' membership of
-- the clinics the doctor owns.
CREATE OR REPLACE FUNCTION public.add_assistant_by_email(_email text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _doctor uuid := auth.uid();
  _target uuid;
  _added uuid[] := '{}';
  _clinic record;
  _member uuid;
BEGIN
  IF _doctor IS NULL OR NOT public.has_role(_doctor, 'doctor') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1;
  IF _target IS NULL THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF _target = _doctor THEN RAISE EXCEPTION 'self'; END IF;
  -- A doctor or platform admin cannot be someone's secretary (it would widen their access).
  IF public.has_role(_target, 'doctor') OR public.has_role(_target, 'platform_admin') THEN
    RAISE EXCEPTION 'not_eligible';
  END IF;

  FOR _clinic IN SELECT id FROM public.clinics WHERE owner_id = _doctor LOOP
    IF NOT EXISTS (SELECT 1 FROM public.clinic_members WHERE clinic_id = _clinic.id AND user_id = _target) THEN
      INSERT INTO public.clinic_members (clinic_id, user_id, role)
      VALUES (_clinic.id, _target, 'staff') RETURNING id INTO _member;
      _added := _added || _member;
    END IF;
  END LOOP;

  INSERT INTO public.doctor_assistants (doctor_id, assistant_id, added_clinic_member_ids)
  VALUES (_doctor, _target, _added)
  ON CONFLICT (doctor_id, assistant_id) DO UPDATE
    SET added_clinic_member_ids = public.doctor_assistants.added_clinic_member_ids || EXCLUDED.added_clinic_member_ids;

  INSERT INTO public.user_roles (user_id, role) VALUES (_target, 'assistant')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_target, 'secretariat', 'Accès secrétariat',
          'Un médecin vous a confié la gestion de son agenda.', '/secretariat');
  RETURN _target;
END;
$$;
REVOKE ALL ON FUNCTION public.add_assistant_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_assistant_by_email(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_assistant(_assistant_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _link public.doctor_assistants;
BEGIN
  DELETE FROM public.doctor_assistants
  WHERE doctor_id = auth.uid() AND assistant_id = _assistant_id
  RETURNING * INTO _link;
  IF _link IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;

  DELETE FROM public.clinic_members WHERE id = ANY (_link.added_clinic_member_ids);
  IF NOT EXISTS (SELECT 1 FROM public.doctor_assistants WHERE assistant_id = _assistant_id) THEN
    DELETE FROM public.user_roles WHERE user_id = _assistant_id AND role = 'assistant';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_assistant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_assistant(uuid) TO authenticated;

-- Names of the doctors a secretary works for (and of a doctor's secretaries),
-- without opening the profiles table.
CREATE OR REPLACE FUNCTION public.my_secretariat_links()
RETURNS TABLE (doctor_id uuid, doctor_name text, assistant_id uuid, assistant_name text, assistant_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.doctor_id, pd.full_name, a.assistant_id, pa.full_name,
         CASE WHEN a.doctor_id = auth.uid() THEN u.email::text END
  FROM public.doctor_assistants a
  LEFT JOIN public.profiles pd ON pd.id = a.doctor_id
  LEFT JOIN public.profiles pa ON pa.id = a.assistant_id
  LEFT JOIN auth.users u ON u.id = a.assistant_id
  WHERE a.doctor_id = auth.uid() OR a.assistant_id = auth.uid()
  ORDER BY a.created_at;
$$;
REVOKE ALL ON FUNCTION public.my_secretariat_links() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_secretariat_links() TO authenticated;

-- ============ DOUBLE BOOKING ============
-- The doctor may overbook on purpose; the secretary acts for the doctor.
CREATE OR REPLACE FUNCTION public.prevent_double_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _end timestamptz;
BEGIN
  IF NEW.requested_at IS NULL OR NOT public.appointment_is_active(NEW.status) THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NOT NULL
     AND (auth.uid() = NEW.doctor_id OR public.is_assistant_of(NEW.doctor_id, auth.uid())) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.requested_at IS NOT DISTINCT FROM NEW.requested_at
     AND public.appointment_is_active(OLD.status) THEN
    RETURN NEW;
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
