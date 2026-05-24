## Analyse comparative — Téléconsultation vs concurrents

### Concurrents analysés
**Généralistes** : Doxy.me, Teladoc, Amwell, Doctolib (Visio), Qare, Livi, Maiia, MDLive
**Vidéo pro** : Zoom for Healthcare, Google Meet
**Spécialisés EHR** : Epic MyChart Video, Cerner

---

### Tableau comparatif

| Fonctionnalité | Concurrents leaders | Votre SaaS | Écart |
|---|---|---|---|
| **Visio 1:1 (cam/mic/écran)** | ✅ Tous | ✅ LiveKit + PreJoin + partage écran | ✅ OK |
| **Salle d'attente avec admission** | ✅ Tous | ✅ | ✅ OK |
| **Réunion instantanée / programmée / lien** | ✅ Doctolib, Zoom | ✅ | ✅ OK |
| **Rappels 24h / 15min** | ✅ Tous | ✅ Notifs in-app | ⚠️ Manque SMS + Email |
| **Snapshots / photos cliniques** | ✅ Maiia, Doctolib | ✅ | ✅ OK |
| **Chat texte pendant l'appel** | ✅ Tous | ⚠️ LiveKit DataChannel non exposé en UI | ❌ À ajouter |
| **Multi-participants (famille, traducteur, 2e médecin)** | ✅ Teladoc, Amwell | ❌ Lien partageable mais accès limité au patient inscrit | ❌ À ajouter (invités) |
| **Transfert de fichiers / ordonnance pendant l'appel** | ✅ Doctolib, Qare | ❌ Pas de panneau patient/ordonnance dans la room | ❌ À ajouter |
| **Notes médicales + lien dossier patient** | ✅ Epic, Doctolib | ⚠️ Champ notes à la fin uniquement | ⚠️ Améliorer (notes live + lien patient) |
| **Prescription électronique pendant la consultation** | ✅ Doctolib, Qare, Maiia | ⚠️ Existe ailleurs (`prescriptions.functions`) mais pas dans la room | ❌ Intégrer dans la room |
| **Paiement intégré (avant/après consultation)** | ✅ Qare, Livi, Teladoc | ⚠️ Stripe/Edahabia existent, pas lié aux TC | ❌ À lier |
| **Enregistrement vidéo (avec consentement)** | ✅ Zoom Health, Amwell | ❌ | ❌ À ajouter (opt-in) |
| **Consentement RGPD/HIPAA explicite** | ✅ Tous | ❌ | ❌ À ajouter (signé avant join) |
| **Tests réseau / pré-flight** | ✅ Doxy, Zoom | ⚠️ PreJoin LiveKit basique | ⚠️ Suffisant pour MVP |
| **Sous-titres temps réel / transcription** | ✅ Zoom, Google Meet | ❌ | ⚠️ Optionnel (Lovable AI) |
| **Indicateur qualité réseau** | ✅ Tous | ⚠️ Natif LiveKit non mis en avant | ⚠️ Mineur |
| **Suivi présence / durée réelle** | ✅ Teladoc | ⚠️ started_at / ended_at OK, pas de durée par participant | ⚠️ Mineur |
| **Replanification par le patient** | ✅ Doctolib | ❌ Médecin uniquement | ⚠️ À ajouter |
| **Lien magique sans inscription (invité ponctuel)** | ✅ Doxy.me, Google Meet | ❌ Obligation d'inscription | ⚠️ Décision produit |
| **Intégration calendrier (.ics, Google)** | ✅ Doctolib, Zoom | ⚠️ `calendar-sync.functions` existe | ⚠️ Émettre .ics par TC |
| **Liaison rendez-vous → TC auto** | ✅ Doctolib | ⚠️ `appointmentId` accepté mais aucun bouton "Lancer TC" depuis l'agenda | ❌ À câbler |

---

### Plan d'élimination des écarts (par lots)

