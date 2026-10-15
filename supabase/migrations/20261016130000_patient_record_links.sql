-- The patient shares their own medical record with anyone (demande du porteur
-- du projet, 16 oct. 2026): a link plus a 6-digit code, valid 90 days at most,
-- revocable, limited to the sections the patient chose. The record is the
-- patient's; sharing it is their decision, as is printing it.
--
-- Only hashes are stored (token: SHA-256; code: SHA-256 salted with the
-- token). The link is opened through a server function that checks expiry,
-- revocation and the code, and locks after 5 wrong codes. The confidential
-- note of a visit is never part of a shared record.
--
-- Access: the patient reads their own links. Nobody else, administrators
-- included, reads or writes them; writes go through the server functions.

CREATE TABLE IF NOT EXISTS public.patient_record_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  label text CHECK (char_length(label) <= 120),
  sections text[] NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  failed_attempts integer NOT NULL DEFAULT 0,
  view_count integer NOT NULL DEFAULT 0,
  last_viewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patient_record_links_sections CHECK (
    cardinality(sections) > 0
    AND sections <@ ARRAY['history', 'diagnoses', 'visits', 'treatments', 'vaccinations',
                          'labs', 'imaging', 'documents']::text[]
  ),
  CONSTRAINT patient_record_links_validity CHECK (expires_at <= created_at + interval '90 days')
);

CREATE INDEX IF NOT EXISTS patient_record_links_user_idx
  ON public.patient_record_links (user_id, created_at DESC);

ALTER TABLE public.patient_record_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Patient reads own record links" ON public.patient_record_links;
CREATE POLICY "Patient reads own record links" ON public.patient_record_links
  FOR SELECT TO authenticated USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.patient_record_links FROM anon, authenticated;
