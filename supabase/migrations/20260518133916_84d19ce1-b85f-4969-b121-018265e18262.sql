CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, read_at NULLS FIRST, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User reads own notifications" ON public.notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "User updates own notifications" ON public.notifications FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "User deletes own notifications" ON public.notifications FOR DELETE USING (user_id = auth.uid());
CREATE POLICY "Authenticated can insert notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);

CREATE TABLE public.clinic_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  assigned_to uuid,
  created_by uuid NOT NULL,
  patient_id uuid,
  title text NOT NULL,
  description text,
  type text NOT NULL DEFAULT 'other',
  priority text NOT NULL DEFAULT 'normal',
  due_at timestamptz,
  status text NOT NULL DEFAULT 'pending',
  recurrence text NOT NULL DEFAULT 'none',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_clinic_tasks_clinic ON public.clinic_tasks(clinic_id, status, due_at);
CREATE INDEX idx_clinic_tasks_assignee ON public.clinic_tasks(assigned_to, status);
ALTER TABLE public.clinic_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic staff view tasks" ON public.clinic_tasks FOR SELECT
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]) OR assigned_to = auth.uid());
CREATE POLICY "Clinic staff manage tasks" ON public.clinic_tasks FOR ALL
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]))
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE TRIGGER trg_clinic_tasks_updated BEFORE UPDATE ON public.clinic_tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.clinic_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'consultation',
  capacity integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.clinic_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic staff view rooms" ON public.clinic_rooms FOR SELECT
  USING (active OR clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE POLICY "Clinic managers manage rooms" ON public.clinic_rooms FOR ALL
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]))
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));
CREATE TRIGGER trg_clinic_rooms_updated BEFORE UPDATE ON public.clinic_rooms FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.room_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  room_id uuid NOT NULL REFERENCES public.clinic_rooms(id) ON DELETE CASCADE,
  doctor_id uuid,
  patient_id uuid,
  patient_name text,
  purpose text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'booked',
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_room_bookings_room_time ON public.room_bookings(room_id, starts_at);
ALTER TABLE public.room_bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic staff view bookings" ON public.room_bookings FOR SELECT
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE POLICY "Clinic staff manage bookings" ON public.room_bookings FOR ALL
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]))
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE TRIGGER trg_room_bookings_updated BEFORE UPDATE ON public.room_bookings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.clinic_sms_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  billing_mode text NOT NULL DEFAULT 'per_message',
  monthly_quota integer NOT NULL DEFAULT 0,
  used_this_month integer NOT NULL DEFAULT 0,
  unit_cost numeric NOT NULL DEFAULT 8,
  currency text NOT NULL DEFAULT 'DZD',
  sender_name text,
  notes text,
  requested_by uuid,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.clinic_sms_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic members view sms settings" ON public.clinic_sms_settings FOR SELECT
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]) OR has_role(auth.uid(), 'clinic_admin'::app_role));
CREATE POLICY "Clinic managers request sms" ON public.clinic_sms_settings FOR INSERT
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));
CREATE POLICY "Platform admin updates sms settings" ON public.clinic_sms_settings FOR UPDATE
  USING (has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'::app_role));
CREATE TRIGGER trg_sms_settings_updated BEFORE UPDATE ON public.clinic_sms_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sms_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  kind text NOT NULL,
  body text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic members view templates" ON public.sms_templates FOR SELECT
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE POLICY "Clinic managers manage templates" ON public.sms_templates FOR ALL
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]))
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));
CREATE TRIGGER trg_sms_templates_updated BEFORE UPDATE ON public.sms_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.sms_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  to_phone text NOT NULL,
  to_name text,
  body text NOT NULL,
  kind text NOT NULL DEFAULT 'custom',
  related_type text,
  related_id uuid,
  status text NOT NULL DEFAULT 'queued',
  cost_estimate numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  error text,
  sent_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sms_messages_clinic ON public.sms_messages(clinic_id, created_at DESC);
ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic members view sms" ON public.sms_messages FOR SELECT
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));
CREATE POLICY "Clinic managers insert sms" ON public.sms_messages FOR INSERT
  WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]) AND created_by = auth.uid());
CREATE POLICY "Clinic managers update sms" ON public.sms_messages FOR UPDATE
  USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager']::clinic_member_role[]));