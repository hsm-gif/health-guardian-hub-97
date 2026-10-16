-- Laboratory L5 (migration 20261016180000_lab_printing.sql): shared printers,
-- print agents and jobs stay within their lab; agents' keys are never read;
-- only the server claims jobs, each once. Self-contained, rolled back.
-- Run with: npm run test:rls
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('c1000000-0000-4000-8000-0000000000a1', 'print-tech-a@lab.test'),
  ('c1000000-0000-4000-8000-0000000000b1', 'print-tech-b@lab.test');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('c1000000-0000-4000-8000-0000000000a1', 'lab_technician'),
  ('c1000000-0000-4000-8000-0000000000b1', 'lab_technician');
INSERT INTO public.clinics (id, slug, owner_id, name) VALUES
  ('c2000000-0000-4000-8000-00000000000a', 'print-labo-a', 'c1000000-0000-4000-8000-0000000000a1', 'Labo A'),
  ('c2000000-0000-4000-8000-00000000000b', 'print-labo-b', 'c1000000-0000-4000-8000-0000000000b1', 'Labo B');
INSERT INTO public.lab_print_agents (id, clinic_id, name, key_hash, created_by) VALUES
  ('c3000000-0000-4000-8000-00000000000a', 'c2000000-0000-4000-8000-00000000000a', 'Poste A', 'print-hash-a', 'c1000000-0000-4000-8000-0000000000a1'),
  ('c3000000-0000-4000-8000-00000000000b', 'c2000000-0000-4000-8000-00000000000b', 'Poste B', 'print-hash-b', 'c1000000-0000-4000-8000-0000000000b1');
INSERT INTO public.lab_printers (id, clinic_id, name, kind, language, connection, host, agent_id) VALUES
  ('c4000000-0000-4000-8000-00000000000a', 'c2000000-0000-4000-8000-00000000000a', 'Zebra A', 'label', 'zpl', 'network', '192.168.1.50', 'c3000000-0000-4000-8000-00000000000a'),
  ('c4000000-0000-4000-8000-00000000000b', 'c2000000-0000-4000-8000-00000000000b', 'Zebra B', 'label', 'zpl', 'network', '192.168.2.50', 'c3000000-0000-4000-8000-00000000000b');

-- ---------- Technician of lab A ----------
SELECT set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_printers) <> 1 OR (SELECT count(*) FROM public.lab_print_agents) <> 1 THEN
    RAISE EXCEPTION 'FAIL lab A: sees printers or agents of another lab';
  END IF;
  BEGIN
    PERFORM key_hash FROM public.lab_print_agents;
    RAISE EXCEPTION 'FAIL lab A: reads the agent key hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_printers (clinic_id, name, kind, language, connection, host, agent_id)
    VALUES ('c2000000-0000-4000-8000-00000000000a', 'Pirate', 'label', 'zpl', 'network', '10.0.0.1', 'c3000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL lab A: attached its printer to the agent of lab B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS printers and agents: each lab its own, keys never readable';
END $$;

DO $$ BEGIN
  BEGIN
    INSERT INTO public.lab_print_jobs (clinic_id, printer_id, kind, payload)
    VALUES ('c2000000-0000-4000-8000-00000000000a', 'c4000000-0000-4000-8000-00000000000b', 'tube_label', 'eA==');
    RAISE EXCEPTION 'FAIL jobs: sent to the printer of another lab';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.lab_print_jobs (clinic_id, printer_id, kind, payload, status)
    VALUES ('c2000000-0000-4000-8000-00000000000a', 'c4000000-0000-4000-8000-00000000000a', 'tube_label', 'eA==', 'done');
    RAISE EXCEPTION 'FAIL jobs: inserted as already printed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.lab_print_jobs (clinic_id, printer_id, kind, payload)
  VALUES ('c2000000-0000-4000-8000-00000000000a', 'c4000000-0000-4000-8000-00000000000a', 'tube_label', 'eA==');
  RAISE NOTICE 'PASS jobs: queued only on the lab''s own printers, as waiting';
END $$;

DO $$ BEGIN
  BEGIN
    PERFORM public.claim_lab_print_jobs('c3000000-0000-4000-8000-00000000000a', 10);
    RAISE EXCEPTION 'FAIL claim: a signed-in user claimed jobs';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF public.next_lab_ticket_number('c2000000-0000-4000-8000-00000000000a') <> 1
     OR public.next_lab_ticket_number('c2000000-0000-4000-8000-00000000000a') <> 2 THEN
    RAISE EXCEPTION 'FAIL tickets: numbers are not consecutive';
  END IF;
  BEGIN
    PERFORM public.next_lab_ticket_number('c2000000-0000-4000-8000-00000000000b');
    RAISE EXCEPTION 'FAIL tickets: numbered for another lab';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS claim reserved to the server; waiting tickets numbered per lab';
END $$;

-- ---------- Lab B sees nothing of lab A's jobs ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '{"sub":"c1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.lab_print_jobs) <> 0 THEN
    RAISE EXCEPTION 'FAIL lab B: sees the print jobs (patient identity) of lab A';
  END IF;
  BEGIN
    PERFORM public.set_lab_print_job_status((SELECT id FROM public.lab_print_jobs LIMIT 1), 'cancelled');
  EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value OR null_value_not_allowed THEN NULL;
  END;
  RAISE NOTICE 'PASS lab B: sees and cancels none of lab A''s jobs';
END $$;

-- ---------- The server claims each job once ----------
RESET ROLE;
DO $$ DECLARE n1 int; n2 int; BEGIN
  SELECT count(*) INTO n1 FROM public.claim_lab_print_jobs('c3000000-0000-4000-8000-00000000000a', 10);
  SELECT count(*) INTO n2 FROM public.claim_lab_print_jobs('c3000000-0000-4000-8000-00000000000a', 10);
  IF n1 <> 1 OR n2 <> 0 THEN
    RAISE EXCEPTION 'FAIL claim: expected the job once, got % then %', n1, n2;
  END IF;
  IF (SELECT count(*) FROM public.claim_lab_print_jobs('c3000000-0000-4000-8000-00000000000b', 10)) <> 0 THEN
    RAISE EXCEPTION 'FAIL claim: the agent of lab B got a job of lab A';
  END IF;
  RAISE NOTICE 'PASS claim: each job once, only by the agent of its printer';
END $$;

ROLLBACK;
