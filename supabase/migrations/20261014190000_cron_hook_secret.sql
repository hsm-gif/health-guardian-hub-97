-- The cron endpoints (/api/public/hooks/*) now require a shared secret
-- (src/lib/cron-auth.server.ts). pg_cron reads it from Supabase Vault so it
-- never appears in a migration or in cron.job:
--
--   select vault.create_secret('<same value as CRON_SECRET>', 'cron_secret');
--
-- Without the Vault secret the jobs still run without the header; the server
-- accepts them only while CRON_SECRET is not configured (transition).

CREATE OR REPLACE FUNCTION public.cron_hook_headers()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  secret text;
BEGIN
  BEGIN
    EXECUTE 'SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = $1'
      INTO secret USING 'cron_secret';
  EXCEPTION WHEN others THEN
    secret := NULL; -- Vault not installed: fall back to no header.
  END;
  RETURN jsonb_build_object('Content-Type', 'application/json')
    || CASE WHEN secret IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('x-cron-secret', secret) END;
END;
$$;

REVOKE ALL ON FUNCTION public.cron_hook_headers() FROM PUBLIC, anon, authenticated;

-- Reschedule the two HTTP jobs with the secret header (same URLs and cadence).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dispatch-sms-reminders') THEN
    PERFORM cron.unschedule('dispatch-sms-reminders');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-waitlist-offers') THEN
    PERFORM cron.unschedule('expire-waitlist-offers');
  END IF;
END;
$$;

SELECT cron.schedule(
  'dispatch-sms-reminders',
  '*/5 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://project--fd34352a-1199-443d-af26-c47f8e6f18e3.lovable.app/api/public/hooks/sms-reminders',
    headers := public.cron_hook_headers(),
    body := '{}'::jsonb
  ) AS request_id;
  $cron$
);

SELECT cron.schedule(
  'expire-waitlist-offers',
  '*/5 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://project--fd34352a-1199-443d-af26-c47f8e6f18e3.lovable.app/api/public/hooks/waitlist-expire',
    headers := public.cron_hook_headers(),
    body := '{}'::jsonb
  ) AS request_id;
  $cron$
);
