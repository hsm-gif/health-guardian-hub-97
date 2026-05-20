
CREATE TABLE public.cps_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rpps text NOT NULL,
  cps_serial text NOT NULL,
  issuer text,
  valid_from date,
  valid_to date,
  certificate_pem text,
  verified_at timestamptz,
  verified_by uuid REFERENCES auth.users(id),
  verification_notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

CREATE INDEX idx_cps_credentials_rpps ON public.cps_credentials(rpps);
CREATE INDEX idx_cps_credentials_status ON public.cps_credentials(status);

ALTER TABLE public.cps_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their own CPS"
ON public.cps_credentials FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Users insert their own CPS"
ON public.cps_credentials FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update their own pending CPS"
ON public.cps_credentials FOR UPDATE
USING ((auth.uid() = user_id AND status = 'pending') OR public.has_role(auth.uid(), 'platform_admin'));

CREATE POLICY "Admins delete CPS"
ON public.cps_credentials FOR DELETE
USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE TRIGGER trg_cps_credentials_updated
BEFORE UPDATE ON public.cps_credentials
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_cps_credentials_audit
AFTER INSERT OR UPDATE OR DELETE ON public.cps_credentials
FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();
