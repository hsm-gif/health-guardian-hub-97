## Objectif

Combler **l'ensemble des écarts** identifiés dans `etat-de-l-art-plateforme.docx` (Partie IV SWOT + Partie V Roadmap) en 3 vagues priorisées **P0 → P1 → P2**. Chaque chantier = nouvelles tables Supabase + serverFn TanStack + UI + tests.

---

## VAGUE P0 — Combler les manques critiques (4–6 semaines)

### 1. Téléconsultation native (WebRTC)
- **Tech** : Daily.co (SDK `@daily-co/daily-js`) ou LiveKit Cloud — clé API en secret `DAILY_API_KEY`.
- **DB** : table `teleconsultations` (appointment_id, room_url, started_at, ended_at, recording_url, duration_sec).
- **ServerFn** : `createTeleconsultRoom`, `endTeleconsultRoom`, `getRecording`.
- **Routes** : `/_authenticated/teleconsult.$appointmentId.tsx` (médecin + patient), salle d'attente virtuelle, partage d'écran imagerie.
- **Quota** : décompte minutes IA/visio par plan (Free 30 min/mois, Pro 10 h, Max illimité).

### 2. E-prescription sécurisée + QR anti-fraude
- **DB** : ajout `prescriptions.qr_token` (uuid), `prescriptions.signed_at`, `prescriptions.signature_hash` (SHA-256 du payload + secret).
- **ServerFn** : `signPrescription` (verrouille la prescription, génère QR), `verifyPrescriptionQr` (publique `/api/public/rx/verify/$token`).
- **UI** : bouton "Signer & verrouiller" dans `PrescriptionPrintDialog`, QR imprimé sur PDF, page publique de vérification pharmacie.

### 3. Paiement intégré (Stripe + CIB/Edahabia via SATIM)
- **Stripe** : activer via `payments--enable_stripe_payments` pour abonnements `billing.tsx` (Pro/Max récurrents) et commandes e-commerce.
- **SATIM** : route serveur `/api/public/satim/callback` (webhook signature), serverFn `createCibPayment`.
- **DB** : tables `payments` (provider, intent_id, status, amount), refacto `subscription_payments` pour pointer dessus.
- **UI** : page `billing.tsx` → boutons "Payer par carte" (Stripe) et "Payer CIB/Edahabia".

### 4. MFA obligatoire pour pros + audit log
- **Supabase Auth** : activer TOTP (`supabase.auth.mfa.enroll`).
- **DB** : table `audit_log` (user_id, action, target_table, target_id, ip, user_agent, payload jsonb, created_at) + trigger sur tables sensibles (prescriptions, patients, payments).
- **Middleware** : `requireMfa` pour rôles `doctor`, `clinic_admin`, `admin`.
- **UI** : `/_authenticated/security.tsx` (enrôlement TOTP, backup codes, liste sessions).

---

## VAGUE P1 — Interopérabilité & IA clinique (6–10 semaines)

### 5. Export FHIR R4 + import HL7
- **Lib** : `fhir.js` ou mapping manuel JSON (Worker-compatible, pas de natif).
- **ServerFn** : `exportPatientFhir` (Patient, Encounter, Observation, MedicationRequest), `importHl7Message` (ADT^A01, ORU^R01).
- **Route** : `/api/public/fhir/Patient/$id` (auth Bearer partenaire), `/_authenticated/patients_.$id` → bouton "Exporter FHIR".
- **DB** : table `fhir_partners` (name, api_key_hash, scopes).

### 6. IA clinique avancée — Scribe ambient + codage CIM-10
- **Modèle** : `google/gemini-2.5-pro` (audio + raisonnement long contexte) via AI Gateway.
- **Flow** : enregistrement audio consultation → upload Supabase Storage → serverFn `transcribeAndStructure` → SOAP note + suggestions CIM-10/CCAM + alertes interactions (table `drug_interactions` à seeder depuis ANSM).
- **Quota** : décompte minutes audio par plan.
- **UI** : nouvel onglet "Scribe IA" dans `patients_.$id`.

