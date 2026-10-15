-- Starting a conversation failed for everyone: the client inserted the
-- conversation and read it back (insert ... returning) before being a
-- participant, which the "participants read conv" policy refuses. It also
-- checked the recipient's accept_messages on a profile it cannot read, so the
-- check never blocked anything. Both are now done in one server-side step.

CREATE OR REPLACE FUNCTION public.start_direct_conversation(_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _id uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _other_user_id = _me THEN RAISE EXCEPTION 'cannot_message_self'; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _other_user_id) THEN RAISE EXCEPTION 'user_not_found'; END IF;

  SELECT c.id INTO _id
  FROM public.conversations c
  WHERE c.kind = 'direct'
    AND EXISTS (SELECT 1 FROM public.conversation_participants p WHERE p.conversation_id = c.id AND p.user_id = _me)
    AND EXISTS (SELECT 1 FROM public.conversation_participants p WHERE p.conversation_id = c.id AND p.user_id = _other_user_id)
  ORDER BY c.created_at
  LIMIT 1;
  IF _id IS NOT NULL THEN RETURN _id; END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = _other_user_id AND accept_messages = false) THEN
    RAISE EXCEPTION 'recipient_blocks_messages';
  END IF;

  INSERT INTO public.conversations (kind, created_by) VALUES ('direct', _me) RETURNING id INTO _id;
  INSERT INTO public.conversation_participants (conversation_id, user_id)
  VALUES (_id, _me), (_id, _other_user_id);
  RETURN _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_clinic_conversation(_clinic_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _id uuid;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clinics WHERE id = _clinic_id) THEN RAISE EXCEPTION 'not_found'; END IF;

  SELECT id INTO _id FROM public.conversations
  WHERE kind = 'clinic' AND clinic_id = _clinic_id AND created_by = _me
  ORDER BY created_at DESC LIMIT 1;
  IF _id IS NOT NULL THEN RETURN _id; END IF;

  INSERT INTO public.conversations (kind, clinic_id, created_by) VALUES ('clinic', _clinic_id, _me) RETURNING id INTO _id;
  -- The sender, the clinic owner and every member of the clinic.
  INSERT INTO public.conversation_participants (conversation_id, user_id)
  SELECT _id, u FROM (
    SELECT _me AS u
    UNION SELECT owner_id FROM public.clinics WHERE id = _clinic_id
    UNION SELECT user_id FROM public.clinic_members WHERE clinic_id = _clinic_id
  ) x
  WHERE u IS NOT NULL;
  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_direct_conversation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_clinic_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_direct_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_clinic_conversation(uuid) TO authenticated;
