-- P3 / E1 (docs/PLAN-PERFECTIONNEMENT.md): supervision kept on the platform,
-- without a third-party service (decision D3 pending, loi 18-07).
-- - error_events: browser and server errors, cleaned before storage
--   (src/lib/monitoring/scrub.ts: no e-mail, phone, identifier, record id or
--   link token), read by the platform admin only, kept 30 days;
-- - platform_health(): the state of the platform for /admin/sante, as counts
--   and dates only (no patient, no medical content).

CREATE TABLE IF NOT EXISTS public.error_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('client', 'server')),
  route text NOT NULL DEFAULT '',
  message text NOT NULL,
  stack text,
  fingerprint text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_error_events_occurred ON public.error_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_events_fingerprint ON public.error_events (fingerprint, occurred_at DESC);
ALTER TABLE public.error_events ENABLE ROW LEVEL SECURITY;
-- Written by the server only (service role); no insert policy.
CREATE POLICY "Platform admin reads errors" ON public.error_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- Keep 30 days: purge on about one insert in a hundred.
CREATE OR REPLACE FUNCTION public.purge_old_error_events()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF random() < 0.01 THEN
    DELETE FROM public.error_events WHERE occurred_at < now() - interval '30 days';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_purge_error_events ON public.error_events;
CREATE TRIGGER trg_purge_error_events AFTER INSERT ON public.error_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.purge_old_error_events();

CREATE OR REPLACE FUNCTION public.platform_health()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  result jsonb;
  cron jsonb := '[]'::jsonb;
  migrations integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN
    RAISE EXCEPTION 'err_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Scheduled jobs and their last run (pg_cron, when installed).
  IF to_regclass('cron.job_run_details') IS NOT NULL THEN
    EXECUTE $q$
      SELECT coalesce(jsonb_agg(jsonb_build_object(
               'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
               'last_status', d.status, 'last_start', d.start_time)
             ORDER BY j.jobname), '[]'::jsonb)
      FROM cron.job j
      LEFT JOIN LATERAL (
        SELECT r.status, r.start_time FROM cron.job_run_details r
        WHERE r.jobid = j.jobid ORDER BY r.start_time DESC LIMIT 1
      ) d ON true
    $q$ INTO cron;
  END IF;
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM supabase_migrations.schema_migrations' INTO migrations;
  END IF;

  SELECT jsonb_build_object(
    'checked_at', now(),
    'database', jsonb_build_object(
      'version', current_setting('server_version'),
      'migrations', migrations,
      'size_mb', round(pg_database_size(current_database()) / 1048576.0)),
    'errors', jsonb_build_object(
      'last_24h', (SELECT count(*) FROM public.error_events WHERE occurred_at > now() - interval '24 hours'),
      'client_24h', (SELECT count(*) FROM public.error_events
                     WHERE source = 'client' AND occurred_at > now() - interval '24 hours'),
      'server_24h', (SELECT count(*) FROM public.error_events
                     WHERE source = 'server' AND occurred_at > now() - interval '24 hours'),
      'last_7d', (SELECT count(*) FROM public.error_events WHERE occurred_at > now() - interval '7 days')),
    'cron', cron,
    'lab', jsonb_build_object(
      'analyzers_active', (SELECT count(*) FROM public.lab_analyzers WHERE active),
      'analyzers_silent_24h', (SELECT count(*) FROM public.lab_analyzers
                               WHERE active AND (last_seen_at IS NULL OR last_seen_at < now() - interval '24 hours')),
      'messages_24h', (SELECT count(*) FROM public.lab_analyzer_messages WHERE created_at > now() - interval '24 hours'),
      'message_errors_24h', (SELECT count(*) FROM public.lab_analyzer_messages
                             WHERE created_at > now() - interval '24 hours' AND status = 'error'),
      'print_agents_active', (SELECT count(*) FROM public.lab_print_agents WHERE active),
      'print_agents_silent_24h', (SELECT count(*) FROM public.lab_print_agents
                                  WHERE active AND (last_seen_at IS NULL OR last_seen_at < now() - interval '24 hours'))),
    'sms', jsonb_build_object(
      'sent_24h', (SELECT count(*) FROM public.sms_messages
                   WHERE created_at > now() - interval '24 hours' AND status = 'sent'),
      'simulated_24h', (SELECT count(*) FROM public.sms_messages
                        WHERE created_at > now() - interval '24 hours' AND status = 'simulated'),
      'failed_24h', (SELECT count(*) FROM public.sms_messages
                     WHERE created_at > now() - interval '24 hours' AND status = 'failed')),
    'reviews', jsonb_build_object(
      'verifications_pending', (SELECT count(*) FROM public.identity_verifications
                                WHERE status IN ('pending', 'in_review')))
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.platform_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_health() TO authenticated;
