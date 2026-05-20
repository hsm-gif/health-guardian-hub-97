
-- Chantier A
CREATE TYPE public.clinic_resource_kind AS ENUM ('room', 'equipment');

CREATE TABLE public.clinic_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  kind public.clinic_resource_kind NOT NULL,
  name text NOT NULL,
  code text,
  capacity int NOT NULL DEFAULT 1,
  color text,
  active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_clinic_resources_clinic ON public.clinic_resources(clinic_id) WHERE active = true;
ALTER TABLE public.clinic_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view resources" ON public.clinic_resources
  FOR SELECT USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE POLICY "Managers manage resources" ON public.clinic_resources
  FOR ALL USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role))
  WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE TRIGGER trg_clinic_resources_updated BEFORE UPDATE ON public.clinic_resources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE public.resource_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES public.clinic_resources(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE CASCADE,
  doctor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  purpose text,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT resource_bookings_time_check CHECK (ends_at > starts_at),
  CONSTRAINT resource_bookings_no_overlap EXCLUDE USING gist (
    resource_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
);
CREATE INDEX idx_resource_bookings_clinic ON public.resource_bookings(clinic_id, starts_at);
CREATE INDEX idx_resource_bookings_appt ON public.resource_bookings(appointment_id);
ALTER TABLE public.resource_bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view bookings" ON public.resource_bookings
  FOR SELECT USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE POLICY "Staff manage bookings" ON public.resource_bookings
  FOR ALL USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role))
  WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE TRIGGER trg_resource_bookings_updated BEFORE UPDATE ON public.resource_bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Chantier B
CREATE TYPE public.staff_leave_kind AS ENUM ('vacation','sick','unpaid','other');
CREATE TYPE public.staff_leave_status AS ENUM ('pending','approved','rejected','cancelled');
CREATE TYPE public.staff_clock_source AS ENUM ('web','kiosk','manual');

