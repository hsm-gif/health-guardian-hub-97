-- P1 (docs/PLAN-PERFECTIONNEMENT.md, S4 and S5): one rate limit for the public
-- entry points (sign-ups, SMS codes, automatic translation…). Fixed windows
-- counted in the database, so the limit holds across server instances.
-- Server only: no policy, and the function is granted to service_role alone.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket text NOT NULL CHECK (length(bucket) BETWEEN 1 AND 200),
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON public.rate_limits(window_start);

-- Counts one hit in the current window of _window_seconds and returns true
-- while the bucket stays within _max hits.
CREATE OR REPLACE FUNCTION public.hit_rate_limit(_bucket text, _window_seconds integer, _max integer)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _start timestamptz :=
    to_timestamp(floor(extract(epoch FROM now()) / _window_seconds) * _window_seconds);
  _hits integer;
BEGIN
  INSERT INTO public.rate_limits AS r (bucket, window_start, hits)
  VALUES (_bucket, _start, 1)
  ON CONFLICT (bucket, window_start) DO UPDATE SET hits = r.hits + 1
  RETURNING hits INTO _hits;
  -- Housekeeping now and then: windows older than a day are useless.
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 day';
  END IF;
  RETURN _hits <= _max;
END;
$$;
REVOKE ALL ON FUNCTION public.hit_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hit_rate_limit(text, integer, integer) TO service_role;
