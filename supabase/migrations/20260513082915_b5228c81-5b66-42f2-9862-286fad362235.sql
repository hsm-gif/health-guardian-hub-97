-- Allow lab staff to view and create patients (so samples can only be linked to registered patients)
CREATE POLICY "Lab staff view patients"
ON public.patients
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'lab_technician'::app_role) OR has_role(auth.uid(), 'clinic_admin'::app_role));

CREATE POLICY "Lab staff create patients"
ON public.patients
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'lab_technician'::app_role) OR has_role(auth.uid(), 'clinic_admin'::app_role));