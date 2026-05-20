
-- Teleconsultations table for LiveKit video calls
CREATE TABLE public.teleconsultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  doctor_id uuid NOT NULL,
  patient_id uuid,
  patient_name text,
  room_name text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','live','ended','cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_teleconsultations_doctor ON public.teleconsultations(doctor_id, status);
CREATE INDEX idx_teleconsultations_patient ON public.teleconsultations(patient_id, status);
CREATE INDEX idx_teleconsultations_appointment ON public.teleconsultations(appointment_id);

ALTER TABLE public.teleconsultations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctor can view own teleconsultations"
  ON public.teleconsultations FOR SELECT
  USING (auth.uid() = doctor_id);

CREATE POLICY "Patient can view own teleconsultations"
  ON public.teleconsultations FOR SELECT
  USING (auth.uid() = patient_id);

CREATE POLICY "Doctor can insert teleconsultations"
  ON public.teleconsultations FOR INSERT
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Doctor can update own teleconsultations"
  ON public.teleconsultations FOR UPDATE
  USING (auth.uid() = doctor_id);

CREATE TRIGGER update_teleconsultations_updated_at
  BEFORE UPDATE ON public.teleconsultations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
