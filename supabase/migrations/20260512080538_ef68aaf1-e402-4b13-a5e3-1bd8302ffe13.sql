
-- 1. Diseases catalog
CREATE TABLE public.diseases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_fr text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.diseases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view active diseases" ON public.diseases
  FOR SELECT USING (active = true OR has_role(auth.uid(), 'clinic_admin'));

CREATE POLICY "Admins manage diseases" ON public.diseases
  FOR ALL USING (has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'));

CREATE TRIGGER trg_diseases_updated_at
  BEFORE UPDATE ON public.diseases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Pricing rules (per service type)
CREATE TABLE public.pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_type text NOT NULL UNIQUE,
  base_fee numeric NOT NULL DEFAULT 0,
  fee_per_km numeric NOT NULL DEFAULT 0,
  fee_per_minute numeric NOT NULL DEFAULT 0,
  emergency_multiplier numeric NOT NULL DEFAULT 1,
  currency text NOT NULL DEFAULT 'DZD',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view active pricing" ON public.pricing_rules
  FOR SELECT USING (active = true OR has_role(auth.uid(), 'clinic_admin'));

CREATE POLICY "Admins manage pricing" ON public.pricing_rules
  FOR ALL USING (has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (has_role(auth.uid(), 'clinic_admin'));

CREATE TRIGGER trg_pricing_updated_at
  BEFORE UPDATE ON public.pricing_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Add clinic location to profiles
ALTER TABLE public.profiles
  ADD COLUMN clinic_lat double precision,
  ADD COLUMN clinic_lng double precision;

-- 4. Add disease to appointments
ALTER TABLE public.appointments
  ADD COLUMN disease_id uuid REFERENCES public.diseases(id) ON DELETE SET NULL;

-- 5. Service requests (home visit, sample collection, ambulance, etc.)
CREATE TABLE public.service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  doctor_id uuid NOT NULL,
  patient_user_id uuid,
  service_type text NOT NULL CHECK (service_type IN (
    'clinic_visit','home_visit','sample_collection','ambulance_emergency','ambulance_regular'
  )),
  disease_id uuid REFERENCES public.diseases(id) ON DELETE SET NULL,
  reason text,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  patient_address text,
  patient_lat double precision,
  patient_lng double precision,
  distance_km numeric,
  estimated_minutes numeric,
  estimated_price numeric,
  currency text DEFAULT 'DZD',
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'pending',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Doctor manages own service requests" ON public.service_requests
  FOR ALL USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);

CREATE POLICY "Patient views own service requests" ON public.service_requests
  FOR SELECT USING (
    patient_user_id = auth.uid() OR (patient_id IS NOT NULL AND is_patient_owner(patient_id))
  );

CREATE POLICY "Patient creates own service request" ON public.service_requests
  FOR INSERT TO authenticated WITH CHECK (
    patient_user_id = auth.uid() AND status = 'pending'
  );

CREATE POLICY "Patient cancels own pending service request" ON public.service_requests
  FOR UPDATE USING (
    patient_user_id = auth.uid() AND status = 'pending'
  ) WITH CHECK (
    patient_user_id = auth.uid() AND status IN ('pending','cancelled')
  );

CREATE TRIGGER trg_service_requests_updated_at
  BEFORE UPDATE ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_service_requests_doctor ON public.service_requests(doctor_id, status);
CREATE INDEX idx_service_requests_patient ON public.service_requests(patient_user_id);

-- 6. Seed default diseases
INSERT INTO public.diseases (name_ar, name_fr, sort_order) VALUES
  ('استشارة عامة','Consultation générale',1),
  ('ارتفاع ضغط الدم','Hypertension artérielle',2),
  ('السكري','Diabète',3),
  ('الإنفلونزا','Grippe',4),
  ('التهاب الحلق','Angine',5),
  ('الصداع النصفي','Migraine',6),
  ('آلام الظهر','Mal de dos',7),
  ('الربو','Asthme',8),
  ('التهاب المعدة','Gastrite',9),
  ('حساسية','Allergie',10);

-- 7. Seed default pricing rules (DZD)
INSERT INTO public.pricing_rules (service_type, base_fee, fee_per_km, fee_per_minute, emergency_multiplier, currency) VALUES
  ('clinic_visit', 1500, 0, 0, 1, 'DZD'),
  ('home_visit', 2500, 80, 5, 1, 'DZD'),
  ('sample_collection', 2000, 60, 0, 1, 'DZD'),
  ('ambulance_regular', 3000, 100, 0, 1, 'DZD'),
  ('ambulance_emergency', 5000, 150, 0, 1.5, 'DZD');
