-- Hardening of 11 Nov. 2026 (docs/PLAN-RENFORCEMENT.md, R1 and R2).
--
-- R1 (critical). Supabase grants every privilege (read AND write) on each
-- object of the public schema to the anon and authenticated roles; for
-- tables, row level security filters. A "security_invoker = false" view runs
-- with its owner's rights and so bypasses those rules: wanted for reading
-- (it only shows chosen columns), but a simple view is also updatable. A
-- visitor without an account could therefore, with the public key alone:
--   - rename any profile, give themselves the "verified" badge or delete
--     profiles (view public_profiles);
--   - change or delete the waiting-room tickets of any clinic (view
--     waiting_room_queue_public);
-- and a laboratory account could change or delete the patient records in its
-- scope (view lab_patients).
-- Views are now read-only for the API roles.
--
-- R2. public_profiles showed a visitor without an account the name, city and
-- biography of EVERY account, patients included (enumeration). Without an
-- account, only professional profiles are visible (public pages of doctors,
-- pharmacies, clinics, suppliers); a signed-in account still sees names
-- (authors of the social network, correspondents).

CREATE OR REPLACE VIEW public.public_profiles WITH (security_invoker = false) AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  p.bio,
  p.specialty,
  p.clinic_name,
  p.clinic_address,
  p.clinic_lat,
  p.clinic_lng,
  p.country,
  p.city,
  p.region,
  p.website,
  p.years_experience,
  p.specialties,
  p.equipment,
  p.certifications,
  p.products,
  p.services,
  p.languages,
  p.verified_badge,
  p.verification_status,
  p.accept_messages,
  p.created_at
FROM public.profiles p
-- current_user is the caller's role (the API does SET ROLE anon for a visitor
-- without an account), even in a view that runs with its owner's rights.
WHERE current_user <> 'anon'
   OR EXISTS (
     SELECT 1 FROM public.user_roles r
     WHERE r.user_id = p.id AND r.role <> 'patient'::public.app_role
   );

DO $$
DECLARE
  v record;
BEGIN
  FOR v IN
    SELECT c.oid::regclass AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  LOOP
    EXECUTE format(
      'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON %s FROM PUBLIC, anon, authenticated',
      v.name
    );
  END LOOP;
END $$;

-- Reading is unchanged (explicit reminder of what is open, and to whom).
GRANT SELECT ON public.public_profiles TO anon, authenticated;
GRANT SELECT ON public.waiting_room_queue_public TO anon, authenticated;
REVOKE SELECT ON public.lab_patients, public.my_dispensations, public.staff_prescriptions FROM anon;
GRANT SELECT ON public.lab_patients, public.my_dispensations, public.staff_prescriptions TO authenticated;
