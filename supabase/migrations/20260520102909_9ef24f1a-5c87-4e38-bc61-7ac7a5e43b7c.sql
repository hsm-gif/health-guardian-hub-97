
-- =========================================================
-- CHANTIER 1 — CIM-10 / CCAM
-- =========================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE public.medical_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  system text NOT NULL CHECK (system IN ('icd10','ccam')),
  code text NOT NULL,
  label_fr text NOT NULL,
  label_ar text,
  chapter text,
  parent_code text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (system, code)
);
CREATE INDEX idx_medical_codes_label_fr_trgm ON public.medical_codes USING gin (label_fr gin_trgm_ops);
CREATE INDEX idx_medical_codes_label_ar_trgm ON public.medical_codes USING gin (label_ar gin_trgm_ops);
CREATE INDEX idx_medical_codes_code ON public.medical_codes (system, code);

ALTER TABLE public.medical_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read medical codes" ON public.medical_codes
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Platform admin manages medical codes" ON public.medical_codes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.visit_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id uuid NOT NULL REFERENCES public.visits(id) ON DELETE CASCADE,
  code_system text NOT NULL CHECK (code_system IN ('icd10','ccam')),
  code text NOT NULL,
  label text,
  kind text NOT NULL CHECK (kind IN ('diagnosis_primary','diagnosis_secondary','procedure')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_visit_codes_visit ON public.visit_codes (visit_id);

ALTER TABLE public.visit_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages visit codes" ON public.visit_codes
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.visits v WHERE v.id = visit_id AND v.doctor_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.visits v WHERE v.id = visit_id AND v.doctor_id = auth.uid()));
CREATE POLICY "Patient reads own visit codes" ON public.visit_codes
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.visits v WHERE v.id = visit_id AND public.is_patient_owner(v.patient_id)));

-- =========================================================
-- CHANTIER 2 — Interactions médicamenteuses (table locale stricte)
-- =========================================================
CREATE TABLE public.drug_interaction_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_a text NOT NULL,
  drug_b text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('contraindicated','major','moderate','minor')),
  mechanism text,
  advice text,
  source text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (drug_a, drug_b)
);
CREATE INDEX idx_drug_interaction_a ON public.drug_interaction_rules (lower(drug_a));
CREATE INDEX idx_drug_interaction_b ON public.drug_interaction_rules (lower(drug_b));

ALTER TABLE public.drug_interaction_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read interactions" ON public.drug_interaction_rules
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Platform admin manages interactions" ON public.drug_interaction_rules
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(),'platform_admin'));

CREATE TABLE public.prescription_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id uuid NOT NULL,
  severity text NOT NULL CHECK (severity IN ('contraindicated','major','moderate','minor')),
  drug_a text NOT NULL,
  drug_b text NOT NULL,
  message text NOT NULL,
  acknowledged_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  acknowledged_at timestamptz,
  override_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_prescription_alerts_patient ON public.prescription_alerts (patient_id, created_at DESC);
CREATE INDEX idx_prescription_alerts_doctor ON public.prescription_alerts (doctor_id, created_at DESC);

ALTER TABLE public.prescription_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages prescription alerts" ON public.prescription_alerts
  FOR ALL TO authenticated
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);
CREATE POLICY "Patient reads own prescription alerts" ON public.prescription_alerts
  FOR SELECT TO authenticated
  USING (public.is_patient_owner(patient_id));

