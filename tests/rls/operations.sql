-- P2 / S6 lot 4 (docs/PLAN-PERFECTIONNEMENT.md): operational data with
-- personal details. Appointment reminders, waiting lists and offers, the
-- clinic's waiting room and SMS, clinic API tokens, webhooks, devices,
-- consent history, AI usage, visit codes, support messages and the identity
-- review trail. Fixes of migration 20261107140000 (support tickets, review
-- trail, patient reminders) included.
-- Self-contained, rolled back. Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

-- The first account of an empty base becomes platform admin: created first.
INSERT INTO auth.users (id, email) VALUES
  ('fa000000-0000-4000-8000-0000000000ad', 'admin@ops.test'),
  ('fa000000-0000-4000-8000-0000000000d1', 'doctor@ops.test'),
  ('fa000000-0000-4000-8000-0000000000d2', 'other-doctor@ops.test'),
  ('fa000000-0000-4000-8000-0000000000b1', 'patient@ops.test'),
  ('fa000000-0000-4000-8000-0000000000b2', 'other-patient@ops.test'),
  ('fa000000-0000-4000-8000-0000000000e1', 'manager@ops.test'),
  ('fa000000-0000-4000-8000-0000000000e2', 'staff@ops.test'),
  ('fa000000-0000-4000-8000-0000000000e3', 'outsider@ops.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('fa000000-0000-4000-8000-0000000000ad', 'platform_admin'),
  ('fa000000-0000-4000-8000-0000000000d1', 'doctor'),
  ('fa000000-0000-4000-8000-0000000000d2', 'doctor'),
  ('fa000000-0000-4000-8000-0000000000b1', 'patient'),
  ('fa000000-0000-4000-8000-0000000000b2', 'patient')
ON CONFLICT DO NOTHING;

INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('fb000000-0000-4000-8000-000000000001', 'clinique-rls-ops', 'fa000000-0000-4000-8000-0000000000e1', 'Clinique RLS');
INSERT INTO public.clinic_members (clinic_id, user_id, role) VALUES
  ('fb000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-0000000000e1', 'admin'),
  ('fb000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-0000000000e2', 'staff')
ON CONFLICT DO NOTHING;

INSERT INTO public.patients (id, doctor_id, user_id, full_name) VALUES
  ('fb000000-0000-4000-8000-000000000002', 'fa000000-0000-4000-8000-0000000000d1',
   'fa000000-0000-4000-8000-0000000000b1', 'Patient RLS ops');
INSERT INTO public.appointments (id, doctor_id, patient_id, patient_name, patient_phone, requested_at, status, service_type)
VALUES ('fb000000-0000-4000-8000-000000000003', 'fa000000-0000-4000-8000-0000000000d1',
  'fb000000-0000-4000-8000-000000000002', 'Patient RLS ops', '0661000004', now() + interval '3 days',
  'pending', 'clinic_visit');
INSERT INTO public.appointment_reminders (appointment_id, kind, scheduled_at) VALUES
  ('fb000000-0000-4000-8000-000000000003', 'custom', now() + interval '2 days');
INSERT INTO public.visits (id, patient_id, doctor_id) VALUES
  ('fb000000-0000-4000-8000-000000000004', 'fb000000-0000-4000-8000-000000000002', 'fa000000-0000-4000-8000-0000000000d1');
INSERT INTO public.visit_codes (visit_id, code_system, code, kind) VALUES
  ('fb000000-0000-4000-8000-000000000004', 'icd10', 'J00', 'diagnosis_primary');
INSERT INTO public.waitlist_entries (id, doctor_id, patient_id, patient_name, patient_phone) VALUES
  ('fb000000-0000-4000-8000-000000000005', 'fa000000-0000-4000-8000-0000000000d1',
   'fa000000-0000-4000-8000-0000000000b1', 'Patient RLS ops', '0661000004');
INSERT INTO public.waitlist_offers (waitlist_entry_id, doctor_id, slot_at) VALUES
  ('fb000000-0000-4000-8000-000000000005', 'fa000000-0000-4000-8000-0000000000d1', now() + interval '1 day');
INSERT INTO public.waiting_room_queue (clinic_id, ticket_number, patient_name) VALUES
  ('fb000000-0000-4000-8000-000000000001', 9001, 'Patient RLS ops');
INSERT INTO public.sms_messages (clinic_id, to_phone, body, created_by) VALUES
  ('fb000000-0000-4000-8000-000000000001', '0661000004', 'Rappel RLS', 'fa000000-0000-4000-8000-0000000000e1');
INSERT INTO public.clinic_api_tokens (clinic_id, label, token_hash, token_prefix) VALUES
  ('fb000000-0000-4000-8000-000000000001', 'Jeton RLS', 'hash-rls-ops', 'rlsop');
INSERT INTO public.webhook_endpoints (id, owner_user_id, url, secret) VALUES
  ('fb000000-0000-4000-8000-000000000006', 'fa000000-0000-4000-8000-0000000000d1', 'https://example.test/hook', 'secret-rls');
INSERT INTO public.webhook_deliveries (endpoint_id, event_type, payload) VALUES
  ('fb000000-0000-4000-8000-000000000006', 'appointment.created', '{}');
INSERT INTO public.user_devices (id, user_id, name) VALUES
  ('fb000000-0000-4000-8000-000000000007', 'fa000000-0000-4000-8000-0000000000d1', 'Poste RLS');
INSERT INTO public.consent_events (user_id, purpose, granted) VALUES
  ('fa000000-0000-4000-8000-0000000000b1', 'research', true);
INSERT INTO public.ai_usage_logs (user_id, feature) VALUES
  ('fa000000-0000-4000-8000-0000000000d1', 'rls_feature');
INSERT INTO public.support_tickets (id, user_id, subject) VALUES
  ('fb000000-0000-4000-8000-000000000008', 'fa000000-0000-4000-8000-0000000000b1', 'Aide RLS ops');
INSERT INTO public.ticket_messages (ticket_id, author_id, body, internal) VALUES
  ('fb000000-0000-4000-8000-000000000008', 'fa000000-0000-4000-8000-0000000000ad', 'Note interne', true);
INSERT INTO public.identity_verifications (id, user_id, role_at_submission, id_document_type) VALUES
  ('fb000000-0000-4000-8000-000000000009', 'fa000000-0000-4000-8000-0000000000d1', 'doctor', 'cni');

CREATE FUNCTION public.rls_ops_seen() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('rem%s code%s wait%s offer%s room%s sms%s token%s hook%s deliv%s dev%s consent%s ai%s note%s',
    -- The agenda trigger adds its own reminders: present or not.
    (SELECT least(count(*), 1) FROM public.appointment_reminders WHERE appointment_id = 'fb000000-0000-4000-8000-000000000003'),
    (SELECT count(*) FROM public.visit_codes WHERE visit_id = 'fb000000-0000-4000-8000-000000000004'),
    (SELECT count(*) FROM public.waitlist_entries WHERE id = 'fb000000-0000-4000-8000-000000000005'),
    (SELECT count(*) FROM public.waitlist_offers WHERE waitlist_entry_id = 'fb000000-0000-4000-8000-000000000005'),
    (SELECT count(*) FROM public.waiting_room_queue WHERE clinic_id = 'fb000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.sms_messages WHERE clinic_id = 'fb000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.clinic_api_tokens WHERE clinic_id = 'fb000000-0000-4000-8000-000000000001'),
    (SELECT count(*) FROM public.webhook_endpoints WHERE id = 'fb000000-0000-4000-8000-000000000006'),
    (SELECT count(*) FROM public.webhook_deliveries WHERE endpoint_id = 'fb000000-0000-4000-8000-000000000006'),
    (SELECT count(*) FROM public.user_devices WHERE id = 'fb000000-0000-4000-8000-000000000007'),
    (SELECT count(*) FROM public.consent_events WHERE user_id = 'fa000000-0000-4000-8000-0000000000b1'),
    (SELECT count(*) FROM public.ai_usage_logs WHERE feature = 'rls_feature'),
    (SELECT count(*) FROM public.ticket_messages WHERE ticket_id = 'fb000000-0000-4000-8000-000000000008'));
$$;
GRANT EXECUTE ON FUNCTION public.rls_ops_seen() TO authenticated;
CREATE FUNCTION public.rls_ops_expect(_who text, _expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE seen text := public.rls_ops_seen();
BEGIN
  IF seen <> _expected THEN
    RAISE EXCEPTION 'FAIL %: sees [%], expected [%]', _who, seen, _expected;
  END IF;
  RAISE NOTICE 'PASS %: sees [%]', _who, seen;
END $$;
GRANT EXECUTE ON FUNCTION public.rls_ops_expect(text, text) TO authenticated;

-- ---------- Reads ----------
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('doctor: reminders, codes, waiting list, own webhooks, devices and AI usage',
  'rem1 code1 wait1 offer1 room0 sms0 token0 hook1 deliv1 dev1 consent0 ai1 note0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('patient: own reminders, codes, waiting list, consents; not the internal note',
  'rem1 code1 wait1 offer1 room0 sms0 token0 hook0 deliv0 dev0 consent1 ai0 note0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('clinic admin: waiting room, SMS and API tokens of the clinic',
  'rem0 code0 wait0 offer0 room1 sms1 token1 hook0 deliv0 dev0 consent0 ai0 note0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('clinic staff: waiting room and SMS, not the API tokens',
  'rem0 code0 wait0 offer0 room1 sms1 token0 hook0 deliv0 dev0 consent0 ai0 note0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000e3","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('outsider: nothing', 'rem0 code0 wait0 offer0 room0 sms0 token0 hook0 deliv0 dev0 consent0 ai0 note0');

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000d2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
SELECT public.rls_ops_expect('other doctor: nothing', 'rem0 code0 wait0 offer0 room0 sms0 token0 hook0 deliv0 dev0 consent0 ai0 note0');

-- ---------- Writes ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.ticket_messages (ticket_id, author_id, body)
    VALUES ('fb000000-0000-4000-8000-000000000008', auth.uid(), 'Intrusion');
    RAISE EXCEPTION 'FAIL other patient: posted in the support ticket of another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.verification_audit_log (verification_id, actor_id, action)
    VALUES ('fb000000-0000-4000-8000-000000000009', auth.uid(), 'ai_analyzed');
    RAISE EXCEPTION 'FAIL other patient: wrote in the review trail of another account';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.sms_messages (clinic_id, to_phone, body, created_by)
    VALUES ('fb000000-0000-4000-8000-000000000001', '0661000005', 'Spam', auth.uid());
    RAISE EXCEPTION 'FAIL other patient: sent an SMS from a clinic';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS other patient: no message in a ticket, review trail or clinic SMS of someone else';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.ticket_messages (ticket_id, author_id, body)
  VALUES ('fb000000-0000-4000-8000-000000000008', auth.uid(), 'Merci');
  BEGIN
    INSERT INTO public.ticket_messages (ticket_id, author_id, body, internal)
    VALUES ('fb000000-0000-4000-8000-000000000008', auth.uid(), 'Fausse note interne', true);
    RAISE EXCEPTION 'FAIL patient: wrote an internal note';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS patient: answers in their own ticket, no internal note';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.verification_audit_log (verification_id, actor_id, action)
  VALUES ('fb000000-0000-4000-8000-000000000009', auth.uid(), 'submitted');
  RAISE NOTICE 'PASS doctor: records the submission of their own verification';
END $$;

ROLLBACK;