#### Lot 1 — Communication & rappels (priorité haute)
- Brancher SMS + email sur le hook `teleconsultation-reminders` (utiliser `smsManager` / pipeline email existant) en plus des notifs in-app.
- Générer et joindre un fichier `.ics` à l'email de confirmation/rappel.

#### Lot 2 — Dans la salle (UX médicale)
- **Chat texte** : panneau latéral utilisant `useChat` de `@livekit/components-react` (DataChannel natif, aucun backend).
- **Panneau patient** dans la room (médecin uniquement) : infos patient + accès rapide « Créer ordonnance » et « Voir dossier » via les routes existantes.
- **Notes live** : zone de texte autosauvegardée toutes les 10 s (nouveau serverFn `saveTeleconsultationNotes`).
- **Indicateur qualité réseau** : composant `ConnectionQualityIndicator` LiveKit déjà disponible.

#### Lot 3 — Conformité & sécurité
- **Écran de consentement** avant `PreJoin` : checkbox obligatoire « J'accepte l'enregistrement potentiel et les conditions RGPD », stockée en DB (`consent_given_at`, `consent_ip`).
- **Enregistrement opt-in** : bouton médecin « Démarrer l'enregistrement » → LiveKit Egress (server function `startRecording` / `stopRecording`) avec bannière « ENREGISTREMENT EN COURS » visible des deux côtés. Fichier stocké dans bucket privé `teleconsultation-recordings`.

#### Lot 4 — Multi-participants & invités
- Nouveau type de participant `guest` déjà présent : exposer un sous-lien « Inviter un proche / traducteur » qui génère un token court à usage unique (sans inscription requise, expiration 2 h). Le médecin contrôle l'admission via salle d'attente.

#### Lot 5 — Liaison agenda & paiement
- Bouton « Démarrer la téléconsultation » sur chaque rendez-vous (route `appointments.tsx`) qui crée la TC liée par `appointment_id`.
- Champ `price` + `payment_status` sur `teleconsultations` ; si `> 0`, le patient doit payer (via Stripe/Edahabia existants) avant d'entrer dans la salle.

#### Lot 6 — Replanification patient & transcription (optionnel)
- Bouton « Demander un autre créneau » côté patient → crée une demande, notifie le médecin.
- Sous-titres temps réel via Lovable AI Gateway (Gemini Flash) sur flux audio périodique — à valider en pilote.

---

### Détails techniques

- **Tables à étendre** :
  - `teleconsultations` : ajouter `notes_live TEXT`, `consent_given_at TIMESTAMPTZ`, `recording_url TEXT`, `recording_started_at TIMESTAMPTZ`, `price NUMERIC`, `currency TEXT`, `payment_status TEXT`, `chat_log JSONB` (optionnel).
  - `teleconsultation_participants` : ajouter `joined_at`, `left_at`, `is_guest BOOLEAN`, `guest_token TEXT`, `guest_expires_at`.
- **Nouvelles serverFn** : `saveTeleconsultationNotes`, `startRecording`, `stopRecording`, `createGuestInvite`, `acceptConsent`, `requestRescheduleByPatient`.
- **Nouveau bucket Storage** : `teleconsultation-recordings` (privé, RLS docteur+patient).
- **Hook reminders** : enrichir avec envoi SMS + email + génération .ics.
- **Composants LiveKit à exploiter** : `Chat`, `ConnectionQualityIndicator`, `useChat`, Egress REST API.

---

### Ce qui est exclu
- Intégration FHIR/HL7 de la TC (existe déjà séparément).
- App mobile native.
- Transcription temps réel — proposé en lot optionnel après validation.

### Priorité d'exécution recommandée
**1 (rapide, gros impact)** → Lots 1, 2, 3 — fait passer le produit au niveau Doctolib/Qare.
**2** → Lots 4, 5 — différenciation et monétisation.
**3** → Lot 6 — confort & wow-factor.

Souhaitez-vous que j'implémente directement les **Lots 1+2+3** (rappels SMS/email + chat/notes/panneau patient + consentement/enregistrement) en une seule passe, ou préférez-vous y aller lot par lot ?