-- Seed interactions critiques courantes (paires symétriques)
INSERT INTO public.drug_interaction_rules (drug_a, drug_b, severity, mechanism, advice, source) VALUES
('warfarine','aspirine','major','Potentialisation effet anticoagulant','Éviter ou surveiller INR rapproché','BNPC'),
('warfarine','amiodarone','major','Inhibition métabolisme warfarine','Réduire dose warfarine de 30-50%, surveiller INR','BNPC'),
('warfarine','miconazole','contraindicated','Inhibition CYP, risque hémorragique majeur','Association formellement contre-indiquée','ANSM'),
('clopidogrel','omeprazole','moderate','Inhibition CYP2C19 réduit l''efficacité','Préférer pantoprazole','EMA'),
('simvastatine','clarithromycine','contraindicated','Risque de rhabdomyolyse','Interrompre statine pendant traitement','ANSM'),
('simvastatine','itraconazole','contraindicated','Risque de rhabdomyolyse','Association contre-indiquée','ANSM'),
('ibuprofene','warfarine','major','Risque hémorragique digestif','Éviter, préférer paracétamol','BNPC'),
('aspirine','ibuprofene','moderate','Compétition COX-1, antagonisme','Espacer prises de 2h','BNPC'),
('metformine','iode','major','Risque acidose lactique','Suspendre metformine 48h avant injection iodée','HAS'),
('tramadol','iSRS','major','Syndrome sérotoninergique','Surveillance étroite, éviter si possible','ANSM'),
('tramadol','fluoxetine','major','Syndrome sérotoninergique','Surveillance étroite','ANSM'),
('digoxine','amiodarone','major','Augmentation digoxinémie','Réduire dose digoxine de 50%','BNPC'),
('digoxine','verapamil','major','Augmentation digoxinémie','Surveillance ECG et digoxinémie','BNPC'),
('lithium','ibuprofene','major','Augmentation lithémie','Éviter AINS','BNPC'),
('lithium','diuretique','major','Augmentation lithémie','Surveillance lithémie rapprochée','BNPC'),
('methotrexate','triméthoprime','contraindicated','Toxicité hématologique majeure','Association contre-indiquée','ANSM'),
('methotrexate','AINS','major','Réduction clairance méthotrexate','Surveillance fonction rénale','BNPC'),
('ciclosporine','statines','major','Risque rhabdomyolyse','Doses statines réduites','BNPC'),
('IMAO','iSRS','contraindicated','Syndrome sérotoninergique grave','Délai 14 jours entre les deux','ANSM'),
('IMAO','tramadol','contraindicated','Syndrome sérotoninergique','Association formellement contre-indiquée','ANSM');

-- =========================================================
-- CHANTIER 3 — FHIR : tokens API clinique
-- =========================================================
CREATE TABLE public.clinic_api_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  label text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  token_prefix text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['fhir:read']::text[],
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_clinic_api_tokens_clinic ON public.clinic_api_tokens (clinic_id) WHERE revoked_at IS NULL;

ALTER TABLE public.clinic_api_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clinic admin manages api tokens" ON public.clinic_api_tokens
  FOR ALL TO authenticated
  USING (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['admin','super_admin']::clinic_member_role[]))
  WITH CHECK (public.clinic_member_has_role(clinic_id, auth.uid(), ARRAY['admin','super_admin']::clinic_member_role[]));

-- =========================================================
-- CHANTIER 4 — DICOM
-- =========================================================
INSERT INTO storage.buckets (id, name, public) VALUES ('dicom-files','dicom-files',false)
  ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.dicom_studies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinic_id uuid REFERENCES public.clinics(id) ON DELETE SET NULL,
  doctor_id uuid NOT NULL,
  study_uid text NOT NULL UNIQUE,
  study_date date,
  modality text,
  description text,
  instances_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_dicom_studies_patient ON public.dicom_studies (patient_id, study_date DESC);
CREATE TRIGGER trg_dicom_studies_updated BEFORE UPDATE ON public.dicom_studies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.dicom_studies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages dicom studies" ON public.dicom_studies
  FOR ALL TO authenticated
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);
CREATE POLICY "Patient reads own dicom studies" ON public.dicom_studies
  FOR SELECT TO authenticated
  USING (public.is_patient_owner(patient_id));

CREATE TABLE public.dicom_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  study_id uuid NOT NULL REFERENCES public.dicom_studies(id) ON DELETE CASCADE,
  series_uid text NOT NULL,
  sop_instance_uid text NOT NULL,
  storage_path text NOT NULL,
  frame_count integer NOT NULL DEFAULT 1,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (study_id, sop_instance_uid)
);
CREATE INDEX idx_dicom_instances_study ON public.dicom_instances (study_id, series_uid);

ALTER TABLE public.dicom_instances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Doctor manages dicom instances" ON public.dicom_instances
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.dicom_studies s WHERE s.id = study_id AND s.doctor_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.dicom_studies s WHERE s.id = study_id AND s.doctor_id = auth.uid()));
CREATE POLICY "Patient reads own dicom instances" ON public.dicom_instances
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.dicom_studies s WHERE s.id = study_id AND public.is_patient_owner(s.patient_id)));