### 7. DICOM viewer + partage imagerie
- **Lib** : `cornerstone3d` (WASM, edge-compatible) ou iframe vers viewer externe (OHIF self-hosted).
- **DB** : bucket Supabase Storage `dicom-studies`, table `imaging_studies` (patient_id, study_uid, modality, study_date).
- **UI** : onglet "Imagerie" dans dossier patient, partage via lien signé.

---

## VAGUE P2 — Croissance & écosystème (8–12 semaines)

### 8. PWA installable + push notifications
- **vite-plugin-pwa** + manifest + service worker offline-first sur routes lecture (annuaire, profil patient).
- **Web Push** : `web-push` (Worker-compatible) + clés VAPID en secrets.
- **DB** : table `push_subscriptions` (user_id, endpoint, keys).

### 9. Marketplace fournisseurs — RFQ + traçabilité lots
- **DB** : tables `rfqs` (buyer, items jsonb, status), `rfq_quotes` (rfq_id, supplier_id, price, eta), `product_lots` (product_id, lot_number, expiry_date, qty).
- **UI** : `/_authenticated/rfq.new.tsx`, `/_authenticated/rfq.$id.tsx` (comparaison devis), badge péremption < 90j sur inventory.

### 10. Analytics avancés + no-show prediction
- **DB** : vues matérialisées `mv_mrr_by_plan`, `mv_churn_30d`, `mv_no_show_by_doctor` (refresh quotidien via pg_cron).
- **IA** : serverFn `predictNoShow(appointment_id)` → `gemini-2.5-flash` avec historique patient → score 0-1.
- **UI** : `/_authenticated/admin.analytics.tsx` (graphs Recharts MRR, cohortes, churn) + badge rouge sur appointments à risque.

### 11. API publique partenaires (OAuth2 + webhooks)
- **DB** : `oauth_clients` (client_id, secret_hash, redirect_uris, scopes), `oauth_tokens`, `webhook_endpoints` (url, secret, events[]).
- **Routes** : `/api/public/oauth/authorize`, `/token`, `/api/v1/*` (rate-limited via table `api_rate_limits`).
- **Webhooks** : queue Supabase `pgmq` + worker cron qui POST avec signature HMAC.
- **Doc** : page `/developers` (Markdown rendu).

---

## Détails techniques transverses

- **Migrations** : 1 migration par chantier, RLS strict (rôles via `has_role()` déjà en place).
- **Secrets requis** : `DAILY_API_KEY`, `SATIM_MERCHANT_ID`, `SATIM_SECRET`, `STRIPE_SECRET_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `FHIR_SIGNING_SECRET`.
- **Tous les serverFn** : `requireSupabaseAuth` + Zod input validation + audit_log insert.
- **i18n** : ajouter clés FR/AR pour chaque nouvelle UI.
- **Tests QA** : checklist par chantier (login, action, vérif DB, vérif audit_log).

---

## Livraison séquentielle

```text
Semaine 1-2  : Chantier 4 (MFA + audit) — prérequis sécurité
Semaine 3-4  : Chantier 3 (Stripe + SATIM)
Semaine 5-6  : Chantier 1 (Téléconsult) + Chantier 2 (e-Rx QR)
Semaine 7-9  : Chantier 5 (FHIR) + Chantier 6 (Scribe IA)
Semaine 10-11: Chantier 7 (DICOM)
Semaine 12-14: Chantiers 8 (PWA) + 9 (RFQ)
Semaine 15-16: Chantiers 10 (Analytics) + 11 (API publique)
```

## Points à confirmer avant implémentation

1. **Provider visio** : Daily.co (rapide, payant) **ou** LiveKit Cloud (open-source, plus technique) ?
2. **Stripe + SATIM** : démarrer par Stripe seul (international) puis SATIM, ou les deux en parallèle ?
3. **Scribe IA** : enregistrement consenti côté patient obligatoire — workflow de consentement à valider.
4. **Périmètre vague 1 réel** : valider que les 4 chantiers P0 sont bien la priorité business avant lancement.
