
CREATE OR REPLACE FUNCTION public.notify_user(
  _user_id uuid,
  _kind text,
  _title text,
  _body text,
  _link text
) RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_user_id, _kind, _title, _body, _link);
$$;

GRANT EXECUTE ON FUNCTION public.notify_user(uuid, text, text, text, text) TO authenticated;
