-- Mailbox directory of the mail gateway (migration 20261016150000_mail_accounts.sql):
-- an account reads its own mailbox row; nobody else, administrators
-- included; writes only by the gateway (service role).
-- LOCAL database, seeded accounts, rolled-back transaction. npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true),
  set_config('t.admin', (SELECT id::text FROM auth.users WHERE email = 'admin@medilink.test'), true);

-- Created by the gateway (service role).
INSERT INTO public.mail_accounts (user_id, address, display_name)
VALUES (current_setting('t.doc')::uuid, 'rls.test@medilink.local', 'RLS Test');

DO $$ BEGIN
  BEGIN
    INSERT INTO public.mail_accounts (user_id, address, display_name)
    VALUES (current_setting('t.doc2')::uuid, 'RLS.Upper@medilink.local', 'X');
    RAISE EXCEPTION 'FAIL table: accepted an address with capitals';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS table: addresses are lower case';
END $$;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.mail_accounts) <> 1 THEN
    RAISE EXCEPTION 'FAIL doctor: does not read their own mailbox';
  END IF;
  BEGIN
    UPDATE public.mail_accounts SET quota_bytes = 1099511627776;
    RAISE EXCEPTION 'FAIL doctor: raised their own quota';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor: reads own mailbox, cannot change it';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.mail_accounts) <> 0 THEN
    RAISE EXCEPTION 'FAIL doctor2: sees the mailbox of another account';
  END IF;
  BEGIN
    INSERT INTO public.mail_accounts (user_id, address, display_name)
    VALUES (current_setting('t.doc2')::uuid, 'self@medilink.local', 'Self');
    RAISE EXCEPTION 'FAIL doctor2: created a mailbox without the gateway';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS doctor2: no other mailbox, no creation without the gateway';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.admin'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.mail_accounts) <> 0 THEN
    RAISE EXCEPTION 'FAIL admin: sees the mailboxes of the professionals';
  END IF;
  RAISE NOTICE 'PASS admin: no access to the mailboxes';
END $$;
RESET ROLE;

ROLLBACK;
