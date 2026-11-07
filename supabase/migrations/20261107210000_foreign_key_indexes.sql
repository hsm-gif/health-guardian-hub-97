-- P5 / A3 (docs/PLAN-PERFECTIONNEMENT.md): indexes on the foreign keys the
-- application filters by (a doctor's visits, the lines of a prescription,
-- the results of a test, the messages of a ticket…) and that the RLS
-- policies evaluate. 129 foreign keys had no index; these are the ones on a
-- query or policy path. Without them, each read scans the whole table once
-- the volume grows, and deleting a parent row scans the child table.
-- Measured on generated data: docs/MISE-EN-PRODUCTION.md, row 58.

-- Clinical record
CREATE INDEX IF NOT EXISTS idx_visits_doctor ON public.visits (doctor_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor ON public.prescriptions (doctor_id);
CREATE INDEX IF NOT EXISTS idx_medical_history_doctor ON public.medical_history (doctor_id);
CREATE INDEX IF NOT EXISTS idx_medical_files_doctor ON public.medical_files (doctor_id);
CREATE INDEX IF NOT EXISTS idx_medical_files_visit ON public.medical_files (visit_id);
CREATE INDEX IF NOT EXISTS idx_scribe_sessions_visit ON public.scribe_sessions (visit_id);
CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription ON public.prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS idx_prescription_alerts_prescription ON public.prescription_alerts (prescription_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_patient ON public.service_requests (patient_id);
CREATE INDEX IF NOT EXISTS idx_visit_private_notes_doctor ON public.visit_private_notes (doctor_id);
CREATE INDEX IF NOT EXISTS idx_patient_record_shares_granted_by ON public.patient_record_shares (granted_by);
CREATE INDEX IF NOT EXISTS idx_dicom_studies_clinic ON public.dicom_studies (clinic_id);
CREATE INDEX IF NOT EXISTS idx_waitlist_entries_patient ON public.waitlist_entries (patient_id);
CREATE INDEX IF NOT EXISTS idx_waitlist_offers_entry ON public.waitlist_offers (waitlist_entry_id);

-- Laboratory
CREATE INDEX IF NOT EXISTS idx_invoices_sample ON public.invoices (sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_results_test ON public.lab_results (test_id);
CREATE INDEX IF NOT EXISTS idx_lab_sample_tests_test ON public.lab_sample_tests (test_id);
CREATE INDEX IF NOT EXISTS idx_lab_panel_tests_test ON public.lab_panel_tests (test_id);
CREATE INDEX IF NOT EXISTS idx_lab_critical_alerts_patient ON public.lab_critical_alerts (patient_id);
CREATE INDEX IF NOT EXISTS idx_lab_critical_alerts_sample ON public.lab_critical_alerts (sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_critical_alerts_result ON public.lab_critical_alerts (result_id);
CREATE INDEX IF NOT EXISTS idx_lab_analyzer_messages_analyzer ON public.lab_analyzer_messages (analyzer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lab_analyzer_messages_sample ON public.lab_analyzer_messages (matched_sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_micro_isolates_sample ON public.lab_micro_isolates (sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_micro_susceptibilities_sample ON public.lab_micro_susceptibilities (sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_blood_group_determinations_sample ON public.lab_blood_group_determinations (sample_id);
CREATE INDEX IF NOT EXISTS idx_lab_qc_materials_test ON public.lab_qc_materials (test_id);
CREATE INDEX IF NOT EXISTS idx_lab_qc_results_clinic ON public.lab_qc_results (clinic_id);
CREATE INDEX IF NOT EXISTS idx_lab_reagents_clinic ON public.lab_reagents (clinic_id);
CREATE INDEX IF NOT EXISTS idx_lab_reagent_movements_clinic ON public.lab_reagent_movements (clinic_id);
CREATE INDEX IF NOT EXISTS idx_lab_print_jobs_agent ON public.lab_print_jobs (agent_id);

-- Support, verification, messaging
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON public.ticket_messages (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_verification_audit_log_verification ON public.verification_audit_log (verification_id);
CREATE INDEX IF NOT EXISTS idx_conversations_clinic ON public.conversations (clinic_id);

-- Stock, epidemiology
CREATE INDEX IF NOT EXISTS idx_inventory_lots_clinic ON public.inventory_lots (clinic_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_lot ON public.inventory_movements (lot_id);
CREATE INDEX IF NOT EXISTS idx_epi_alerts_rule ON public.epi_alerts (rule_id);
CREATE INDEX IF NOT EXISTS idx_appointment_reminders_sms ON public.appointment_reminders (sms_message_id);
CREATE INDEX IF NOT EXISTS idx_content_validations_validator ON public.content_validations (validated_by);
