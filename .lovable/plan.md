# Plan — Conformité clinique & interopérabilité

Objectif : combler 5 écarts (codage CIM-10/CCAM, alertes interactions, export FHIR, viewer DICOM, audit log médical détaillé) en 5 chantiers livrables incrémentalement.

---

## Chantier 1 — Codage CIM-10 / CCAM

**Base de données**
- Table `medical_codes` (référentiel) : `system` (`icd10` | `ccam`), `code`, `label_fr`, `label_ar`, `chapter`, `parent_code`, `active`, index trigram sur `label_fr/ar` pour autocomplete.
- Table `encounter_codes` : `encounter_id`, `code_system`, `code`, `kind` (`diagnosis_primary` | `diagnosis_secondary` | `procedure`), `position`, `notes`, `created_by`.
- RLS : visibles/éditables par membres de la clinique propriétaire de l'`encounter` (via `is_clinic_member`).

**Seed**
- Import script (un seul run) d'un sous-ensemble FR officiel : chapitres CIM-10 OMS + actes CCAM courants (cardio, généraliste, pédiatrie, gynéco). Sources publiques (ATIH/OMS) chargées via migration ou hook admin.

**UI**
- Composant `<CodeSearchCombobox system="icd10|ccam" />` (autocomplete debounced sur `medical_codes`).
- Section "Codage" dans la fiche consultation (`/clinic/patients/$id` ou écran consultation) : ajout/suppression, marquage diagnostic principal.
- Affichage dans le résumé d'encounter et dans le PDF d'ordonnance/CR.

---

## Chantier 2 — Alertes d'interactions médicamenteuses

**Approche pragmatique** : pas de base lourde maison ; on utilise l'IA Lovable (Gemini) comme moteur, augmentée d'une table locale de règles critiques pour les cas "hard rules" (contre-indications absolues).

**Base**
- Table `drug_interaction_rules` : `drug_a`, `drug_b`, `severity` (`contraindicated`|`major`|`moderate`|`minor`), `mechanism`, `advice`, `source`. Seed minimal (~50 paires critiques FR).
- Table `prescription_alerts` : `prescription_id`, `severity`, `message`, `acknowledged_by`, `acknowledged_at`, `override_reason`.

**Server function** `checkPrescriptionInteractions`
1. Récupère toutes les molécules actives du patient (prescriptions non révoquées) + la nouvelle ligne.
2. Match local sur `drug_interaction_rules` → alertes immédiates.
3. Fallback IA (`google/gemini-3-flash-preview`, output structuré Zod) pour signaler interactions non couvertes — clairement marquées "Assistance IA, à vérifier".
4. Persiste dans `prescription_alerts`.

**UI**
- Modal bloquante sur sévérité `contraindicated` (override avec motif obligatoire, loggé).
- Bandeau jaune sur `major`/`moderate` au moment de signer la prescription.
- Section "Alertes" sur la fiche patient récapitulant les overrides.

---

## Chantier 3 — Export FHIR R4

**Server routes** sous `/api/public/fhir/` (auth par token clinique, pas anonyme) :
- `GET /Patient/$id` → ressource `Patient`
- `GET /Encounter/$id` → `Encounter` + `Condition` (CIM-10) + `Procedure` (CCAM) liés
- `GET /MedicationRequest/$id` → prescription
- `GET /Observation?patient=$id` → constantes/labos si présents
- `GET /Patient/$id/$everything` → bundle complet (`Bundle` type `searchset`)

**Implémentation**
- Module `src/lib/fhir/mappers.ts` : fonctions pures `toFhirPatient`, `toFhirEncounter`, `toFhirCondition`, `toFhirProcedure`, `toFhirMedicationRequest`.
- Auth via header `Authorization: Bearer <clinic_api_token>` (nouvelle table `clinic_api_tokens` : `clinic_id`, `token_hash`, `scopes`, `expires_at`).
- UI clinique : page `/clinic/settings/integrations` pour générer/révoquer des tokens FHIR.
- Bouton "Exporter FHIR (JSON)" sur la fiche patient → télécharge le bundle `$everything`.

