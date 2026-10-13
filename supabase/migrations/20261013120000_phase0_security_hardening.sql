-- Phase 0 — security hardening (see docs/ROADMAP.md §7, Phase 0)

-- 1. Ad telemetry: impressions/clicks/events are written server-side only
--    (supabaseAdmin in src/lib/ads.functions.ts). Client inserts let anyone
--    inflate ad statistics, so remove every client INSERT path.
DROP POLICY IF EXISTS "Anon inserts impressions" ON public.ad_impressions;
DROP POLICY IF EXISTS "ad_impressions_insert_own" ON public.ad_impressions;
DROP POLICY IF EXISTS "Anon inserts clicks" ON public.ad_clicks;
DROP POLICY IF EXISTS "ad_clicks_insert_own" ON public.ad_clicks;
DROP POLICY IF EXISTS "ad_events_insert_own" ON public.ad_events;

-- 2. Task assignment notifications. Users may only insert notifications for
--    themselves (policy "Users insert own notifications"), so the client-side
--    insert in TasksManager silently failed. Notify the assignee from a
--    SECURITY DEFINER trigger instead.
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
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (
    NEW.assigned_to,
    'task',
    'Nouvelle tâche : ' || NEW.title,
    NEW.description,
    '/clinic/manage?tab=tasks'
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_clinic_task_assignee() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_clinic_tasks_notify_assignee ON public.clinic_tasks;
CREATE TRIGGER trg_clinic_tasks_notify_assignee
AFTER INSERT OR UPDATE OF assigned_to ON public.clinic_tasks
FOR EACH ROW EXECUTE FUNCTION public.notify_clinic_task_assignee();

-- 3. Trial expiry: freeze_expired_trials() existed but was never scheduled.
REVOKE ALL ON FUNCTION public.freeze_expired_trials() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'freeze-expired-trials') THEN
    PERFORM cron.unschedule('freeze-expired-trials');
  END IF;
END;
$$;

SELECT cron.schedule(
  'freeze-expired-trials',
  '15 * * * *',
  $cron$ SELECT public.freeze_expired_trials(); $cron$
);
