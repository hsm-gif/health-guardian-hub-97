ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS teleconsultation_id uuid
  REFERENCES public.teleconsultations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_teleconsultation
  ON public.payment_transactions(teleconsultation_id);

-- Allow doctors to read transactions tied to their teleconsultations
DROP POLICY IF EXISTS "Doctors view payments for their teleconsultations"
  ON public.payment_transactions;
CREATE POLICY "Doctors view payments for their teleconsultations"
  ON public.payment_transactions
  FOR SELECT
  TO authenticated
  USING (
    teleconsultation_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.teleconsultations tc
      WHERE tc.id = payment_transactions.teleconsultation_id
        AND tc.doctor_id = auth.uid()
    )
  );