---

## Chantier 4 — Viewer DICOM

**Stockage**
- Bucket `dicom-files` (privé), structure `clinic_id/patient_id/study_uid/series_uid/instance.dcm`.
- Table `dicom_studies` : `patient_id`, `clinic_id`, `study_uid`, `study_date`, `modality`, `description`, `instances_count`.
- Table `dicom_instances` : `study_id`, `series_uid`, `sop_instance_uid`, `storage_path`, `frame_count`.
- RLS : membres clinique + patient propriétaire.

**Upload**
- Composant drag&drop multi-fichiers `.dcm` ; parsing client-side léger (`dicom-parser`) pour extraire UIDs/metadata avant upload, puis insertion en base.
- Server function `registerDicomInstance` pour persistance transactionnelle.

**Viewer**
- Lib `@cornerstonejs/core` + `@cornerstonejs/dicom-image-loader` (WASM compatible navigateur).
- Page `/clinic/patients/$id/imaging` : liste des studies → viewer plein écran avec zoom/pan/window-level/scroll séries.
- Lazy-load : viewer chargé uniquement quand l'onglet imagerie est ouvert (réduit bundle initial).

**Note** : si dépendances trop lourdes pour Worker SSR, viewer en route client-only (`{ ssr: false }`).

---

## Chantier 5 — Audit log médical détaillé

**Base**
- Table `medical_audit_log` (distincte de `audit_log` générique) : `user_id`, `user_role`, `clinic_id`, `patient_id`, `action` (`view_record`|`edit_record`|`sign_prescription`|`revoke_prescription`|`view_dicom`|`export_fhir`|`override_interaction_alert`|...), `resource_type`, `resource_id`, `before` jsonb, `after` jsonb, `reason`, `ip`, `user_agent`, `created_at`.
- Index sur `(patient_id, created_at desc)` et `(clinic_id, created_at desc)`.
- RLS : lecture réservée aux admins de la clinique + super_admin plateforme ; insert via SECURITY DEFINER uniquement.
- **Aucun UPDATE/DELETE** autorisé (append-only) — policy + revoke explicite.

**Instrumentation**
- Trigger `audit_medical_changes_fn` sur `patients`, `prescriptions`, `encounters`, `encounter_codes`, `dicom_studies` capturant `before`/`after`.
- Server functions sensibles (consultation dossier, export FHIR, ouverture DICOM, override alerte) appellent `logMedicalAudit(...)` explicitement (les SELECT ne déclenchent pas de trigger).

**UI**
- Page `/clinic/audit` : table filtrable (patient, utilisateur, action, période), export CSV.
- Section "Historique d'accès à mon dossier" côté patient (`/patient/audit`) → transparence RGPD-like.

---

## Ordre de livraison proposé

1. **Chantier 5 (audit médical)** — fondation transverse, à poser avant tout le reste pour tracer immédiatement les nouvelles actions.
2. **Chantier 1 (CIM-10/CCAM)** — prérequis pour l'export FHIR.
3. **Chantier 2 (interactions)** — gain clinique immédiat sur les prescriptions existantes.
4. **Chantier 3 (FHIR)** — consomme codes + audit.
5. **Chantier 4 (DICOM)** — chantier le plus lourd (deps + UX), isolé en dernier.

---

## Points à confirmer avant d'attaquer

- **Périmètre seed CIM-10/CCAM** : sous-ensemble courant suffisant, ou besoin d'import exhaustif (~70k codes) ?
- **Interactions IA** : OK pour fallback Gemini (coût par signature de prescription) ou rester sur table locale stricte ?
- **DICOM** : volume estimé / instance ? Si > quelques Mo régulier, prévoir upload chunké signé.
- **Ordre** : on commence par le chantier 5 (audit) comme proposé, ou priorité différente ?
