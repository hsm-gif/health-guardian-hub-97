## Objectif
Ajouter dans la téléconsultation : aperçu cam/micro avant de rejoindre, capture photo (snapshot) attachée au dossier patient, et partage d'écran.

## 1. Pré-chambre (aperçu cam/micro)
Dans `src/routes/_authenticated/teleconsultation.$id.tsx`, avant `<LiveKitRoom>` :
- Nouveau composant `PreJoinLobby` utilisant `PreJoin` de `@livekit/components-react` (déjà installé).
- Affiche aperçu vidéo, sélecteurs caméra/micro/haut-parleur, toggle on/off, champ nom (préremplis).
- Bouton "Rejoindre" valide les choix → on connecte `LiveKitRoom` avec `userChoices` (audio/video enabled + deviceIds).
- État `joined: boolean` gère le passage lobby → salle.

## 2. Partage d'écran
`VideoConference` de LiveKit inclut déjà nativement le bouton "Partager l'écran" dans la `ControlBar`. Vérifier qu'il s'affiche ; sinon utiliser `<ControlBar controls={{ screenShare: true }} />` explicitement.
Aucun code DB nécessaire.

## 3. Snapshot photo
### Storage
Nouveau bucket privé `teleconsultation-snapshots` avec RLS :
- Lecture : médecin propriétaire OU patient concerné de la TC
- Écriture : médecin propriétaire de la TC
- Chemin : `{teleconsultation_id}/{timestamp}.jpg`

### Table
Nouvelle table `teleconsultation_snapshots` :
- `id`, `teleconsultation_id` (FK), `taken_by` (user_id), `storage_path`, `caption?`, `patient_id?`, `created_at`
- RLS : médecin & patient de la TC peuvent voir ; médecin peut insérer/supprimer.

### Server functions (`teleconsultations.functions.ts`)
- `saveSnapshot({ teleconsultationId, dataUrl, caption? })` : décode le data URL JPEG, upload via `supabaseAdmin.storage`, insère ligne. Vérifie que l'appelant est médecin de la TC.
- `listSnapshots({ teleconsultationId })` : retourne snapshots + URLs signées (1h).
- `deleteSnapshot({ snapshotId })` : médecin seulement.

### UI
Dans la salle (médecin uniquement) :
- Bouton "Capturer" dans la barre d'actions (à côté de "Copier le lien").
- Utilise `useLocalParticipant()` + `videoTrack.attach()` → `<canvas>` → `toDataURL('image/jpeg', 0.85)` → appel `saveSnapshot`.
- Toast de confirmation, ouverture d'un dialog "Galerie de la session" listant les snapshots (avec aperçu, légende éditable, suppression).
- Si la TC est liée à un `patient_id`, on l'enregistre aussi pour qu'il apparaisse dans l'onglet Fichiers du dossier patient (lien `patient_id` sur la table snapshot, lecture via le système de fichiers patient existant — réutilisation côté UI ultérieure).

## 4. Notes techniques
- Le composant `PreJoin` de LiveKit retourne `userChoices` qu'on passe à `LiveKitRoom` via `connectOptions` + `video={userChoices.videoEnabled}` etc.
- Pour le snapshot, on doit accéder à la `MediaStreamTrack` du participant local : `localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack?.mediaStreamTrack`. Créer un `VideoFrame` via un `<video>` caché + canvas.
- Format : JPEG qualité 0.85, max 1280px côté long pour limiter le poids.
- Pas de modifications d'env nécessaires.

## Hors scope
- Enregistrement vidéo de la session entière, sous-titres live, annotation sur snapshot.
