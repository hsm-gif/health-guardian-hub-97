
CREATE OR REPLACE FUNCTION public.touch_doctor_reviews_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.doctor_reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL,
  reviewer_id UUID NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  approved BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, reviewer_id)
);

CREATE INDEX idx_doctor_reviews_doctor ON public.doctor_reviews(doctor_id);

ALTER TABLE public.doctor_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view approved reviews"
ON public.doctor_reviews FOR SELECT
USING (approved = true OR auth.uid() = reviewer_id OR auth.uid() = doctor_id OR public.has_role(auth.uid(), 'platform_admin'::app_role));

CREATE POLICY "Authenticated can create their review"
ON public.doctor_reviews FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reviewer_id AND auth.uid() <> doctor_id);

CREATE POLICY "Reviewers update own"
ON public.doctor_reviews FOR UPDATE
TO authenticated
USING (auth.uid() = reviewer_id)
WITH CHECK (auth.uid() = reviewer_id);

CREATE POLICY "Reviewers or doctor or admin delete"
ON public.doctor_reviews FOR DELETE
TO authenticated
USING (auth.uid() = reviewer_id OR auth.uid() = doctor_id OR public.has_role(auth.uid(), 'platform_admin'::app_role));

CREATE POLICY "Doctor or admin can moderate"
ON public.doctor_reviews FOR UPDATE
TO authenticated
USING (auth.uid() = doctor_id OR public.has_role(auth.uid(), 'platform_admin'::app_role))
WITH CHECK (auth.uid() = doctor_id OR public.has_role(auth.uid(), 'platform_admin'::app_role));

CREATE TRIGGER update_doctor_reviews_updated_at
BEFORE UPDATE ON public.doctor_reviews
FOR EACH ROW EXECUTE FUNCTION public.touch_doctor_reviews_updated_at();

CREATE OR REPLACE VIEW public.doctor_review_stats
WITH (security_invoker = true) AS
SELECT
  doctor_id,
  COUNT(*)::int AS review_count,
  ROUND(AVG(rating)::numeric, 2) AS avg_rating
FROM public.doctor_reviews
WHERE approved = true
GROUP BY doctor_id;

GRANT SELECT ON public.doctor_review_stats TO anon, authenticated;
