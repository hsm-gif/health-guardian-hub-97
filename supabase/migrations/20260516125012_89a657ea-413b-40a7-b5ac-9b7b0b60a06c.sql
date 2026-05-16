-- Expenses
CREATE TABLE public.clinic_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  category text NOT NULL DEFAULT 'other',
  label text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'cash',
  supplier_name text,
  reference text,
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_clinic_expenses_clinic_date ON public.clinic_expenses(clinic_id, expense_date DESC);
ALTER TABLE public.clinic_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic managers manage expenses"
ON public.clinic_expenses FOR ALL TO authenticated
USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]));

CREATE POLICY "Clinic staff view expenses"
ON public.clinic_expenses FOR SELECT TO authenticated
USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role,'staff'::clinic_member_role]));

CREATE TRIGGER trg_clinic_expenses_updated
BEFORE UPDATE ON public.clinic_expenses
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Revenues
CREATE TABLE public.clinic_revenues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  category text NOT NULL DEFAULT 'consultation',
  label text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'DZD',
  revenue_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'cash',
  patient_name text,
  reference text,
  notes text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_clinic_revenues_clinic_date ON public.clinic_revenues(clinic_id, revenue_date DESC);
ALTER TABLE public.clinic_revenues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clinic managers manage revenues"
ON public.clinic_revenues FOR ALL TO authenticated
USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]))
WITH CHECK (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role]));

CREATE POLICY "Clinic staff view revenues"
ON public.clinic_revenues FOR SELECT TO authenticated
USING (clinic_member_has_role(clinic_id, auth.uid(), ARRAY['super_admin'::clinic_member_role,'admin'::clinic_member_role,'manager'::clinic_member_role,'staff'::clinic_member_role]));

CREATE TRIGGER trg_clinic_revenues_updated
BEFORE UPDATE ON public.clinic_revenues
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();