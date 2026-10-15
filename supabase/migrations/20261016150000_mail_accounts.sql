-- Professional mailboxes (É9, prototype of lot B): which address belongs to
-- which MediLink account. The mail itself stays on the mail server; this
-- table is the gateway's directory (PLAN-V2 B.3: separate mail database in
-- production, in the portal's database for the prototype).
--
-- Access: an account reads its own row. Nobody else, administrators
-- included; writes only by the gateway (service role).

CREATE TABLE IF NOT EXISTS public.mail_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  address text NOT NULL UNIQUE
    CHECK (address = lower(address) AND address ~ '^[a-z0-9.]+@[a-z0-9.-]+$' AND char_length(address) <= 254),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 160),
  quota_bytes bigint NOT NULL DEFAULT 1073741824 CHECK (quota_bytes > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'read_only', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mail_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Account reads own mailbox" ON public.mail_accounts;
CREATE POLICY "Account reads own mailbox" ON public.mail_accounts
  FOR SELECT TO authenticated USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.mail_accounts FROM anon, authenticated;
