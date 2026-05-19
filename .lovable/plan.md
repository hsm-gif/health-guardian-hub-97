
# Plan — Vérification d'identité & badge bleu

## 1. Principes

- Inspiration : Twitter/Meta verified — un **badge bleu** sur le profil après vérification d'identité.
- **Médecin** : ne peut **pas accéder aux dossiers patients** tant que son identité (documents + visage) n'est pas vérifiée. Compte créé = statut `pending`, accès limité à `/verification` et `/profile`.
- **Autres rôles** (patient, laboratoire, fournisseur, clinic_admin) : accès normal dès l'inscription. Vérification **optionnelle** pour obtenir le badge bleu, mais **face match obligatoire** s'ils la demandent.
- **Admin plateforme** : page dédiée pour réviser les demandes, avec pré-analyse IA (OCR + comparaison visage/document) qui pré-classe `auto_approved / needs_review / auto_rejected`.

## 2. Modèle de données (migration)

```text
profiles
  + verification_status  text  default 'unverified'
       -- unverified | pending | in_review | verified | rejected
  + verified_at          timestamptz
  + verified_badge       boolean default false

identity_verifications  (nouvelle table)
  id, user_id, role_at_submission, status
  id_document_type        (cni | passport | medical_license | business_license)
  id_document_front_url   (storage: verification-docs, privé)
  id_document_back_url
  selfie_url              (privé)
  liveness_video_url      (privé, optionnel)
  face_match_score        numeric    -- 0..1, calculé par l'IA
  ocr_extracted           jsonb      -- nom, n°, date de naissance extraits
  ai_recommendation       text       -- approve | review | reject
  ai_reasoning            text
  reviewer_id             uuid
  reviewer_notes          text
  rejection_reason        text
  submitted_at, reviewed_at, expires_at

verification_audit_log
  id, verification_id, actor_id, action, details jsonb, created_at
```

RLS :
- L'utilisateur voit/insère **uniquement ses propres** vérifications.
- `platform_admin` voit/modifie tout.
- Documents stockés dans un **bucket privé** `verification-docs` avec policies par `user_id` dans le préfixe du chemin.

## 3. Logique d'accès (gardes)

Mise à jour de `src/routes/_authenticated.tsx` :

```text
si roles.includes('doctor') ET profile.verification_status != 'verified'
  → autoriser uniquement : /verification, /profile, /messages, /change-password
  → toute autre route médecin redirige vers /verification avec bannière explicative
```

Pour les autres rôles : pas de blocage, mais bannière "Obtenir le badge bleu" sur dashboard tant que `verified_badge = false`.

## 4. Parcours utilisateur

### A. Soumission (`/verification`)
Wizard en 4 étapes :
1. **Type de document** (CNI / passeport / licence médicale obligatoire pour médecin).
2. **Capture documents** — upload depuis fichier OU caméra mobile (input `capture="environment"`).
3. **Selfie + liveness** — capture via `getUserMedia` ; pour les médecins, court enregistrement (tourner la tête) ; pour les autres demandant le badge, simple selfie.
4. **Récap & soumission** → statut `pending`, déclenche la pré-analyse IA.

### B. Analyse IA (server function)
`src/lib/verification.functions.ts` — `runVerificationAi(verificationId)` :
- OCR du document via **Lovable AI Gateway** (modèle vision `google/gemini-2.5-pro` ou `google/gemini-3-flash-preview`).
- Extraction : nom, prénom, date de naissance, n° pièce.
- Comparaison **document ↔ selfie** : prompt vision multimodal renvoyant `face_match_score` + `ai_recommendation` structuré (`Output.object` de l'AI SDK).
- Vérification cohérence nom OCR ↔ `profiles.full_name`.
- Règles :
  - score ≥ 0.85 + noms concordants + doc lisible → `ai_recommendation = approve` (toujours revu par admin pour les médecins).
  - score 0.6–0.85 ou incohérence mineure → `needs_review`.
  - score < 0.6 ou doc illisible → `reject` proposé.
- Stocke résultat + raisonnement dans `ai_reasoning`.

### C. Console admin (`/admin/verifications`)
Nouvelle route `src/routes/_authenticated/admin.verifications.tsx` :
- File d'attente filtrable (pending / in_review / approved / rejected, par rôle).
- Détail : documents (signed URLs temporaires), selfie, score IA, OCR extrait, recommandation, historique.
- Actions : **Approuver** / **Rejeter (avec motif)** / **Demander un complément**.
- À l'approbation → `profiles.verification_status = 'verified'`, `verified_badge = true`, notification à l'utilisateur, accès débloqué pour les médecins.
- Audit log de chaque action.

### D. Affichage badge
- Composant `<VerifiedBadge />` (icône check bleue) ajouté à côté du nom dans : `profile.tsx`, `u.$id.tsx`, `social.tsx` (posts/commentaires), `clinic.$slug.tsx`, en-tête `AppHeader`.

## 5. Stockage & sécurité

- Bucket `verification-docs` **privé**, chemin `{user_id}/{verification_id}/{front|back|selfie|liveness}.jpg`.
- URLs signées (5 min) générées côté serveur pour l'admin.
- Les fichiers ne sont **jamais** servis aux autres utilisateurs.
- Purge auto après 90 jours suivant approbation/rejet (cron pg_cron).

## 6. Navigation

- `AppHeader.tsx` : ajouter lien "Vérification" pour médecins non vérifiés (bannière rouge persistante).
- `admin.index.tsx` : nouvelle tuile "Vérifications d'identité" avec badge du nombre en attente.

## 7. Détails techniques

| Élément | Implémentation |
|---|---|
| Backend | `createServerFn` dans `src/lib/verification.functions.ts` (submit, listMine, adminList, adminDecision, getSignedUrl) |
| IA | Lovable AI Gateway, `google/gemini-2.5-pro` (vision), sortie structurée via `Output.object` Zod |
| Caméra | `navigator.mediaDevices.getUserMedia` + `<input type="file" capture>` en fallback mobile |
| Liveness | Capture vidéo 3 s (consignes : "tournez la tête"), envoyée à l'IA pour détecter mouvement |
| RLS | Owner = self, admin = `platform_admin` |
| Stockage | Bucket privé `verification-docs` |
| Notifications | Insert dans `notifications` à chaque transition de statut |

## 8. Ordre d'exécution

1. Migration BDD (table, colonnes profile, bucket + policies, enum statut).
2. Server functions `verification.functions.ts` (+ wiring `attachSupabaseAuth` si manquant).
3. Page `/verification` (wizard utilisateur).
4. Garde médecin dans `_authenticated.tsx`.
5. Console `/admin/verifications` + tuile dans `admin.index.tsx`.
6. Composant `<VerifiedBadge />` + intégration profils/social.
7. Bannières contextuelles dans dashboards.
8. Job IA + tests sur les 3 chemins (approve / review / reject).
