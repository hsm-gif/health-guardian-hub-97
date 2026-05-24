CREATE TABLE IF NOT EXISTS public.teleconsultation_reschedule_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teleconsultation_id UUID NOT NULL REFERENCES public.teleconsultations(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL,
  proposed_at TIMESTAMPTZ NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','cancelled')),
  responded_at TIMESTAMPTZ,
  responded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tc_reschedule_tc ON public.teleconsultation_reschedule_requests(teleconsultation_id);
CREATE INDEX IF NOT EXISTS idx_tc_reschedule_patient ON public.teleconsultation_reschedule_requests(patient_id);

ALTER TABLE public.teleconsultation_reschedule_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Patient can create own reschedule requests"
  ON public.teleconsultation_reschedule_requests
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = patient_id);

CREATE POLICY "Patient can read own reschedule requests"
  ON public.teleconsultation_reschedule_requests
  FOR SELECT TO authenticated
  USING (auth.uid() = patient_id);

CREATE POLICY "Doctor can read reschedule requests of their TC"
  ON public.teleconsultation_reschedule_requests
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
  ));

CREATE POLICY "Doctor can update reschedule requests of their TC"
  ON public.teleconsultation_reschedule_requests
  FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.teleconsultations t
    WHERE t.id = teleconsultation_id AND t.doctor_id = auth.uid()
  ));

CREATE POLICY "Patient can cancel own pending reschedule requests"
  ON public.teleconsultation_reschedule_requests
  FOR UPDATE TO authenticated
  USING (auth.uid() = patient_id AND status = 'pending')
  WITH CHECK (auth.uid() = patient_id);
