-- Laboratory, step L5 (docs/LABORATOIRE-PLAN.md): printers shared by every
-- workstation of a lab. A job is queued in MediLink by any lab member; the
-- print agent of the computer that reaches the printer (lab connector for raw
-- ZPL / ESC-POS printers, desktop app for driver printers) claims it, prints
-- it and reports the outcome. Jobs carry patient identity: lab staff only,
-- purged after 7 days.

-- ============ PRINT AGENTS ============
CREATE TABLE IF NOT EXISTS public.lab_print_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  key_hash text NOT NULL UNIQUE,
  allowed_ip cidr,
  active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_print_agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage their print agents" ON public.lab_print_agents FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()));
-- The key hash never leaves the server.
REVOKE SELECT ON public.lab_print_agents FROM authenticated, anon;
GRANT SELECT (id, clinic_id, name, allowed_ip, active, last_seen_at, created_by, created_at)
  ON public.lab_print_agents TO authenticated;

-- ============ PRINTERS ============
CREATE TABLE IF NOT EXISTS public.lab_printers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  -- What it prints: tube labels, tickets, blood group cards, A4/A5 documents.
  kind text NOT NULL CHECK (kind IN ('label', 'ticket', 'card', 'document')),
  -- zpl: Zebra-compatible label printers; escpos: ticket printers;
  -- html: driver printers (desktop agent, or the user's browser).
  language text NOT NULL CHECK (language IN ('zpl', 'escpos', 'html')),
  -- network: raw TCP port; device: local path; system: printer name of the
  -- desktop agent's computer; browser: the print dialog of the user.
  connection text NOT NULL CHECK (connection IN ('network', 'device', 'system', 'browser')),
  host text,
  port integer NOT NULL DEFAULT 9100 CHECK (port BETWEEN 1 AND 65535),
  device text,
  system_name text,
  agent_id uuid REFERENCES public.lab_print_agents(id) ON DELETE SET NULL,
  -- Paper width of a ticket printer (58 or 80 mm), or width of a label.
  label_width_mm numeric NOT NULL DEFAULT 50 CHECK (label_width_mm BETWEEN 10 AND 220),
  label_height_mm numeric NOT NULL DEFAULT 25 CHECK (label_height_mm BETWEEN 10 AND 300),
  dpi integer NOT NULL DEFAULT 203 CHECK (dpi IN (203, 300, 600)),
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (connection <> 'network' OR (host IS NOT NULL AND host ~ '^[A-Za-z0-9.:-]{1,255}$')),
  CHECK (connection <> 'device' OR device IS NOT NULL),
  CHECK (connection <> 'system' OR system_name IS NOT NULL),
  CHECK (connection = 'browser' OR agent_id IS NOT NULL),
  CHECK (language <> 'html' OR connection IN ('system', 'browser')),
  CHECK (language = 'html' OR connection IN ('network', 'device'))
);
ALTER TABLE public.lab_printers ENABLE ROW LEVEL SECURITY;
-- One default printer per kind and lab.
CREATE UNIQUE INDEX IF NOT EXISTS uq_lab_printers_default
  ON public.lab_printers(clinic_id, kind) WHERE is_default AND active;

