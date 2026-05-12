
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS service_type text NOT NULL DEFAULT 'clinic_visit',
  ADD COLUMN IF NOT EXISTS patient_address text,
  ADD COLUMN IF NOT EXISTS patient_lat double precision,
  ADD COLUMN IF NOT EXISTS patient_lng double precision,
  ADD COLUMN IF NOT EXISTS distance_km numeric,
  ADD COLUMN IF NOT EXISTS estimated_minutes numeric,
  ADD COLUMN IF NOT EXISTS estimated_price numeric,
  ADD COLUMN IF NOT EXISTS currency text DEFAULT 'DZD';

-- Update the public insert policy to also allow the new service fields (still requires basic checks)
DROP POLICY IF EXISTS "Anyone can create appointment request" ON public.appointments;
CREATE POLICY "Anyone can create appointment request"
ON public.appointments
FOR INSERT
TO anon, authenticated
WITH CHECK (
  length(btrim(patient_name)) > 0
  AND length(btrim(patient_phone)) > 0
  AND doctor_id IS NOT NULL
  AND requested_at > (now() - interval '1 day')
  AND status = 'pending'
  AND service_type IN ('clinic_visit','home_visit','sample_collection','ambulance_emergency','ambulance_regular')
);
