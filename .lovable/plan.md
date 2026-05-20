# Plan — Combler les écarts RDV (rappels SMS, calendar sync, waitlist, téléconsultation)

## État actuel (observé dans le code)

- `appointments` (table) + `/book/$doctorId` + `/_authenticated/appointments` existent.
- **Téléconsultation déjà intégrée** : `teleconsultations` + LiveKit (`src/lib/teleconsultations.functions.ts`, routes `teleconsultation.$id.tsx`). → Il reste à **lier** une consult vidéo à un RDV (bouton "RDV en visio" côté patient/doc).
- SMS infra présente : tables `sms_messages`, `sms_templates`, `clinic_sms_settings`, page admin `/admin/sms`. → Pas de **provider** branché, pas de **scheduler** J-1/H-2.
- Pas de `appointment_reminders`, pas de `calendar_integrations`, pas de `waitlist`.

## Chantier 1 — Rappels SMS automatiques (J-1 et H-2)

**Base de données**
- `appointment_reminders` : `appointment_id`, `kind` (`day_before`/`hour_before`/`custom`), `scheduled_at`, `status` (`pending|sent|failed|cancelled`), `sms_message_id`, `attempts`, `last_error`.
- Trigger sur `appointments` : à la confirmation (status → `confirmed`) ou à la mise à jour de `requested_at`, (re)génère les 2 lignes (J-1 à 09:00 locale, H-2 avant l'heure du RDV). Annule les `pending` si le RDV passe en `cancelled`.
- Template SMS par défaut dans `sms_templates` (kinds `reminder_day_before`, `reminder_hour_before`) avec variables `{patient_name}`, `{doctor_name}`, `{time}`, `{clinic_name}`.

**Provider SMS**
- Connecteur **Twilio** (gateway Lovable). Secret `TWILIO_API_KEY` automatique via `standard_connectors.connect`. Numéro émetteur stocké dans `clinic_sms_settings` (déjà présent).

**Cron + endpoint**
- Route publique `src/routes/api/public/hooks/sms-reminders.ts` (POST) : sélectionne les `appointment_reminders` `pending` où `scheduled_at <= now()`, rend le template, envoie via Twilio, écrit `sms_messages`, marque `sent`/`failed` avec retry (max 3, backoff).
- `pg_cron` toutes les 5 min → `pg_net.http_post` vers ce hook (apikey anon).
- Page médecin : "Voir le journal des rappels" (lecture seule sur `appointment_reminders` joint à `sms_messages`).

## Chantier 2 — Téléconsultation reliée au RDV

- Ajouter colonne `appointments.is_teleconsultation` (boolean) + `teleconsultation_id` (nullable, FK).
- À la création d'un RDV "en visio" : `createTeleconsultation` (déjà existant) appelé en cascade, lien stocké dans `appointments`.
- UI :
  - `/book/$doctorId` : choix "Cabinet" / "Visio" si le médecin a activé l'option (`profiles.teleconsultation_enabled`).
  - `/appointments` : bouton "Rejoindre la visio" actif T-15 → T+30, deep-link vers `/teleconsultation/$id`.
  - Le rappel H-2 visio remplace `{address}` par le lien sécurisé de la salle (token court).

## Chantier 3 — Synchronisation Google Calendar / Outlook

**Base**
- `calendar_integrations` : `user_id`, `provider` (`google`|`microsoft`), `access_token` (chiffré), `refresh_token`, `expires_at`, `calendar_id`, `sync_enabled`, `last_sync_at`.
- `calendar_event_map` : `appointment_id`, `provider`, `external_event_id`, `etag`.

**OAuth (par-utilisateur, pas connecteur workspace)**
- Google : OAuth 2.0 web flow (scope `calendar.events`). Routes :
  - `GET /api/calendar/google/authorize` → redirect Google.
  - `GET /api/calendar/google/callback` → échange code, stocke tokens chiffrés.
- Microsoft : OAuth 2.0 (scope `Calendars.ReadWrite`), même schéma `/api/calendar/microsoft/*`.
- Secrets nécessaires : `GOOGLE_OAUTH_CLIENT_ID`/`SECRET`, `MICROSOFT_OAUTH_CLIENT_ID`/`SECRET` (demandés via `add_secret` quand le médecin active la sync).

**Sync moteur**
- Server fn `pushAppointmentToCalendars(appointmentId)` : crée/maj l'event sur chaque provider lié (Google API / Microsoft Graph), stocke `external_event_id`.
- Triggers PG sur `appointments` (insert/update/cancel) → enqueue dans `calendar_sync_queue` → cron toutes les minutes appelle `/api/public/hooks/calendar-sync`.
- Page "Paramètres / Calendrier" sur `/security` ou `/profile` : connecter/déconnecter Google, Outlook ; statut dernière sync.

## Chantier 4 — Liste d'attente intelligente

**Base**
- `waitlist_entries` : `doctor_id`/`clinic_id`, `patient_id`, `patient_name`, `patient_phone`, `priority_score` (int), `reason`, `disease_id`, `preferred_slots` (jsonb : jours/heures), `earliest_date`, `latest_date`, `status` (`waiting|notified|booked|expired|cancelled`), `notified_at`, `expires_at`.
- Index sur `(doctor_id, status, priority_score DESC)`.

**Score (function PG `compute_waitlist_priority`)**
- Pondéré : urgence (`disease.severity` 0–40) + ancienneté en file (1pt/jour, max 30) + fidélité patient (RDV antérieurs honorés 0–15) + flexibilité créneaux (0–15) − no-shows passés.
- Recalcul à chaque insert/update et via cron nuit (decay des scores stables).

**Promotion automatique des slots libérés**
- Trigger sur `appointments` (status → `cancelled` OR `no_show`) → enqueue `waitlist_match` : sélectionne top-3 patients dont `preferred_slots` matchent le créneau libéré, leur envoie SMS "Un créneau s'est libéré le {date}, cliquez ici dans les 30 min" avec lien magique signé (`waitlist_offers` : `token`, `appointment_slot`, `expires_at`).
- Premier qui clique → bascule en `appointments` (status `confirmed`), les autres tokens expirent.
- Si aucun ne répond en 30 min → relance batch suivant.

**UI**
- Patient (`/appointments`) : "Rejoindre la liste d'attente" avec sélecteur de créneaux préférés.
- Médecin (`/clinic.queue` ou nouvelle `/waitlist`) : tableau trié par score, actions manuelles (proposer un créneau, retirer, marquer prioritaire).

## Détails techniques

- **Stack** : TanStack server functions (`createServerFn`) pour la logique app ; routes serveur `/api/public/hooks/*` pour les hooks pg_cron / OAuth callbacks ; `pg_cron` + `pg_net` pour le scheduling.
- **Sécurité** : RLS sur toutes les nouvelles tables (patient voit ses propres rappels/waitlist, médecin voit ceux de sa clinique, `platform_admin` voit tout). Tokens calendar chiffrés via `pgcrypto`.
- **Idempotence** : `external_event_id` + `etag` pour calendar ; `appointment_reminders` unique sur `(appointment_id, kind)`.
- **Tests manuels** : créer un RDV demain 14h → vérifier 2 lignes `appointment_reminders` ; passer `scheduled_at` à `now()` → cron envoie via Twilio sandbox.

## Ordre de livraison suggéré

1. **Chantier 1** (rappels SMS) — impact immédiat, indépendant.
2. **Chantier 2** (visio liée RDV) — petit delta, réutilise l'existant.
3. **Chantier 4** (waitlist) — autonome, gros gain UX.
4. **Chantier 3** (calendar sync) — plus lourd (OAuth + secrets), à faire en dernier.

## Décisions à confirmer avant build

- **Provider SMS** : Twilio (recommandé, déjà connecteur Lovable) ou autre (Brevo, Mailgun n'envoie pas de SMS) ?
- **Heure du rappel J-1** : 09:00 fuseau de la clinique, ou paramétrable par clinique ?
- **OAuth Google/Microsoft** : on demande les credentials maintenant (chantier 3) ou on attend ?
- On commence par quel chantier ?
