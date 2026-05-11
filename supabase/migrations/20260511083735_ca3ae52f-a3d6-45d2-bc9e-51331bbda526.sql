ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS patient_id uuid;
CREATE INDEX IF NOT EXISTS idx_appointments_patient_id ON public.appointments(patient_id);