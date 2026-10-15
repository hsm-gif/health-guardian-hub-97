-- É10 — Notifications created in SQL get a translation key too (see
-- 20261016090000_notification_keys.sql and src/i18n/notifications.ts). Each
-- function below is its latest definition, unchanged except for the
-- title_key / body_key / params columns of its notification; the French
-- title and body stay the same as before, as fallback.
--
-- Also closes notify_user(): any signed-in account could notify anyone. Its
-- only callers (social groups) now notify from the server.

REVOKE EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text, text) FROM authenticated;

-- ============ Social groups: post awaiting approval ============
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
      INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key, params)
      SELECT m.user_id, 'group_post_pending',
             'Publication à approuver',
             'Une publication attend votre approbation',
             '/social/groups/' || g.slug || '?tab=moderation',
             'notif_group_post_pending_title', 'notif_group_post_pending_body',
             jsonb_build_object('group', g.name)
      FROM public.social_group_members m
      JOIN public.social_groups g ON g.id = NEW.group_id
      WHERE m.group_id = NEW.group_id
        AND m.status = 'active'
        AND m.role IN ('admin','moderator');
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- ============ Social groups: invitation ============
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
    INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key, params)
    VALUES (
      NEW.invited_user_id,
      'group_invite',
      'Invitation à un groupe',
      COALESCE(iname,'Un membre') || ' vous invite à rejoindre « ' || gname || ' »',
      '/social/groups/' || gslug,
      'notif_group_invite_title', 'notif_group_invite_body',
      jsonb_build_object(
        'inviter', COALESCE(to_jsonb(iname), jsonb_build_object('$t', 'notif_member_generic')),
        'group', gname)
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

-- ============ Clinic task assigned ============
CREATE OR REPLACE FUNCTION public.notify_clinic_task_assignee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to IS NULL OR NEW.assigned_to = COALESCE(auth.uid(), NEW.created_by) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
    RETURN NEW;
  END IF;
  -- The description, typed by a person, stays the body as is (no body_key).
  INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, params)
  VALUES (
    NEW.assigned_to,
    'task',
    'Nouvelle tâche : ' || NEW.title,
    NEW.description,
    '/clinic/manage?tab=tasks',
    'notif_task_title',
    jsonb_build_object('task', NEW.title)
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_clinic_task_assignee() FROM PUBLIC, anon, authenticated;

-- ============ Secretary added by a doctor ============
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

  INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key)
  VALUES (_target, 'secretariat', 'Accès secrétariat',
          'Un médecin vous a confié la gestion de son agenda.', '/secretariat',
          'notif_secretariat_title', 'notif_secretariat_body');
  RETURN _target;
END;
$$;
REVOKE ALL ON FUNCTION public.add_assistant_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_assistant_by_email(text) TO authenticated;

-- ============ Record shared with a colleague ============
CREATE OR REPLACE FUNCTION public.share_patient_record(_patient_id uuid, _email text, _expires_at timestamptz DEFAULT NULL, _note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _doctor uuid := auth.uid();
  _target uuid;
  _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.patients WHERE id = _patient_id AND doctor_id = _doctor) THEN
    RAISE EXCEPTION 'not_treating_doctor';
  END IF;
  SELECT id INTO _target FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1;
  IF _target IS NULL THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF _target = _doctor THEN RAISE EXCEPTION 'self'; END IF;
  IF NOT public.has_role(_target, 'doctor') THEN RAISE EXCEPTION 'not_a_doctor'; END IF;
  IF _expires_at IS NOT NULL AND _expires_at <= now() THEN RAISE EXCEPTION 'expiry_in_past'; END IF;

  INSERT INTO public.patient_record_shares (patient_id, shared_with, granted_by, expires_at, note)
  VALUES (_patient_id, _target, _doctor, _expires_at, NULLIF(trim(_note), ''))
  ON CONFLICT (patient_id, shared_with) WHERE revoked_at IS NULL
  DO UPDATE SET expires_at = EXCLUDED.expires_at, note = EXCLUDED.note
  RETURNING id INTO _id;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, action, resource_type, resource_id, after)
  VALUES (_patient_id, _doctor, 'record_shared', 'patient_record_share', _id::text,
          jsonb_build_object('shared_with', _target, 'expires_at', _expires_at));
  INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key)
  VALUES (_target, 'record_share', 'Dossier partagé avec vous',
          'Un confrère vous a partagé un dossier patient en lecture seule.', '/patients/shared',
          'notif_record_share_title', 'notif_record_share_body');
  RETURN _id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.share_patient_record(uuid, text, timestamptz, text) TO authenticated;