-- Storage policies (dicom-files private bucket)
CREATE POLICY "Doctor uploads dicom" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dicom-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Doctor reads own dicom files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'dicom-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Doctor deletes own dicom files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'dicom-files' AND (storage.foldername(name))[1] = auth.uid()::text);

-- =========================================================
-- CHANTIER 5 — Audit log médical (append-only)
-- =========================================================
CREATE TABLE public.medical_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_role text,
  clinic_id uuid,
  patient_id uuid,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  before jsonb,
  after jsonb,
  reason text,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_medical_audit_patient ON public.medical_audit_log (patient_id, created_at DESC);
CREATE INDEX idx_medical_audit_actor ON public.medical_audit_log (actor_id, created_at DESC);
CREATE INDEX idx_medical_audit_clinic ON public.medical_audit_log (clinic_id, created_at DESC);
CREATE INDEX idx_medical_audit_action ON public.medical_audit_log (action, created_at DESC);

ALTER TABLE public.medical_audit_log ENABLE ROW LEVEL SECURITY;

-- Append-only : pas d'UPDATE / DELETE possible côté client (aucune policy)
CREATE POLICY "Doctor reads own audit entries" ON public.medical_audit_log
  FOR SELECT TO authenticated
  USING (actor_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.patients p WHERE p.id = medical_audit_log.patient_id AND p.doctor_id = auth.uid()
  ));
CREATE POLICY "Patient reads own audit entries" ON public.medical_audit_log
  FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.is_patient_owner(patient_id));
CREATE POLICY "Platform admin reads all audit" ON public.medical_audit_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'platform_admin'));

