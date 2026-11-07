-- P4 / M2 prerequisite (docs/PLAN-PERFECTIONNEMENT.md): the prescription's
-- medicine picker searched a list loaded whole in the browser, while the API
-- returns at most 1,000 rows: once the national nomenclature is imported
-- (thousands of lines), part of it would have vanished from the picker
-- without a word. The picker now searches on the server.

-- Lower case without accents ("Paracétamol" and "paracetamol" match).
CREATE OR REPLACE FUNCTION public.fold_text(_t text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(translate(coalesce(_t, ''),
    'ÀÁÂÄÃÅàáâäãåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÖÕòóôöõÙÚÛÜùúûüÇçÑñ',
    'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'));
$$;

-- Marketed medicines matching a DCI, a brand name or the start of a
-- registration number; DCI starting with the text first. Security invoker:
-- the policies of standard_medications apply.
CREATE OR REPLACE FUNCTION public.search_medications(_q text, _limit integer DEFAULT 30)
RETURNS SETOF public.standard_medications
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH q AS (SELECT public.fold_text(trim(_q)) AS v)
  SELECT m.*
  FROM public.standard_medications m, q
  WHERE m.active AND m.marketed AND length(q.v) >= 2
    AND (public.fold_text(m.generic_name) LIKE '%' || q.v || '%'
         OR public.fold_text(m.brand_name) LIKE '%' || q.v || '%'
         OR public.fold_text(m.registration_number) LIKE q.v || '%')
  ORDER BY (public.fold_text(m.generic_name) LIKE q.v || '%') DESC,
           (public.fold_text(m.brand_name) LIKE q.v || '%') DESC,
           m.generic_name, m.strength
  LIMIT least(greatest(coalesce(_limit, 30), 1), 100);
$$;
GRANT EXECUTE ON FUNCTION public.search_medications(text, integer) TO authenticated;
