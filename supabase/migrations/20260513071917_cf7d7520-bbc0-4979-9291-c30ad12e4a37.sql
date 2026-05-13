-- Billing codes catalog
CREATE TABLE public.billing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label_fr text NOT NULL,
  label_ar text,
  category text,
  unit_price numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.billing_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View active billing codes" ON public.billing_codes
  FOR SELECT TO authenticated USING (active = true OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Admins manage billing codes" ON public.billing_codes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'clinic_admin'));

-- Lab samples
CREATE TABLE public.lab_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sample_code text NOT NULL UNIQUE,
  patient_id uuid,
  patient_name text NOT NULL,
  test_type text NOT NULL,
  tube_color text,
  urgency text NOT NULL DEFAULT 'normal',
  status text NOT NULL DEFAULT 'collected',
  technician_id uuid,
  collected_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_samples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage samples" ON public.lab_samples
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Patient views own samples" ON public.lab_samples
  FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.is_patient_owner(patient_id));

-- Invoices
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  patient_id uuid,
  patient_name text NOT NULL,
  patient_phone text,
  sample_id uuid REFERENCES public.lab_samples(id) ON DELETE SET NULL,
  subtotal numeric NOT NULL DEFAULT 0,
  tax numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  status text NOT NULL DEFAULT 'pending',
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage invoices" ON public.invoices
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Patient views own invoices" ON public.invoices
  FOR SELECT TO authenticated
  USING (patient_id IS NOT NULL AND public.is_patient_owner(patient_id));

-- Invoice items
CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  billing_code_id uuid REFERENCES public.billing_codes(id) ON DELETE SET NULL,
  code text NOT NULL,
  label text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage invoice items" ON public.invoice_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Patient views own invoice items" ON public.invoice_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.id = invoice_items.invoice_id
      AND i.patient_id IS NOT NULL
      AND public.is_patient_owner(i.patient_id)
  ));

-- Payments
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'DZD',
  method text NOT NULL DEFAULT 'cash',
  status text NOT NULL DEFAULT 'completed',
  reference text,
  notes text,
  recorded_by uuid,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lab staff manage payments" ON public.payments
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'lab_technician') OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Patient views own payments" ON public.payments
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.id = payments.invoice_id
      AND i.patient_id IS NOT NULL
      AND public.is_patient_owner(i.patient_id)
  ));

-- Label templates
CREATE TABLE public.label_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  width_mm numeric NOT NULL DEFAULT 50,
  height_mm numeric NOT NULL DEFAULT 30,
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.label_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View active templates" ON public.label_templates
  FOR SELECT TO authenticated USING (active = true OR public.has_role(auth.uid(), 'clinic_admin'));
CREATE POLICY "Admins manage label templates" ON public.label_templates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'clinic_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'clinic_admin'));

CREATE TRIGGER trg_billing_codes_updated BEFORE UPDATE ON public.billing_codes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_lab_samples_updated BEFORE UPDATE ON public.lab_samples
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_invoices_updated BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_label_templates_updated BEFORE UPDATE ON public.label_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_lab_samples_patient ON public.lab_samples(patient_id);
CREATE INDEX idx_lab_samples_status ON public.lab_samples(status);
CREATE INDEX idx_invoices_patient ON public.invoices(patient_id);
CREATE INDEX idx_invoices_status ON public.invoices(status);
CREATE INDEX idx_invoice_items_invoice ON public.invoice_items(invoice_id);
CREATE INDEX idx_payments_invoice ON public.payments(invoice_id);

INSERT INTO public.label_templates (name, width_mm, height_mm, is_default, fields)
VALUES (
  'Étiquette tube 50x30',
  50, 30, true,
  '[
    {"id":"qr","type":"qr","x":2,"y":2,"size":26,"source":"sample_code"},
    {"id":"name","type":"text","x":30,"y":4,"fontSize":8,"source":"patient_name","label":"Patient"},
    {"id":"test","type":"text","x":30,"y":12,"fontSize":7,"source":"test_type","label":"Test"},
    {"id":"date","type":"text","x":30,"y":19,"fontSize":6,"source":"collected_at","label":"Date"},
    {"id":"code","type":"text","x":30,"y":25,"fontSize":6,"source":"sample_code","label":"ID"}
  ]'::jsonb
);

INSERT INTO public.billing_codes (code, label_fr, label_ar, category, unit_price) VALUES
  ('B-NFS', 'Numération Formule Sanguine (NFS)', 'تعداد الدم الكامل', 'Hématologie', 800),
  ('B-GLY', 'Glycémie à jeun', 'سكر الدم', 'Biochimie', 400),
  ('B-CHO', 'Cholestérol total', 'الكوليسترول الكلي', 'Biochimie', 500),
  ('B-TRI', 'Triglycérides', 'الدهون الثلاثية', 'Biochimie', 500),
  ('B-CRE', 'Créatinine', 'الكرياتينين', 'Biochimie', 450),
  ('B-URE', 'Urée', 'البولينا', 'Biochimie', 400),
  ('B-TSH', 'TSH', 'هرمون الغدة الدرقية', 'Hormonologie', 1500),
  ('B-CRP', 'CRP', 'البروتين التفاعلي', 'Inflammation', 700),
  ('B-VIH', 'Sérologie VIH', 'فحص فيروس نقص المناعة', 'Sérologie', 1800),
  ('B-PCR', 'PCR COVID-19', 'فحص كوفيد-19', 'PCR', 6000);