-- ============ Prescription dispensed by a pharmacist ============
CREATE OR REPLACE FUNCTION public.pharmacist_dispense(_token text, _prescription_ids uuid[], _status text, _note text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _scan public.prescriptions;
  _n integer;
BEGIN
  IF NOT public.is_verified_pharmacist(auth.uid()) THEN RAISE EXCEPTION 'not_verified_pharmacist'; END IF;
  IF _status NOT IN ('dispensed', 'partial') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  SELECT * INTO _scan FROM public.prescriptions WHERE qr_token = _token AND signed_at IS NOT NULL;
  IF _scan.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;

  -- Only lines of the scanned ordonnance, signed and not revoked.
  INSERT INTO public.prescription_dispensations (prescription_id, pharmacist_id, status, note)
  SELECT p.id, auth.uid(), _status, NULLIF(trim(_note), '')
  FROM public.prescriptions p
  WHERE p.id = ANY (_prescription_ids)
    AND p.signed_at IS NOT NULL AND p.revoked_at IS NULL
    AND (p.id = _scan.id
         OR (_scan.visit_id IS NOT NULL AND p.visit_id = _scan.visit_id
             AND p.doctor_id = _scan.doctor_id AND p.patient_id = _scan.patient_id));
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 0 THEN RAISE EXCEPTION 'nothing_to_dispense'; END IF;

  INSERT INTO public.medical_audit_log (patient_id, actor_id, actor_role, action, resource_type, resource_id, after)
  VALUES (_scan.patient_id, auth.uid(), 'pharmacist', 'prescription_dispensed', 'prescription', _scan.id::text,
          jsonb_build_object('status', _status, 'lines', _n));
  INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key)
  VALUES (_scan.doctor_id, 'prescription', 'Ordonnance délivrée',
          CASE WHEN _status = 'partial' THEN 'Une ordonnance a été partiellement délivrée en pharmacie.'
               ELSE 'Une ordonnance a été délivrée en pharmacie.' END,
          '/patients/' || _scan.patient_id::text,
          'notif_dispensed_title',
          CASE WHEN _status = 'partial' THEN 'notif_dispensed_partial_body' ELSE 'notif_dispensed_body' END);
  RETURN _n;
END;
$$;

-- ============ Vaccination reminders (pg_cron, 7 am) ============
CREATE OR REPLACE FUNCTION public.send_vaccination_reminders(_today date DEFAULT current_date)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _count integer := 0;
  r record;
  _vaccine jsonb;
BEGIN
  FOR r IN
    SELECT p.id AS patient_id, p.doctor_id, p.user_id, p.full_name, c.code, c.name_fr, c.name_ar, c.name_en,
           (p.date_of_birth + make_interval(months => c.age_months))::date AS due_on
    FROM public.patients p
    JOIN public.vaccine_calendar c ON c.repeat_months IS NULL
    WHERE p.date_of_birth IS NOT NULL
      AND (p.date_of_birth + make_interval(months => c.age_months))::date
          BETWEEN _today - 30 AND _today + 7
      AND NOT EXISTS (SELECT 1 FROM public.vaccinations v WHERE v.patient_id = p.id AND v.calendar_code = c.code)
      AND NOT EXISTS (SELECT 1 FROM public.vaccination_reminders x WHERE x.patient_id = p.id AND x.calendar_code = c.code)
  LOOP
    -- The vaccine name in the reader's language: {"$lang": {fr, ar, en}}.
    _vaccine := jsonb_build_object('$lang',
      jsonb_build_object('fr', r.name_fr, 'ar', r.name_ar, 'en', r.name_en));
    INSERT INTO public.vaccination_reminders (patient_id, calendar_code) VALUES (r.patient_id, r.code);
    INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key, params)
    VALUES (r.doctor_id, 'vaccination', 'Vaccination à prévoir',
            r.full_name || ' : ' || r.name_fr || ' (prévu le ' || to_char(r.due_on, 'DD/MM/YYYY') || ')',
            '/patients/' || r.patient_id || '?tab=vaccinations',
            'notif_vaccine_due_title', 'notif_vaccine_due_doctor_body',
            jsonb_build_object('patient', r.full_name, 'vaccine', _vaccine, 'date', r.due_on::text));
    IF r.user_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, kind, title, body, link, title_key, body_key, params)
      VALUES (r.user_id, 'vaccination', 'Vaccination à prévoir',
              r.name_fr || ' (prévu le ' || to_char(r.due_on, 'DD/MM/YYYY') || ')', '/patient/vaccinations',
              'notif_vaccine_due_title', 'notif_vaccine_due_patient_body',
              jsonb_build_object('vaccine', _vaccine, 'date', r.due_on::text));
    END IF;
    _count := _count + 1;
  END LOOP;
  RETURN _count;
END;
$$;
REVOKE ALL ON FUNCTION public.send_vaccination_reminders(date) FROM PUBLIC, anon, authenticated;
