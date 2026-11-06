-- P2 / S6 (docs/PLAN-PERFECTIONNEMENT.md): SECURITY DEFINER functions bypass
-- RLS. These ones check neither auth.uid() nor the caller's role, yet any
-- signed-in account could call them from the browser:
-- - epi_*: diagnoses of the whole platform by disease, age and sex over any
--   time window (a narrow window can single out one patient) and the
--   anomaly scan; used by the /admin/epidemiology server functions only;
-- - find_user_id_by_email: tells whether an address has an account;
-- - refresh_trending_posts, recompute_inventory_quantity,
--   compute_waitlist_priority: maintenance run by the server or by triggers.
-- They stay callable by the server (service role) and by the triggers that
-- use them (which run with the owner's rights).

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('epi_detect_anomalies', 'epi_diagnoses_by_demographic', 'epi_seasonal_trend',
                        'epi_top_medications', 'epi_treatment_failure', 'find_user_id_by_email',
                        'refresh_trending_posts', 'recompute_inventory_quantity',
                        'compute_waitlist_priority')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
