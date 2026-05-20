
-- =====================================================
-- AUDIT LOG TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_table text,
  target_id text,
  ip_address text,
  user_agent text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_created ON public.audit_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_target ON public.audit_log (target_table, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON public.audit_log (action);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Users see their own audit entries
CREATE POLICY "Users view their own audit entries"
  ON public.audit_log FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Platform admins see everything
CREATE POLICY "Platform admins view all audit entries"
  ON public.audit_log FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- Only the server (via SECURITY DEFINER functions / service role) writes
-- No INSERT policy for clients => writes only via the function below or service role

-- =====================================================
-- WRITE FUNCTION (SECURITY DEFINER)
-- =====================================================
CREATE OR REPLACE FUNCTION public.log_audit_event(
  _action text,
  _target_table text DEFAULT NULL,
  _target_id text DEFAULT NULL,
  _payload jsonb DEFAULT NULL,
  _ip text DEFAULT NULL,
  _user_agent text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id uuid;
BEGIN
  INSERT INTO public.audit_log (user_id, action, target_table, target_id, payload, ip_address, user_agent)
  VALUES (auth.uid(), _action, _target_table, _target_id, _payload, _ip, _user_agent)
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.log_audit_event(text, text, text, jsonb, text, text) TO authenticated;

-- =====================================================
-- GENERIC TRIGGER FUNCTION for sensitive tables
-- =====================================================
CREATE OR REPLACE FUNCTION public.audit_trigger_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_id text;
  v_payload jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_target_id := COALESCE((row_to_json(OLD)->>'id'), NULL);
    v_payload := to_jsonb(OLD);
  ELSE
    v_target_id := COALESCE((row_to_json(NEW)->>'id'), NULL);
    v_payload := to_jsonb(NEW);
  END IF;

  INSERT INTO public.audit_log (user_id, action, target_table, target_id, payload)
  VALUES (
    auth.uid(),
    TG_OP || '_' || TG_TABLE_NAME,
    TG_TABLE_NAME,
    v_target_id,
    v_payload
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

-- =====================================================
-- ATTACH TRIGGERS to sensitive tables (only if they exist)
-- =====================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='prescriptions') THEN
    DROP TRIGGER IF EXISTS audit_prescriptions ON public.prescriptions;
    CREATE TRIGGER audit_prescriptions
      AFTER INSERT OR UPDATE OR DELETE ON public.prescriptions
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='patients') THEN
    DROP TRIGGER IF EXISTS audit_patients ON public.patients;
    CREATE TRIGGER audit_patients
      AFTER INSERT OR UPDATE OR DELETE ON public.patients
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='subscription_payments') THEN
    DROP TRIGGER IF EXISTS audit_subscription_payments ON public.subscription_payments;
    CREATE TRIGGER audit_subscription_payments
      AFTER INSERT OR UPDATE OR DELETE ON public.subscription_payments
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='user_roles') THEN
    DROP TRIGGER IF EXISTS audit_user_roles ON public.user_roles;
    CREATE TRIGGER audit_user_roles
      AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
      FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();
  END IF;
END $$;
