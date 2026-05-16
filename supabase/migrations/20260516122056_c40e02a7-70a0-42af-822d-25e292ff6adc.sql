CREATE TABLE public.waiting_room_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  ticket_number integer NOT NULL,
  patient_name text NOT NULL,
  patient_phone text,
  appointment_id uuid,
  status text NOT NULL DEFAULT 'waiting',
  priority integer NOT NULL DEFAULT 0,
  notes text,
  called_at timestamptz,
  served_at timestamptz,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ticket_date date NOT NULL GENERATED ALWAYS AS ((created_at AT TIME ZONE 'UTC')::date) STORED
);
CREATE INDEX idx_wrq_clinic_status ON public.waiting_room_queue(clinic_id, status);
CREATE UNIQUE INDEX idx_wrq_clinic_ticket_day ON public.waiting_room_queue(clinic_id, ticket_date, ticket_number);

ALTER TABLE public.waiting_room_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view active queue"
  ON public.waiting_room_queue FOR SELECT
  USING (status IN ('waiting','called','serving') OR public.is_clinic_member(clinic_id, auth.uid()));

CREATE POLICY "Clinic staff manage queue"
  ON public.waiting_room_queue FOR ALL
  TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin','admin','manager','staff']::clinic_member_role[]));

CREATE TRIGGER trg_wrq_updated_at
  BEFORE UPDATE ON public.waiting_room_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER PUBLICATION supabase_realtime ADD TABLE public.waiting_room_queue;

CREATE TABLE public.platform_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  media_url text NOT NULL,
  media_type text NOT NULL DEFAULT 'image',
  link_url text,
  active boolean NOT NULL DEFAULT true,
  weight integer NOT NULL DEFAULT 1,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_ads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view active ads"
  ON public.platform_ads FOR SELECT
  USING (
    active = true
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now())
  );

CREATE POLICY "Platform admins manage ads"
  ON public.platform_ads FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'clinic_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE TRIGGER trg_platform_ads_updated_at
  BEFORE UPDATE ON public.platform_ads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();