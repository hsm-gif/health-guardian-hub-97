# Plan — Combler les écarts laboratoire

Trois chantiers indépendants, livrables séquentiellement. L'infra HL7 partenaires existe déjà (`/api/public/hl7/ingest`, `lab_samples`) — on l'étend pour les automates et on ajoute les deux nouveaux modules.

---

## Chantier 1 — Connexion automates (HL7 v2 + ASTM E1381/E1394)

**Objectif** : recevoir automatiquement les résultats d'analyses depuis les automates de paillasse (Sysmex, Roche Cobas, Beckman, etc.) et les rattacher au bon échantillon via le `sample_code` (code-barres tube).

### Base de données
- `lab_analyzers` : automates déclarés (nom, modèle, protocole `hl7|astm`, clé API, IP autorisée, actif).
- `lab_results` : résultats unitaires rattachés à `lab_samples` (analyte LOINC, valeur, unité, intervalle ref, flag H/L/N, statut `preliminary|final|corrected`, validé par, validé le).
- `lab_analyzer_messages` : journal brut (raw payload, parsed JSON, status, erreur) pour audit + replay.

### Endpoints (extension `/api/public/`)
- `POST /api/public/lab/hl7/results` — ingestion ORU^R01 (réutilise `parseHl7` + nouveau `hl7OruToLabResults`), auth par clé `lab_analyzers`.
- `POST /api/public/lab/astm/results` — ingestion ASTM (frames H/P/O/R/L), nouveau parseur `parseAstm` dans `src/lib/astm.ts`.
- Matching échantillon : `sample_code` exact (OBR-3 / ASTM O.3) → MAJ statut `lab_samples` à `analyzed`.

### Server functions & UI
- `src/lib/lab-analyzers.functions.ts` : CRUD automates, génération clé, rotation.
- `src/lib/lab-results.functions.ts` : `listResultsBySample`, `correctResult`.
- `/admin/lab-analyzers` : déclaration automates + URL/clé à coller dans le middleware automate.
- Onglet "Résultats" dans `lab.samples.tsx` (affichage temps réel via Realtime sur `lab_results`).

---

## Chantier 2 — Portail résultats patient sécurisé par PIN

**Objectif** : permettre au patient (souvent sans compte) de consulter ses résultats via un lien + PIN à 6 chiffres envoyé par SMS, sans exposer ses données.

### Base de données
- `lab_result_access` : `sample_id`, `pin_hash` (bcrypt), `pin_attempts`, `expires_at` (J+30), `revoked_at`, `last_viewed_at`, `view_count`.
- Trigger : à la validation finale d'un échantillon (Chantier 3), génère PIN + envoie SMS au patient avec lien `https://.../r/{token}`.

### Endpoints publics (anti-bruteforce)
- `GET /api/public/results/:token` — retourne uniquement `{ patient_initials, sample_date }`.
- `POST /api/public/results/:token/verify` — vérifie PIN, rate-limit 5 tentatives/heure par token + IP, lockout 30 min après 5 échecs. Renvoie un cookie de session signé (15 min).
- `GET /api/public/results/:token/pdf` — PDF signé (réutilise `lab-pdf.ts`) si cookie valide.

### Route TanStack publique
- `src/routes/r.$token.tsx` : écran PIN → écran résultats (valeurs, intervalles, flags, bouton "Télécharger PDF signé"). Aucune donnée n'est rendue côté SSR avant validation PIN.

### Sécurité
- Audit log `medical_audit_log` à chaque consultation (token, IP, user-agent).
- `expires_at` strict côté serveur, jamais en search param.

---

## Chantier 3 — Signature électronique du biologiste

**Objectif** : un échantillon ne passe en statut `final` (et donc déclenche l'envoi SMS PIN) qu'après signature électronique du biologiste responsable.

### Base de données
- `lab_signatures` : `sample_id` (unique), `biologist_id`, `signed_at`, `signature_hash` (SHA-256 du payload résultats canonical-JSON + timestamp + biologist_id), `cps_card_serial` (si carte CPS utilisée, lien `cps_cards`), `revoked_at`, `revoke_reason`.
- Colonne `lab_samples.validated_by` / `validated_at` (peuplée via trigger après insert dans `lab_signatures`).

### Server function
- `src/lib/lab-signature.functions.ts` :
  - `signSampleResults({ sampleId, pinCpsOrPassword })` :
    - vérifie rôle `lab_biologist` (nouveau rôle à ajouter dans `app_role`),
    - re-demande mot de passe ou PIN CPS (re-auth Supabase `signInWithPassword` côté serveur),
    - calcule hash canonique, insère `lab_signatures`, passe `lab_samples.status = 'final'`,
    - trigger SQL → crée `lab_result_access` + envoie SMS (Chantier 2).
  - `revokeSignature({ sampleId, reason })` : crée nouvelle ligne avec `revoked_at`, repasse en `preliminary`.

### UI
- Bouton "Signer & libérer" sur `lab.samples.tsx` (ouvre dialog re-auth).
- Badge "Signé par Dr X le …" + bouton "Révoquer" (motif obligatoire).
- PDF résultats inclut bloc signature (nom, RPPS, date, hash tronqué pour vérif).

### Audit
- Toutes les actions (sign, revoke, view) loguées dans `medical_audit_log` (déjà en place).

---

## Ordre de livraison

1. **Chantier 3** (signature) — pré-requis logique de la libération automatique.
2. **Chantier 2** (portail PIN) — branché sur le trigger de signature.
3. **Chantier 1** (automates) — peut être livré en parallèle de 2 ; alimente les résultats que le biologiste signera.

## Questions avant démarrage

1. **Protocole automate prioritaire** : HL7 v2 (la plupart des automates récents) suffit dans un premier temps, ou besoin immédiat d'ASTM (automates plus anciens) ?
2. **PIN patient** : SMS uniquement, ou aussi email en fallback ? Durée de validité du lien (30 j proposé) ?
3. **Signature biologiste** : re-auth par mot de passe Supabase suffit-elle, ou intégration carte CPS obligatoire (déjà partiellement présente via `cps_cards`) ?
4. **Rôle `lab_biologist`** : créer ce nouveau rôle distinct de `lab_technician`, ou réutiliser `lab_technician` avec un flag `can_sign` sur le profil ?
