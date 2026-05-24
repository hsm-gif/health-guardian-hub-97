## Objectif

Aligner la téléconsultation sur l'UX Google Meet, adaptée au SaaS médical :
- Création instantanée OU programmée (date/heure)
- Patient = utilisateur **inscrit** sur la plateforme (recherche par email)
- Partage de lien sécurisé (token court)
- Rappels automatiques (médecin + patient) par notification in-app + SMS/email
- Salle d'attente (waiting room) côté patient avant que le médecin autorise
- Calendrier des téléconsultations à venir

## Changements base de données

Ajouter à `teleconsultations` :
- `scheduled_at` (timestamptz, nullable) — si null = instantané
- `duration_minutes` (int, default 30)
- `title` (text) — sujet du RDV
- `share_token` (text, unique) — lien partageable court
- `patient_email` (text) — email cible (vérifie inscription)
- `reminder_sent_24h`, `reminder_sent_15m` (bool) — anti-double envoi
- `waiting_room_enabled` (bool, default true)
- Nouveau status `'scheduled'` dans le CHECK

Nouvelle table `teleconsultation_participants` (lobby / présence) :
- `teleconsultation_id`, `user_id`, `joined_at`, `admitted` (bool), `role`

RLS : patient peut voir/joindre si `patient_id = auth.uid()` OU possède le `share_token` (lookup via serverFn admin).

## Server functions

`src/lib/teleconsultations.functions.ts` — étendre :
- `createTeleconsultation` : accepte `{ patientEmail, title, scheduledAt?, durationMinutes?, waitingRoom? }`. Résout `patient_id` via `auth.users` (admin). Si email non inscrit → erreur claire "Le patient doit être inscrit". Génère `share_token`.
- `listMyTeleconsultations` : déjà OK, étendre tri par `scheduled_at` puis `created_at`.
- `getTeleconsultationByToken` : lookup public via share_token → renvoie infos minimales + exige login.
- `requestJoin` (patient) : insère dans participants avec `admitted=false` si waiting room.
- `admitParticipant` (médecin) : passe `admitted=true`.
- `cancelTeleconsultation`, `rescheduleTeleconsultation`.
- `getTeleconsultationToken` : refuse si `admitted=false` et waiting room actif.

## Rappels automatiques

Route cron `src/routes/api/public/hooks/teleconsultation-reminders.ts` :
- Trouve les TC `scheduled` avec `scheduled_at` dans ~24h et ~15min, envoie notifications (table `notifications` existante) au médecin et patient + SMS si dispo, marque les flags.
- `pg_cron` toutes les 5 min appelle ce hook.

## UI

### `src/routes/_authenticated/teleconsultations.tsx`
- Onglets : **À venir** / **Instantanées** / **Terminées**
- Bouton "Nouvelle réunion" avec menu :
  - **Démarrer une réunion instantanée** → crée + ouvre la salle
  - **Programmer dans le calendrier** → dialog avec date, heure, durée, titre, email patient, salle d'attente
  - **Obtenir un lien à partager** → crée sans démarrer, copie share_token URL
- Carte par TC : titre, patient, heure programmée, badges (À venir / En direct / Terminée), actions (Rejoindre, Copier lien, Reprogrammer, Annuler)

### `src/routes/_authenticated/teleconsultation.$id.tsx`
- Préchambre (lobby) : aperçu caméra/micro, bouton "Demander à rejoindre" si patient et waiting room
- Médecin voit liste des demandes d'admission avec bouton "Admettre"
- Bouton "Copier le lien d'invitation"

### Nouvelle route publique `src/routes/j.$token.tsx`
- Lien court partagé. Si non connecté → redirige vers `/login?redirect=...` avec message "Vous devez être inscrit pour rejoindre". Si connecté → redirige vers la salle.

## Notifications & rappels in-app
Insérer dans la table `notifications` existante lors de la création (invitation) et par le cron (rappels).

## Hors scope
- Enregistrement vidéo, sous-titres live, breakout rooms (à itérer ensuite)
- Intégration Google Calendar externe (juste calendrier interne ici)

## Notes techniques
- Le lookup email→user_id se fait via `supabaseAdmin.auth.admin.listUsers` filtré, ou via la table `profiles` si elle contient l'email.
- Toutes les nouvelles serverFns suivent le pattern `requireSupabaseAuth` sauf `getTeleconsultationByToken` qui est public.