-- SECURITY DEFINER logger
CREATE OR REPLACE FUNCTION public.log_medical_audit(
  _action text,
  _patient_id uuid DEFAULT NULL,
  _clinic_id uuid DEFAULT NULL,
  _resource_type text DEFAULT NULL,
  _resource_id text DEFAULT NULL,
  _before jsonb DEFAULT NULL,
  _after jsonb DEFAULT NULL,
  _reason text DEFAULT NULL,
  _ip text DEFAULT NULL,
  _user_agent text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  INSERT INTO public.medical_audit_log
    (actor_id, clinic_id, patient_id, action, resource_type, resource_id, before, after, reason, ip, user_agent)
  VALUES
    (auth.uid(), _clinic_id, _patient_id, _action, _resource_type, _resource_id, _before, _after, _reason, _ip, _user_agent)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

-- Generic trigger function for medical entities
CREATE OR REPLACE FUNCTION public.medical_audit_trigger_fn()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_patient uuid;
  v_action text;
  v_resource_id text;
BEGIN
  v_action := TG_OP || '_' || TG_TABLE_NAME;
  IF TG_OP = 'DELETE' THEN
    v_resource_id := (row_to_json(OLD)->>'id');
    v_patient := COALESCE((row_to_json(OLD)->>'patient_id')::uuid, NULL);
    INSERT INTO public.medical_audit_log (actor_id, patient_id, action, resource_type, resource_id, before)
    VALUES (auth.uid(), v_patient, v_action, TG_TABLE_NAME, v_resource_id, to_jsonb(OLD));
    RETURN OLD;
  ELSE
    v_resource_id := (row_to_json(NEW)->>'id');
    v_patient := COALESCE((row_to_json(NEW)->>'patient_id')::uuid, NULL);
    INSERT INTO public.medical_audit_log (actor_id, patient_id, action, resource_type, resource_id, before, after)
    VALUES (auth.uid(), v_patient, v_action, TG_TABLE_NAME, v_resource_id,
            CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,
            to_jsonb(NEW));
    RETURN NEW;
  END IF;
END $$;

CREATE TRIGGER medical_audit_visits AFTER INSERT OR UPDATE OR DELETE ON public.visits
  FOR EACH ROW EXECUTE FUNCTION public.medical_audit_trigger_fn();
CREATE TRIGGER medical_audit_visit_codes AFTER INSERT OR UPDATE OR DELETE ON public.visit_codes
  FOR EACH ROW EXECUTE FUNCTION public.medical_audit_trigger_fn();
CREATE TRIGGER medical_audit_dicom_studies AFTER INSERT OR UPDATE OR DELETE ON public.dicom_studies
  FOR EACH ROW EXECUTE FUNCTION public.medical_audit_trigger_fn();
CREATE TRIGGER medical_audit_prescription_alerts AFTER INSERT OR UPDATE ON public.prescription_alerts
  FOR EACH ROW EXECUTE FUNCTION public.medical_audit_trigger_fn();

-- =========================================================
-- Seed minimal CIM-10 / CCAM (les codes courants — l'import exhaustif passera par le hook admin)
-- =========================================================
INSERT INTO public.medical_codes (system, code, label_fr, chapter) VALUES
('icd10','A00','Choléra','I - Maladies infectieuses'),
('icd10','A09','Diarrhée et gastro-entérite d''origine infectieuse','I - Maladies infectieuses'),
('icd10','B34.9','Infection virale, sans précision','I - Maladies infectieuses'),
('icd10','E11','Diabète sucré non insulinodépendant','IV - Endocrinien'),
('icd10','E10','Diabète sucré insulinodépendant','IV - Endocrinien'),
('icd10','E78.0','Hypercholestérolémie pure','IV - Endocrinien'),
('icd10','F32','Épisodes dépressifs','V - Mentaux'),
('icd10','F41.1','Anxiété généralisée','V - Mentaux'),
('icd10','G43','Migraine','VI - Système nerveux'),
('icd10','H10','Conjonctivite','VII - Œil'),
('icd10','H66','Otite moyenne','VIII - Oreille'),
('icd10','I10','Hypertension essentielle','IX - Circulatoire'),
('icd10','I20','Angine de poitrine','IX - Circulatoire'),
('icd10','I21','Infarctus aigu du myocarde','IX - Circulatoire'),
('icd10','I50','Insuffisance cardiaque','IX - Circulatoire'),
('icd10','J00','Rhinopharyngite aiguë','X - Respiratoire'),
('icd10','J06','Infections aiguës voies respiratoires supérieures','X - Respiratoire'),
('icd10','J18','Pneumopathie, micro-organisme non précisé','X - Respiratoire'),
('icd10','J45','Asthme','X - Respiratoire'),
('icd10','K21','Reflux gastro-œsophagien','XI - Digestif'),
('icd10','K29','Gastrite et duodénite','XI - Digestif'),
('icd10','K59.0','Constipation','XI - Digestif'),
('icd10','L20','Dermatite atopique','XII - Peau'),
('icd10','M54','Dorsalgies','XIII - Ostéo-musculaire'),
('icd10','M79.1','Myalgie','XIII - Ostéo-musculaire'),
('icd10','N39.0','Infection urinaire','XIV - Génito-urinaire'),
('icd10','O80','Accouchement unique par voie naturelle','XV - Grossesse'),
('icd10','R05','Toux','XVIII - Symptômes'),
('icd10','R10','Douleurs abdominales','XVIII - Symptômes'),
('icd10','R50','Fièvre','XVIII - Symptômes'),
('icd10','R51','Céphalée','XVIII - Symptômes'),
('icd10','Z00','Examen médical général','XXI - Recours services santé')
ON CONFLICT (system, code) DO NOTHING;

INSERT INTO public.medical_codes (system, code, label_fr, chapter) VALUES
('ccam','BLQP002','Échographie cardiaque transthoracique','04 - Cardiologie'),
('ccam','DEQP003','Électrocardiographie 12 dérivations','04 - Cardiologie'),
('ccam','HBQK002','Examen bucco-dentaire','07 - Stomatologie'),
('ccam','JKHP002','Échographie rein et vessie','08 - Néphrologie'),
('ccam','JVJF001','Pose stérilet','09 - Gynécologie'),
('ccam','LBLD001','Suture plaie cuir chevelu','11 - Traumatologie'),
('ccam','QZHA002','Pansement simple','16 - Soins infirmiers'),
('ccam','YYYY020','Consultation médecine générale','00 - Consultations'),
('ccam','YYYY028','Consultation spécialiste','00 - Consultations')
ON CONFLICT (system, code) DO NOTHING;