-- The agent, when set, must belong to the same lab.
CREATE OR REPLACE FUNCTION public.lab_agent_in_clinic(_agent_id uuid, _clinic_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _agent_id IS NULL
      OR EXISTS (SELECT 1 FROM public.lab_print_agents a WHERE a.id = _agent_id AND a.clinic_id = _clinic_id);
$$;
REVOKE ALL ON FUNCTION public.lab_agent_in_clinic(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_agent_in_clinic(uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff manage their printers" ON public.lab_printers FOR ALL TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()))
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid()) AND public.lab_agent_in_clinic(agent_id, clinic_id));

-- ============ JOBS ============
CREATE TABLE IF NOT EXISTS public.lab_print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  printer_id uuid NOT NULL REFERENCES public.lab_printers(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('tube_label', 'ticket', 'receipt', 'blood_card', 'document', 'test')),
  -- Base64 of the raw bytes (zpl, escpos), or the HTML document (html).
  payload text NOT NULL CHECK (length(payload) BETWEEN 1 AND 2000000),
  copies integer NOT NULL DEFAULT 1 CHECK (copies BETWEEN 1 AND 20),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'printing', 'done', 'failed', 'cancelled')),
  error text,
  agent_id uuid REFERENCES public.lab_print_agents(id) ON DELETE SET NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  done_at timestamptz
);
ALTER TABLE public.lab_print_jobs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_lab_print_jobs_queue ON public.lab_print_jobs(printer_id, created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_lab_print_jobs_clinic ON public.lab_print_jobs(clinic_id, created_at DESC);

-- The printer must be an active printer of the job's lab, served by an agent.
CREATE OR REPLACE FUNCTION public.lab_printer_accepts_job(_printer_id uuid, _clinic_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.lab_printers p
                 WHERE p.id = _printer_id AND p.clinic_id = _clinic_id AND p.active
                   AND p.connection <> 'browser' AND p.agent_id IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION public.lab_printer_accepts_job(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lab_printer_accepts_job(uuid, uuid) TO authenticated;

CREATE POLICY "Lab staff read their lab's print jobs" ON public.lab_print_jobs FOR SELECT TO authenticated
  USING (public.is_lab_staff_of(clinic_id, auth.uid()));
CREATE POLICY "Lab staff queue print jobs" ON public.lab_print_jobs FOR INSERT TO authenticated
  WITH CHECK (public.is_lab_staff_of(clinic_id, auth.uid())
              AND created_by = auth.uid()
              AND status = 'queued' AND agent_id IS NULL AND claimed_at IS NULL AND done_at IS NULL
              AND public.lab_printer_accepts_job(printer_id, clinic_id));

-- Cancel a job not printed yet (any member of the lab), or queue it again
-- after a failure.
CREATE OR REPLACE FUNCTION public.set_lab_print_job_status(_job_id uuid, _status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _status NOT IN ('cancelled', 'queued') THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lab_print_jobs j
  SET status = _status, error = NULL, agent_id = NULL, claimed_at = NULL, done_at = NULL
  WHERE j.id = _job_id
    AND public.is_lab_staff_of(j.clinic_id, auth.uid())
    AND ((_status = 'cancelled' AND j.status = 'queued')
         OR (_status = 'queued' AND j.status = 'failed'));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_lab_print_job_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_lab_print_job_status(uuid, text) TO authenticated;

-- Server only (service role): the agent takes the queued jobs of its own
-- printers, each job once even with two agents polling at the same time.
CREATE OR REPLACE FUNCTION public.claim_lab_print_jobs(_agent_id uuid, _limit integer DEFAULT 10)
RETURNS SETOF public.lab_print_jobs
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.lab_print_jobs j
  SET status = 'printing', claimed_at = now(), agent_id = _agent_id
  WHERE j.id IN (
    SELECT j2.id FROM public.lab_print_jobs j2
    JOIN public.lab_printers p ON p.id = j2.printer_id
    WHERE j2.status = 'queued' AND p.agent_id = _agent_id AND p.active
    ORDER BY j2.created_at
    LIMIT greatest(1, least(_limit, 50))
    FOR UPDATE OF j2 SKIP LOCKED
  )
  RETURNING j.*;
$$;
REVOKE ALL ON FUNCTION public.claim_lab_print_jobs(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_lab_print_jobs(uuid, integer) TO service_role;

-- A job claimed but never reported (agent stopped mid-way) goes back to the
-- queue after 5 minutes; jobs are kept 7 days.
CREATE OR REPLACE FUNCTION public.maintain_lab_print_jobs()
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.lab_print_jobs SET status = 'queued', agent_id = NULL, claimed_at = NULL
  WHERE status = 'printing' AND claimed_at < now() - interval '5 minutes';
  DELETE FROM public.lab_print_jobs WHERE created_at < now() - interval '7 days';
$$;
REVOKE ALL ON FUNCTION public.maintain_lab_print_jobs() FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('lab-print-jobs', '*/5 * * * *',
      $cron$ SELECT public.maintain_lab_print_jobs(); $cron$);
  END IF;
END
$do$;

-- ============ WAITING TICKETS ============
-- Numbers of the waiting tickets, one series per lab and per day.
CREATE TABLE IF NOT EXISTS public.lab_ticket_counters (
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  day date NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  PRIMARY KEY (clinic_id, day)
);
ALTER TABLE public.lab_ticket_counters ENABLE ROW LEVEL SECURITY;
-- No policy: read and written through next_lab_ticket_number only.

CREATE OR REPLACE FUNCTION public.next_lab_ticket_number(_clinic_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _n integer;
BEGIN
  IF NOT public.is_lab_staff_of(_clinic_id, auth.uid()) THEN
    RAISE EXCEPTION 'lab_err_not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.lab_ticket_counters (clinic_id, day, last_number)
  VALUES (_clinic_id, (now() AT TIME ZONE 'Africa/Algiers')::date, 1)
  ON CONFLICT (clinic_id, day) DO UPDATE SET last_number = lab_ticket_counters.last_number + 1
  RETURNING last_number INTO _n;
  RETURN _n;
END;
$$;
REVOKE ALL ON FUNCTION public.next_lab_ticket_number(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_lab_ticket_number(uuid) TO authenticated;
