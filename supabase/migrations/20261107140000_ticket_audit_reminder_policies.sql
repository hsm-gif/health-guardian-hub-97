-- P2 / S6 (docs/PLAN-PERFECTIONNEMENT.md), found while covering the
-- operational tables:
-- - ticket_messages: any account could post in the support ticket of
--   another account (replyToTicket writes with the user's session and the
--   ticket id it is given), and mark a message "internal" (admin notes);
-- - verification_audit_log: any account could add entries to the review
--   trail of another account's identity verification;
-- - appointment_reminders: the patient policy compared appointments.patient_id
--   (a patient record) with the account id, so patients never saw their
--   reminders.

DROP POLICY IF EXISTS "ticket_msg_insert" ON public.ticket_messages;
CREATE POLICY "ticket_msg_insert" ON public.ticket_messages FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_id
        AND (t.user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin'))
    )
    AND (NOT internal OR public.has_role(auth.uid(), 'platform_admin'))
  );

DROP POLICY IF EXISTS "Authenticated inserts audit" ON public.verification_audit_log;
CREATE POLICY "Authenticated inserts audit" ON public.verification_audit_log FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND (
      EXISTS (
        SELECT 1 FROM public.identity_verifications v
        WHERE v.id = verification_id AND v.user_id = auth.uid()
      )
      OR public.has_role(auth.uid(), 'platform_admin')
    )
  );

DROP POLICY IF EXISTS "Patients see their own reminders" ON public.appointment_reminders;
CREATE POLICY "Patients see their own reminders" ON public.appointment_reminders FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = appointment_id AND a.patient_id IS NOT NULL AND public.is_patient_owner(a.patient_id)
    )
  );
