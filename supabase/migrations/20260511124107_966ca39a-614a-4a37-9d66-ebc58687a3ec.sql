
CREATE TABLE public.admin_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  target_user_id uuid,
  action text NOT NULL,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic admins can view audit log"
ON public.admin_actions
FOR SELECT
USING (public.has_role(auth.uid(), 'clinic_admin'));

CREATE INDEX idx_admin_actions_created_at ON public.admin_actions (created_at DESC);
CREATE INDEX idx_admin_actions_actor ON public.admin_actions (actor_id);
