
INSERT INTO storage.buckets (id, name, public) VALUES ('teleconsultation-snapshots', 'teleconsultation-snapshots', false)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: doctor of TC owns folder named by tc id
CREATE POLICY "Doctor reads own tc snapshots"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'teleconsultation-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id::text = (storage.foldername(name))[1]
      AND t.doctor_id = auth.uid()
  )
);

CREATE POLICY "Patient reads own tc snapshots"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'teleconsultation-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id::text = (storage.foldername(name))[1]
      AND t.patient_id = auth.uid()
  )
);

CREATE POLICY "Doctor writes tc snapshots"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'teleconsultation-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id::text = (storage.foldername(name))[1]
      AND t.doctor_id = auth.uid()
  )
);

CREATE POLICY "Doctor deletes tc snapshots"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'teleconsultation-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id::text = (storage.foldername(name))[1]
      AND t.doctor_id = auth.uid()
  )
);

-- Snapshots metadata table
CREATE TABLE IF NOT EXISTS public.teleconsultation_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id uuid NOT NULL REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  taken_by uuid NOT NULL,
  patient_id uuid,
  storage_path text NOT NULL,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tc_snapshots_tc ON public.teleconsultation_snapshots(teleconsultation_id);
CREATE INDEX IF NOT EXISTS idx_tc_snapshots_patient ON public.teleconsultation_snapshots(patient_id);

ALTER TABLE public.teleconsultation_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctor sees own tc snapshots meta"
ON public.teleconsultation_snapshots FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.teleconsultations t
  WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
));

CREATE POLICY "Patient sees own tc snapshots meta"
ON public.teleconsultation_snapshots FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.teleconsultations t
  WHERE t.id = teleconsultation_id AND t.patient_id = auth.uid()
));

CREATE POLICY "Doctor inserts tc snapshots meta"
ON public.teleconsultation_snapshots FOR INSERT
WITH CHECK (
  taken_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
  )
);

CREATE POLICY "Doctor deletes tc snapshots meta"
ON public.teleconsultation_snapshots FOR DELETE
USING (EXISTS (
  SELECT 1 FROM public.teleconsultations t
  WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
));
