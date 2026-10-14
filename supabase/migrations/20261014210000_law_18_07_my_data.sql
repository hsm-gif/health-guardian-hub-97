-- É4 — Loi 18-07 (protection des données personnelles), technical side.
-- 1. Consents per purpose, with an append-only log as proof.
-- 2. Register of processing activities (registre des traitements), admin only.
-- The wording of purposes and register entries is validated by the lawyer.

-- ============ CONSENTS ============
CREATE TABLE IF NOT EXISTS public.user_consents (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('ai_assistance', 'sms_reminders', 'marketing', 'research')),
  granted boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, purpose)
);
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "consents_self_read" ON public.user_consents FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));
-- Writes go through the server (setMyConsent), which also writes the log.

CREATE TABLE IF NOT EXISTS public.consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  granted boolean NOT NULL,
  source text NOT NULL DEFAULT 'my_data_page',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consent_events_user ON public.consent_events(user_id, created_at DESC);
ALTER TABLE public.consent_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "consent_events_self_read" ON public.consent_events FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'platform_admin'));

-- True when the user explicitly withdrew consent for this purpose (no row = not withdrawn).
CREATE OR REPLACE FUNCTION public.consent_withdrawn(_user_id uuid, _purpose text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_consents
    WHERE user_id = _user_id AND purpose = _purpose AND granted = false
  );
$$;
REVOKE ALL ON FUNCTION public.consent_withdrawn(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consent_withdrawn(uuid, text) TO authenticated;

-- Patient side of clinical AI: the account linked to the record withdrew "ai_assistance".
CREATE OR REPLACE FUNCTION public.patient_ai_allowed(_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.id = _patient_id
      AND p.user_id IS NOT NULL
      AND public.consent_withdrawn(p.user_id, 'ai_assistance')
  );
$$;
REVOKE ALL ON FUNCTION public.patient_ai_allowed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.patient_ai_allowed(uuid) TO authenticated;

-- ============ REGISTER OF PROCESSING ACTIVITIES ============
CREATE TABLE IF NOT EXISTS public.processing_register (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  purpose text NOT NULL,
  legal_basis text NOT NULL,
  data_subjects text NOT NULL,
  data_categories text NOT NULL,
  recipients text NOT NULL DEFAULT '',
  retention text NOT NULL,
  security_measures text NOT NULL DEFAULT '',
  transfers_abroad text NOT NULL DEFAULT 'Aucun',
  sort_order integer NOT NULL DEFAULT 0,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.processing_register ENABLE ROW LEVEL SECURITY;
CREATE POLICY "register_admin_all" ON public.processing_register FOR ALL
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));
CREATE TRIGGER trg_processing_register_updated BEFORE UPDATE ON public.processing_register
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Draft entries describing what the platform does today; to be reviewed by the lawyer.
INSERT INTO public.processing_register
  (code, name, purpose, legal_basis, data_subjects, data_categories, recipients, retention, security_measures, transfers_abroad, sort_order)
VALUES
  ('accounts', 'Comptes utilisateurs', 'Créer et gérer les comptes, authentifier les utilisateurs', 'Exécution du contrat (conditions d''utilisation)', 'Patients, médecins, personnel des cliniques, fournisseurs', 'Identité, e-mail, téléphone, wilaya, rôles', 'Équipe MediLink', 'Durée du compte, puis 30 jours après la demande de suppression', 'Mots de passe hachés, MFA disponible, contrôle d''accès par rôle (RLS)', 'Hébergement Supabase : à préciser', 10),
  ('medical_records', 'Dossiers médicaux', 'Tenue du dossier patient par le médecin : antécédents, visites, ordonnances, fichiers', 'Consentement explicite du patient et intérêt de sa santé (données sensibles)', 'Patients', 'Données de santé, identité, téléphone', 'Médecin traitant et personnel autorisé de la clinique', 'Selon les obligations de conservation médicale : à préciser par le juriste', 'Cloisonnement par médecin (RLS), journal d''accès médical, fichiers dans un stockage privé', 'Hébergement Supabase : à préciser', 20),
  ('appointments', 'Rendez-vous et téléconsultations', 'Prise de rendez-vous, salle d''attente, visioconsultation', 'Exécution du contrat ; consentement pour la téléconsultation', 'Patients, médecins', 'Identité, téléphone, motif, créneaux ; flux vidéo non enregistré', 'Médecin, clinique ; LiveKit pour la vidéo', 'Durée du dossier médical', 'Liens de session à jeton, chiffrement en transit', 'LiveKit : à préciser', 30),
  ('payments', 'Paiements et abonnements', 'Encaisser les consultations, commandes et abonnements', 'Exécution du contrat ; obligations comptables', 'Patients, médecins, cliniques', 'Montants, statuts, référence de transaction (pas de numéro de carte)', 'Chargily, SATIM, Algérie Poste, Stripe', 'Durée légale comptable : à préciser', 'Secrets des passerelles chiffrés, webhooks signés', 'Stripe (international) uniquement si activé', 40),
  ('sms', 'SMS de rappel et campagnes', 'Rappels de rendez-vous, codes PIN des résultats, campagnes des cliniques', 'Consentement (retirable dans « Mes données ») ; intérêt légitime pour les rappels', 'Patients', 'Téléphone, nom, contenu du message', 'Opérateur SMS (à contractualiser)', '12 mois : à préciser', 'Journal des envois, quota par clinique', 'Aucun', 50),
  ('ai', 'Assistance par intelligence artificielle', 'Scribe audio, analyse d''ordonnance, aide à la décision', 'Consentement explicite (scribe) ; retrait possible dans « Mes données »', 'Patients', 'Données de santé pseudonymisées (noms, téléphones et identifiants retirés)', 'Fournisseur du modèle d''IA via la passerelle Lovable AI', 'Pas de conservation chez le fournisseur : à vérifier contractuellement', 'Minimisation et pseudonymisation, interrupteur IA par clinique', 'Fournisseur du modèle : à préciser', 60),
  ('verification', 'Vérification des professionnels', 'Contrôler l''identité et le droit d''exercice des médecins et fournisseurs', 'Obligation légale ; intérêt légitime (sécurité des patients)', 'Médecins, fournisseurs', 'Pièce d''identité, carte professionnelle, numéros d''inscription', 'Équipe MediLink', 'Durée d''activité du compte : à préciser', 'Stockage privé, accès réservé aux administrateurs', 'Aucun', 70),
  ('public_health', 'Statistiques de santé publique', 'Épidémiologie et rapports sanitaires agrégés', 'Intérêt public ; consentement pour la recherche', 'Patients', 'Données agrégées et anonymisées', 'Autorités sanitaires (rapports agrégés)', 'Indéterminée (données anonymes)', 'Agrégation, seuils minimaux d''effectif', 'Aucun', 80)
ON CONFLICT (code) DO NOTHING;
