
CREATE TABLE public.scribe_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visit_id uuid REFERENCES public.visits(id) ON DELETE SET NULL,
  audio_path text,
  duration_seconds integer,
  transcript text,
  soap_subjective text,
  soap_objective text,
  soap_assessment text,
  soap_plan text,
  icd10_codes jsonb DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'recording' CHECK (status IN ('recording','processing','ready','error','applied')),
  error_message text,
  applied_to_visit boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX scribe_sessions_patient_idx ON public.scribe_sessions(patient_id);
CREATE INDEX scribe_sessions_doctor_idx ON public.scribe_sessions(doctor_id);

ALTER TABLE public.scribe_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctor manages own scribe sessions"
ON public.scribe_sessions FOR ALL
USING (auth.uid() = doctor_id)
WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Patient can view own scribe sessions"
ON public.scribe_sessions FOR SELECT
USING (public.is_patient_owner(patient_id));

CREATE TRIGGER set_scribe_sessions_updated_at
BEFORE UPDATE ON public.scribe_sessions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage policies for scribe audio in medical-files bucket
-- Files are stored under: scribe/{doctor_id}/{session_id}.webm
CREATE POLICY "Doctor uploads own scribe audio"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'medical-files'
  AND (storage.foldername(name))[1] = 'scribe'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Doctor reads own scribe audio"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'medical-files'
  AND (storage.foldername(name))[1] = 'scribe'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Doctor deletes own scribe audio"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'medical-files'
  AND (storage.foldername(name))[1] = 'scribe'
  AND (storage.foldername(name))[2] = auth.uid()::text
);
