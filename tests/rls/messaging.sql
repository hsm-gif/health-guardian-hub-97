-- Messaging (migration 20261015150300_messaging_start_conversation.sql):
-- starting a conversation works (it failed for everyone before), finds the
-- existing one on a second call, and stays private to its participants.
\set ON_ERROR_STOP 1
BEGIN;

SELECT
  set_config('t.ph', (SELECT id::text FROM auth.users WHERE email = 'pharmacien@medilink.test'), true),
  set_config('t.doc', (SELECT id::text FROM auth.users WHERE email = 'docteur@medilink.test'), true),
  set_config('t.doc2', (SELECT id::text FROM auth.users WHERE email = 'docteur2@medilink.test'), true);

-- ---------- The pharmacist writes to the treating doctor ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.ph'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE a uuid; b uuid;
BEGIN
  a := public.start_direct_conversation(current_setting('t.doc')::uuid);
  b := public.start_direct_conversation(current_setting('t.doc')::uuid);
  IF a IS NULL OR a <> b THEN RAISE EXCEPTION 'FAIL messaging: second call did not find the conversation'; END IF;
  PERFORM set_config('t.conv', a::text, true);
  INSERT INTO public.messages (conversation_id, sender_id, body)
  VALUES (a, current_setting('t.ph')::uuid, 'Bonjour docteur, une question sur votre ordonnance.');
  RAISE NOTICE 'PASS messaging: a pharmacist starts a conversation with a doctor and writes';
END $$;
RESET ROLE;

-- ---------- The doctor reads it, another doctor does not ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.messages WHERE conversation_id = current_setting('t.conv')::uuid) <> 1 THEN
    RAISE EXCEPTION 'FAIL messaging: the doctor does not see the message';
  END IF;
  RAISE NOTICE 'PASS messaging: the doctor receives the message';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.doc2'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.conversations WHERE id = current_setting('t.conv')::uuid)
     OR EXISTS (SELECT 1 FROM public.messages WHERE conversation_id = current_setting('t.conv')::uuid) THEN
    RAISE EXCEPTION 'FAIL messaging: a third person reads the conversation';
  END IF;
  RAISE NOTICE 'PASS messaging: the conversation stays private to its participants';
END $$;
RESET ROLE;

-- ---------- A recipient who refuses messages is respected ----------
UPDATE public.profiles SET accept_messages = false WHERE id = current_setting('t.doc2')::uuid;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('t.ph'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.start_direct_conversation(current_setting('t.doc2')::uuid);
    RAISE EXCEPTION 'FAIL messaging: wrote to someone who refuses messages';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'recipient_blocks_messages' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS messaging: a recipient refusing messages cannot be contacted';
END $$;
RESET ROLE;

ROLLBACK;
