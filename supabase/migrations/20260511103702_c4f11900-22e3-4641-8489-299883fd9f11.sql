
-- 1. Add 'patient' to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'patient';

-- 2. Add user_id to patients
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE INDEX IF NOT EXISTS idx_patients_user_id ON public.patients(user_id);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON public.patients(phone);

-- 3. Add must_change_password to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

-- 4. Replace handle_new_user_roles trigger to NOT auto-assign roles to new users
DROP TRIGGER IF EXISTS on_auth_user_created_roles ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user_roles();

-- New trigger: only first user becomes clinic_admin (bootstrap)
CREATE OR REPLACE FUNCTION public.handle_new_user_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'clinic_admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'clinic_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'doctor') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_roles
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_roles();

-- 5. Helper function: is current user the patient owner of this patient_id
CREATE OR REPLACE FUNCTION public.is_patient_owner(_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients
    WHERE id = _patient_id AND user_id = auth.uid()
  );
$$;

-- 6. Function: link patient records by phone to a user account
CREATE OR REPLACE FUNCTION public.link_patient_records_by_phone(_user_id uuid, _phone text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  affected integer;
BEGIN
  UPDATE public.patients
    SET user_id = _user_id
    WHERE phone = _phone AND user_id IS NULL;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

-- 7. Update RLS policies for patient access
-- patients
DROP POLICY IF EXISTS "Patient can view own record" ON public.patients;
CREATE POLICY "Patient can view own record" ON public.patients
FOR SELECT USING (auth.uid() = user_id);

-- visits
DROP POLICY IF EXISTS "Patient can view own visits" ON public.visits;
CREATE POLICY "Patient can view own visits" ON public.visits
FOR SELECT USING (public.is_patient_owner(patient_id));

-- prescriptions
DROP POLICY IF EXISTS "Patient can view own prescriptions" ON public.prescriptions;
CREATE POLICY "Patient can view own prescriptions" ON public.prescriptions
FOR SELECT USING (public.is_patient_owner(patient_id));

-- medical_files
DROP POLICY IF EXISTS "Patient can view own files" ON public.medical_files;
CREATE POLICY "Patient can view own files" ON public.medical_files
FOR SELECT USING (public.is_patient_owner(patient_id));

-- medical_history
DROP POLICY IF EXISTS "Patient can view own history" ON public.medical_history;
CREATE POLICY "Patient can view own history" ON public.medical_history
FOR SELECT USING (public.is_patient_owner(patient_id));

-- appointments: patient sees and creates own
DROP POLICY IF EXISTS "Patient views own appointments" ON public.appointments;
CREATE POLICY "Patient views own appointments" ON public.appointments
FOR SELECT USING (
  patient_id IS NOT NULL AND public.is_patient_owner(patient_id)
);

DROP POLICY IF EXISTS "Patient cancels own pending appointment" ON public.appointments;
CREATE POLICY "Patient cancels own pending appointment" ON public.appointments
FOR UPDATE USING (
  patient_id IS NOT NULL AND public.is_patient_owner(patient_id) AND status = 'pending'
)
WITH CHECK (
  patient_id IS NOT NULL AND public.is_patient_owner(patient_id) AND status IN ('pending','cancelled')
);

-- 8. Storage policy for medical-files bucket so patients can read own files
DROP POLICY IF EXISTS "Patients read own medical files" ON storage.objects;
CREATE POLICY "Patients read own medical files" ON storage.objects
FOR SELECT USING (
  bucket_id = 'medical-files'
  AND EXISTS (
    SELECT 1 FROM public.medical_files mf
    WHERE mf.storage_path = name AND public.is_patient_owner(mf.patient_id)
  )
);