CREATE TABLE public.staff_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  role text,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_shifts_time_check CHECK (ends_at > starts_at)
);
CREATE INDEX idx_staff_shifts_clinic ON public.staff_shifts(clinic_id, starts_at);
CREATE INDEX idx_staff_shifts_user ON public.staff_shifts(user_id, starts_at);
ALTER TABLE public.staff_shifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own shifts or manager all" ON public.staff_shifts
  FOR SELECT USING (user_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Managers manage shifts" ON public.staff_shifts
  FOR ALL USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role))
  WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE TRIGGER trg_staff_shifts_updated BEFORE UPDATE ON public.staff_shifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.staff_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shift_id uuid REFERENCES public.staff_shifts(id) ON DELETE SET NULL,
  clock_in timestamptz NOT NULL DEFAULT now(),
  clock_out timestamptz,
  break_minutes int NOT NULL DEFAULT 0,
  source public.staff_clock_source NOT NULL DEFAULT 'web',
  ip text,
  geo jsonb,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_time_entries_time_check CHECK (clock_out IS NULL OR clock_out > clock_in)
);
CREATE UNIQUE INDEX uniq_open_entry_per_user ON public.staff_time_entries(user_id) WHERE clock_out IS NULL;
CREATE INDEX idx_time_entries_clinic ON public.staff_time_entries(clinic_id, clock_in);
CREATE INDEX idx_time_entries_user ON public.staff_time_entries(user_id, clock_in);
ALTER TABLE public.staff_time_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own entries or manager all" ON public.staff_time_entries
  FOR SELECT USING (user_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Users insert own entries" ON public.staff_time_entries
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE POLICY "Users update own entries or manager any" ON public.staff_time_entries
  FOR UPDATE USING (user_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Managers delete entries" ON public.staff_time_entries
  FOR DELETE USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE TRIGGER trg_time_entries_updated BEFORE UPDATE ON public.staff_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.staff_leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind public.staff_leave_kind NOT NULL DEFAULT 'vacation',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status public.staff_leave_status NOT NULL DEFAULT 'pending',
  reason text,
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_leave_time_check CHECK (ends_at > starts_at)
);
CREATE INDEX idx_leave_clinic ON public.staff_leave_requests(clinic_id, starts_at);
CREATE INDEX idx_leave_user ON public.staff_leave_requests(user_id, starts_at);
ALTER TABLE public.staff_leave_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own leaves or manager all" ON public.staff_leave_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Users submit own leaves" ON public.staff_leave_requests
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE POLICY "Own pending leaves or manager any" ON public.staff_leave_requests
  FOR UPDATE USING ((user_id = auth.uid() AND status = 'pending') OR public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Managers delete leaves" ON public.staff_leave_requests
  FOR DELETE USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE TRIGGER trg_leave_requests_updated BEFORE UPDATE ON public.staff_leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE VIEW public.v_staff_hours_monthly
WITH (security_invoker = true) AS
SELECT
  e.clinic_id,
  e.user_id,
  date_trunc('month', e.clock_in) AS month,
  SUM(EXTRACT(EPOCH FROM (COALESCE(e.clock_out, now()) - e.clock_in))/3600.0)
    - SUM(COALESCE(e.break_minutes,0))/60.0 AS hours_worked,
  SUM(COALESCE(e.break_minutes,0))/60.0 AS hours_break,
  COUNT(*) AS entries_count
FROM public.staff_time_entries e
WHERE e.clock_out IS NOT NULL
GROUP BY e.clinic_id, e.user_id, date_trunc('month', e.clock_in);

-- Chantier C
CREATE TYPE public.accounting_export_format AS ENUM ('sage_pnm','ciel_ximport','fec','csv_generic','json');

CREATE TABLE public.accounting_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL UNIQUE REFERENCES public.clinics(id) ON DELETE CASCADE,
  journal_code_sales text NOT NULL DEFAULT 'VT',
  journal_code_cash text NOT NULL DEFAULT 'CA',
  account_sales text NOT NULL DEFAULT '7060000',
  account_vat text NOT NULL DEFAULT '4457100',
  account_cash text NOT NULL DEFAULT '5300000',
  account_bank text NOT NULL DEFAULT '5121000',
  account_customer text NOT NULL DEFAULT '4110000',
  vat_rate_default numeric(5,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'MAD',
  fiscal_year_start_month int NOT NULL DEFAULT 1,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.accounting_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view accounting settings" ON public.accounting_settings
  FOR SELECT USING (public.is_clinic_member(clinic_id, auth.uid(), 'staff'::clinic_member_role));
CREATE POLICY "Admins manage accounting settings" ON public.accounting_settings
  FOR ALL USING (public.is_clinic_member(clinic_id, auth.uid(), 'admin'::clinic_member_role))
  WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'admin'::clinic_member_role));
CREATE TRIGGER trg_accounting_settings_updated BEFORE UPDATE ON public.accounting_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.accounting_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  format public.accounting_export_format NOT NULL,
  file_name text NOT NULL,
  content text,
  rows_count int NOT NULL DEFAULT 0,
  total_amount numeric(14,2) NOT NULL DEFAULT 0,
  exported_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  exported_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'ready',
  notes text
);
CREATE INDEX idx_acct_exports_clinic ON public.accounting_exports(clinic_id, exported_at DESC);
ALTER TABLE public.accounting_exports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers view accounting exports" ON public.accounting_exports
  FOR SELECT USING (public.is_clinic_member(clinic_id, auth.uid(), 'manager'::clinic_member_role));
CREATE POLICY "Admins manage accounting exports" ON public.accounting_exports
  FOR ALL USING (public.is_clinic_member(clinic_id, auth.uid(), 'admin'::clinic_member_role))
  WITH CHECK (public.is_clinic_member(clinic_id, auth.uid(), 'admin'::clinic_member_role));
