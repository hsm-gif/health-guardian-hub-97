# Plan : Tâches d'équipe & Notifications SMS

Ajouter au mini-site **My Clinic** deux modules majeurs : (1) la répartition et le suivi des tâches entre membres de l'équipe (secrétaire, médecin, bloc opératoire), et (2) un système de SMS facturé, activé par l'administrateur de la plateforme sur demande du médecin, avec validation manuelle de chaque envoi.

---

## 1. Module Tâches & Planning d'équipe

### Fonctionnalités
- **Tâches assignables** à un membre de l'équipe (secrétaire, infirmière, médecin) liées éventuellement à un patient.
  - Types : `phone_call`, `follow_up`, `reminder`, `lab_result`, `surgery_prep`, `other`.
  - Champs : titre, description, priorité, échéance (`due_at`), patient lié, assigné à, statut (`pending`, `in_progress`, `done`, `cancelled`).
  - Rappels récurrents (ex. suivi hebdomadaire) via `recurrence` (`none`, `daily`, `weekly`, `monthly`).
- **Notifications in-app** : badge en haut + page Notifications listant les tâches affectées à l'utilisateur courant (échues, à venir).
- **Bloc opératoire / Salles** :
  - Table `clinic_rooms` (type : `consultation`, `operating_room`, autre) + planning `room_bookings` (room, médecin, patient, créneau).
  - Vue calendrier simple par salle + indicateur de disponibilité (libre / occupé).

### UI
- Nouvel onglet **« Équipe & Tâches »** dans `/clinic/manage` :
  - Liste filtrable (par assigné, statut, date) + bouton « Nouvelle tâche ».
  - Vue Kanban simplifiée (3 colonnes : À faire / En cours / Terminé).
- Nouvel onglet **« Bloc opératoire »** dans `/clinic/manage` :
  - Calendrier hebdomadaire des salles avec créneaux cliquables.
- Cloche de notifications (header) : badge + dropdown listant les tâches échues/proches.

---

## 2. Module Notifications SMS

### Modèle d'approbation
- Le médecin demande l'activation SMS depuis son profil clinique (formulaire : volume estimé, type d'abonnement souhaité).
- L'admin plateforme reçoit la demande dans `/admin/sms-requests` et peut **Approuver / Refuser / Suspendre**, en fixant un quota (`monthly_quota`) et un mode de facturation (`per_message` ou `subscription`).
- Tant que non approuvé, l'UI d'envoi est désactivée avec un message clair.

### Types de SMS gérés
- **Confirmation de RDV** (à la création de l'appointment).
- **Rappel de RDV** (J-1 / H-2 configurable).
- **Disponibilité de résultats d'analyses** (depuis `lab_samples` → status `ready`).

### Validation & coût
- Pour chaque envoi : un **dialog de validation** affiche :
  - Le contenu exact du SMS (éditable, avec variables `{patient}`, `{date}`, `{heure}`, `{clinic}`).
  - La liste des patients destinataires avec une **case à cocher** devant chaque nom (cochée par défaut, décochable pour limiter les coûts).
  - Compteur : « X SMS sélectionnés ≈ Y DZD ».
- Bouton « Envoyer » → enregistre l'envoi dans `sms_messages` (statut `queued`), décrémente le quota.

### Intégration technique
- Connecteur **Twilio** (gateway Lovable) pour l'envoi réel — appelé via un server function avec `requireSupabaseAuth` + vérification du quota + vérification de l'approbation admin.
- Si Twilio n'est pas encore connecté : afficher un état « connecteur à configurer » côté admin ; le bouton d'envoi reste désactivé mais l'UI de validation/sélection fonctionne (mode aperçu).

---

## 3. Base de données (migration)

Nouvelles tables :
- `clinic_tasks` (clinic_id, assigned_to, created_by, patient_id?, title, description, type, priority, due_at, status, recurrence, completed_at).
- `clinic_rooms` (clinic_id, name, type, capacity, active).
- `room_bookings` (clinic_id, room_id, doctor_id, patient_id?, starts_at, ends_at, purpose, status).
- `clinic_sms_settings` (clinic_id, status `pending|active|suspended|rejected`, billing_mode, monthly_quota, used_this_month, sender_name, requested_at, approved_at, approved_by).
- `sms_templates` (clinic_id, kind `appointment_confirm|appointment_reminder|lab_ready|custom`, body, active).
- `sms_messages` (clinic_id, to_phone, body, kind, related_id?, status `queued|sent|failed`, cost_estimate, sent_at, error, created_by).
- `notifications` (user_id, kind, title, body, link, read_at, created_at).

RLS :
- Tâches/rooms/bookings : staff/manager de la clinique (via `clinic_member_has_role`).
- SMS settings : lecture par membres de la clinique, écriture par admin plateforme (`clinic_admin`).
- SMS messages : lecture/insert par managers de la clinique liée.
- Notifications : lecture/update par l'utilisateur destinataire uniquement.

---

## 4. Server functions

- `requestSmsActivation` (médecin) — crée/maj `clinic_sms_settings` en `pending`.
- `decideSmsActivation` (admin) — approuve/refuse, set quota.
- `sendSmsBatch` (manager clinique) — boucle Twilio gateway, respecte quota + statut `active`, insère `sms_messages`, retourne récap.
- `generateUpcomingReminders` (server route + cron quotidien) — crée notifications + suggestions d'envoi SMS pour RDV J-1.

---

## 5. Détails techniques

- **Bibliothèques** : aucune nouvelle dépendance lourde. Réutilise `date-fns`, `shadcn/ui`, `lucide-react`.
- **Notifications temps réel** : Realtime Postgres sur `notifications` (déjà disponible).
- **Cron** : `pg_cron` + `pg_net` vers `/api/public/cron/sms-reminders` (anon key auth).
- **Twilio** : à connecter via `standard_connectors`. Avant connexion, le code détecte l'absence de `TWILIO_API_KEY` et marque les envois en `failed` avec message « connecteur non configuré ».
- **Admin UI** : nouvelle page `/admin/sms-requests` listant les demandes + actions.

---

## 6. Livraison (ordre d'implémentation)

1. Migration DB (tâches, rooms, bookings, sms_*, notifications) + RLS.
2. UI Tâches dans `/clinic/manage` (onglet + dialog création).
3. UI Bloc opératoire (calendrier salles).
4. Cloche notifications + page liste.
5. Demande activation SMS + page admin de validation.
6. Templates SMS + dialog de validation/envoi avec cases à cocher patient.
7. Cron rappels J-1 + intégration Twilio (server fn + gateway).

**Validation finale** : seed d'un scénario démo (1 tâche secrétaire, 1 booking bloc, 1 demande SMS approuvée, 1 envoi simulé).
