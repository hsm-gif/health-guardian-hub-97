# MediLink — Plan de l'application mobile

> Version 1.0 — 11 novembre 2026. Fait suite à [ROADMAP.md](ROADMAP.md) (phase 5 « Mobile »), à [ETUDE-APPLICATION-LOCALE.md](ETUDE-APPLICATION-LOCALE.md) (application de bureau) et à [PLAN-RENFORCEMENT.md](PLAN-RENFORCEMENT.md).
> Chaque étape se termine par un commit poussé ; la ligne « Avancement » ci-dessous est mise à jour.

**Avancement** : plan rédigé (11 nov. 2026) · M0 à M5 🔲 · décisions DM1 à DM6 ouvertes

## 1. Résumé

La plateforme est déjà utilisable sur un téléphone : pages adaptées aux petits écrans, quatre onglets par rôle, installation depuis le navigateur, derniers dossiers consultés gardés chiffrés hors ligne. Il lui manque ce qu'un patient algérien attend d'une application : **la trouver dans le Play Store, recevoir une notification, l'ouvrir avec son empreinte**.

Le plan propose de **ne pas réécrire la plateforme** : une coque native (Capacitor) autour du code web actuel, précédée d'un renforcement de la version installable depuis le navigateur. Android d'abord, patients d'abord.

| Étape | Contenu                                                    | Effort estimé  |
| ----- | ---------------------------------------------------------- | -------------- |
| M0    | Essais techniques et choix de l'empaquetage                | 1 session      |
| M1    | Version installable solide : notifications, hors ligne     | 2 à 3 sessions |
| M2    | Application Android pour les patients (Play Store, bêta)   | 3 sessions     |
| M3    | Professionnels sur mobile (médecin, puis les autres rôles) | 2 à 3 sessions |
| M4    | Application iOS                                            | 2 sessions     |
| M5    | Sécurité, publication et suivi                             | 1 à 2 sessions |

Soit **11 à 14 sessions de code**, plus les démarches du porteur du projet (comptes développeur, fiches des boutiques, tests sur de vrais téléphones).

## 2. Point de départ

| Déjà en place                                                                                             | Où                                             |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Pages adaptées au téléphone, onglets du bas par rôle (4 onglets et « Plus »)                              | `getMobileTabs` de `src/lib/navigation.ts`     |
| Installation depuis le navigateur : manifeste, icônes, page hors ligne                                    | `public/manifest.json`, `public/sw.js`         |
| Derniers dossiers consultés lisibles hors ligne, chiffrés, effacés à la déconnexion                       | `src/lib/offline-vault.ts`                     |
| Arabe (droite à gauche), français, anglais ; un seul paquet de langue chargé                              | `src/i18n/`, `scripts/vite-i18n-packs.mjs`     |
| Téléconsultation par LiveKit (WebRTC), utilisable dans une vue web                                        | `src/components/teleconsultation/`             |
| Fonctions serveur authentifiées par jeton dans l'en-tête, sans cookie : appelables depuis une application | `src/integrations/supabase/auth-middleware.ts` |
| Registre des appareils d'un compte, avec révocation à distance (utilisé par le desktop)                   | table `user_devices`, page Sécurité            |
| Préférences de notification par famille (rendez-vous, santé, messages…)                                   | table `notification_preferences`               |
| Suppression du compte depuis l'application (exigée par Apple et Google)                                   | `requestAccountDeletion`                       |

| Manque                                                                              | Conséquence                                                             |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Notifications poussées (aucune : ni web, ni native)                                 | Rappels par SMS seulement, payants, sans lien direct vers l'application |
| Présence dans les boutiques d'applications                                          | Les patients ne trouvent pas MediLink là où ils cherchent               |
| Déverrouillage par empreinte ou visage ; session rangée dans le coffre du téléphone | Reconnexion par mot de passe ; session dans le stockage du navigateur   |
| Parcours patient complet hors ligne (rendez-vous, ordonnances avec QR, résultats)   | Seules les dernières pages ouvertes restent lisibles                    |
| Mesures sur de vrais téléphones d'entrée de gamme et en connexion lente             | Risque de lenteur là où la plateforme est le plus utile                 |
| Double authentification appliquée par la base (N1 du plan de renforcement)          | À faire avant de multiplier les clients de l'API                        |

## 3. Publics et ordre de priorité

| Rang | Public                             | Ce qu'il fait sur téléphone                                                                                                     | Étape  |
| ---- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1    | **Patient**                        | Trouver un médecin, prendre et suivre ses rendez-vous, ordonnance avec QR à la pharmacie, résultats, téléconsultation, messages | M1, M2 |
| 2    | **Médecin**                        | Agenda du jour, file d'attente, dossier en consultation, téléconsultation, signature d'une ordonnance, messages                 | M3     |
| 3    | Secrétaire, infirmier, pharmacien  | Agenda et accueil ; ordonnances à préparer ; lecture du QR et délivrance                                                        | M3     |
| 4    | Laboratoire, fournisseur, clinique | Alertes et suivi ; le travail de fond reste sur ordinateur (web ou desktop)                                                     | après  |
| —    | Administrateur de la plateforme    | Pas d'application : l'administration reste sur ordinateur                                                                       | —      |

Android d'abord : c'est le système de la grande majorité des téléphones en Algérie (constat de la feuille de route). iOS vient ensuite, avec le même code.

## 4. Choix technique

### 4.1 Options

| Critère                                       | A. Version installable seule (PWA) | **B. Coque native Capacitor (proposé)** | C. Réécriture React Native          | D. Réécriture Flutter |
| --------------------------------------------- | ---------------------------------- | --------------------------------------- | ----------------------------------- | --------------------- |
| Réutilise les 141 000 lignes et les 3 langues | ✅ tout                            | ✅ tout                                 | Logique seulement, écrans à refaire | ✗ tout à refaire      |
| Présence dans le Play Store et l'App Store    | Play Store possible, App Store non | ✅                                      | ✅                                  | ✅                    |
| Notifications poussées                        | Android oui ; iOS limité           | ✅ (FCM, APNs)                          | ✅                                  | ✅                    |
| Empreinte, coffre du téléphone, lecteur de QR | Partiel                            | ✅ par greffons                         | ✅                                  | ✅                    |
| Fluidité sur téléphone d'entrée de gamme      | Celle du web                       | Celle du web (à mesurer en M0)          | Meilleure                           | Meilleure             |
| Une seule équipe, une seule base de code      | ✅                                 | ✅                                      | ✗ deux                              | ✗ deux                |
| Coût                                          | Faible                             | Modéré                                  | Élevé                               | Élevé                 |

**Proposition : A puis B.** La version installable est améliorée d'abord (M1) : tout ce qui y est fait sert aussi à la coque native. La coque (M2) ajoute ce que le navigateur ne donne pas. Une réécriture (C ou D) doublerait le travail de chaque fonction, des trois langues et de chaque règle de sécurité ; elle ne se justifierait que si les mesures de M0 montraient une lenteur que l'optimisation ne corrige pas.

### 4.2 Question à trancher en M0 : d'où viennent les pages

La plateforme est rendue par un serveur (TanStack Start) et ses fonctions serveur évoluent à chaque mise en ligne : une application ancienne peut appeler une fonction modifiée ou disparue. Deux façons d'en faire une application :

| Empaquetage                             | Principe                                                                  | Avantage                                                             | Risque                                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Pages chargées depuis le site**       | La coque ouvre la plateforme en ligne et lui ajoute les fonctions natives | Toujours à jour, aucune version décalée entre application et serveur | Rien ne s'affiche sans réseau au premier lancement ; Apple refuse une simple enveloppe de site (il faut de vraies fonctions natives) |
| **Pages embarquées dans l'application** | L'application contient les écrans et appelle le serveur à distance        | Démarre sans réseau ; mieux reçue par les boutiques                  | Une application ancienne appelle un serveur plus récent : il faut des points d'entrée stables ou une mise à jour des écrans à chaud  |

M0 construit les deux en petit et mesure. Le critère : **l'application doit s'ouvrir sans réseau** (rendez-vous du jour, ordonnance et son QR) **et ne jamais casser après une mise en ligne**.

## 5. Étapes

### M0 — Essais techniques (1 session)

1. Mesures sur téléphone Android d'entrée de gamme (2 Go de mémoire) et en connexion lente : temps d'ouverture de l'accueil patient, de la prise de rendez-vous, d'une téléconsultation. Objectif : page utilisable en moins de 4 secondes en 3G.
2. Les deux empaquetages de 4.2 en prototype ; téléconsultation LiveKit dans la vue web d'Android (caméra, micro, mise en arrière-plan).
3. Appel d'une fonction serveur depuis l'origine de l'application : en-têtes d'origine croisée à ouvrir pour cette seule origine.
4. Décision DM2 consignée ici, avec les mesures.

Fin d'étape : empaquetage choisi ; liste des écrans trop lents.

### M1 — Version installable solide (2 à 3 sessions)

Tout ce qui suit profite au site mobile, à la version installée et à la future coque.

1. **Notifications poussées web** : abonnement par appareil (nouvelle table `push_subscriptions`, RLS et test), envoi depuis `sendNotification` (un seul point d'envoi, déjà traduit, qui respecte déjà les préférences), clic qui ouvre la bonne page. **Aucune donnée médicale dans le texte** : « Vous avez un nouveau résultat », jamais le résultat.
2. **Parcours patient hors ligne** : prochains rendez-vous, ordonnances en cours avec leur QR, derniers résultats, gardés dans le cache chiffré existant ; bandeau « hors ligne, données du … ».
3. **Invitation à installer** au bon moment (après une prise de rendez-vous), dans les trois langues.
4. **Écrans** : passage de chaque écran patient à 360 px de large ; zones tactiles de 44 px ; marges des téléphones à encoche ; clavier adapté (téléphone, code).
5. **Liens** : un lien de SMS ou de courriel ouvre l'application installée sur la bonne page.
6. Budget de performance mobile dans l'intégration continue (comme le budget de 300 ko actuel).

Fin d'étape : un patient reçoit une notification de rappel sur Android et rouvre son ordonnance sans réseau.

### M2 — Application Android pour les patients (3 sessions)

1. **Coque Capacitor** dans `mobile/` (comme `desktop/` et `lab-connector/`), nom de paquet `dz.medilink.app`, icônes et écran de lancement de la charte.
2. **Session dans le coffre du téléphone** (Android Keystore) et **déverrouillage par empreinte ou visage**, avec repli sur le mot de passe ; verrouillage après inactivité. Même logique que le desktop : délai croissant après des échecs, vérification en ligne au-delà (R10, R11 du plan de renforcement).
3. **Appareil enregistré** dans `user_devices` (plateforme `android`), visible et révocable dans Sécurité › Appareils ; un appareil révoqué est déconnecté et son cache effacé.
4. **Notifications natives** (Firebase Cloud Messaging) par le même `sendNotification` ; canaux Android calqués sur les familles de préférences.
5. **Fonctions natives** : lecteur de QR, partage et enregistrement d'un document imprimable, appel et itinéraire vers le cabinet.
6. **Protection de l'écran** : pas de capture ni d'aperçu dans la liste des applications sur les écrans médicaux.
7. **Version minimale imposée** : l'application refuse de continuer si elle est trop ancienne (même mécanisme que `desktop_releases` : version minimale, déploiement progressif).
8. Tests : unitaires du cœur (coffre, session), parcours patient sur émulateur dans l'intégration continue.
9. Publication en **test interne**, puis **bêta fermée** (20 à 50 patients et 3 à 5 médecins partenaires).

Fin d'étape : application installable depuis le Play Store en bêta fermée.

### M3 — Professionnels sur mobile (2 à 3 sessions)

1. **Médecin** : agenda du jour et file d'attente lisibles hors ligne ; dossier du patient en consultation ; téléconsultation ; signature d'une ordonnance ; notification à l'arrivée d'un patient ou d'un résultat critique.
2. **Double authentification** : code TOTP à la première connexion de l'appareil, puis empreinte ; l'appareil vérifié vaut second facteur tant qu'il n'est pas révoqué (comme le desktop).
3. **Saisie hors ligne** limitée à ce que fait déjà le desktop (rendez-vous, patient), avec la même file d'envoi et la même gestion des conflits : le code de `desktop/src/core/` (`sync.js`, règles par rôle) est repris, pas réécrit.
4. **Secrétaire, infirmier, pharmacien** : accueil et agenda ; ordonnances à préparer ; lecture du QR et délivrance.
5. Le secret médical ne change pas : l'application ne reçoit que ce que les règles d'accès de la base accordent. Aucune règle nouvelle côté application.

Fin d'étape : un médecin tient sa journée (agenda, consultations, téléconsultation) sur son téléphone.

### M4 — iOS (2 sessions)

1. Même coque, cible iOS : coffre du téléphone (Keychain), Face ID et Touch ID, notifications Apple.
2. Téléconsultation dans la vue web d'iOS (caméra, micro, appel en arrière-plan) : point le plus fragile, à valider tôt sur un vrai iPhone.
3. Fiche App Store : application de santé (justificatifs de l'éditeur, politique de confidentialité, suppression du compte dans l'application, compte de démonstration pour l'examinateur).

Fin d'étape : application en TestFlight.

### M5 — Sécurité, publication et suivi (1 à 2 sessions)

1. **Revue de sécurité mobile** selon le référentiel OWASP MASVS : stockage, réseau, authentification, journal sans donnée médicale, détection d'un téléphone débridé (avertissement, pas de blocage).
2. **Erreurs et plantages** envoyés à la supervision existante (`error_events`, `/admin/sante`), expurgés comme ceux du web.
3. **Fiches des boutiques** en arabe et en français ; déclaration des données collectées (Google « Sécurité des données », Apple « Confidentialité ») cohérente avec le registre des traitements.
4. **Déploiement progressif** (5 %, 20 %, 100 %) et procédure de retour arrière ; page `/admin` des versions mobiles.
5. Ajout du support mobile au registre des traitements et à `docs/REVUE-JURIDIQUE.md` (loi 18-07 : nouveau support, notifications, biométrie traitée par le téléphone et jamais transmise).

Fin d'étape : application publique sur le Play Store ; iOS selon DM3.

## 6. Sécurité et secret médical : règles propres au mobile

- **Mêmes règles d'accès que le web** : l'application parle à la même API avec le jeton de l'utilisateur ; elle ne voit jamais plus que le site.
- **Rien de médical dans une notification**, ni dans le journal, ni dans l'aperçu des applications récentes.
- **Données locales chiffrées**, clé dans le coffre du téléphone, effacées à la déconnexion et à la révocation de l'appareil.
- **L'empreinte ne quitte jamais le téléphone** : elle ouvre le coffre local, rien n'est envoyé au serveur.
- **Appareil perdu** : révocation depuis Sécurité › Appareils, effet à la prochaine connexion de l'appareil ; durée hors ligne limitée (30 jours pour le desktop ; 7 jours proposés sur mobile, DM6).
- **Préalable** : double authentification appliquée par la base (N1 du plan de renforcement) avant l'ouverture de la bêta aux professionnels (M3).

## 7. Démarches et décisions du porteur du projet

| #   | Décision ou démarche                                                                                                                                              | Débloque |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| DM1 | Confirmer l'ordre : patients puis médecins ; Android puis iOS                                                                                                     | M1       |
| DM2 | Empaquetage (4.2), après les mesures de M0                                                                                                                        | M2       |
| DM3 | Comptes développeur : Google Play (frais uniques, 25 USD) et Apple (99 USD par an), au nom de la société ; vérifier les conditions d'inscription depuis l'Algérie | M2, M4   |
| DM4 | Projet Firebase pour les notifications Android (gratuit) : compte propriétaire                                                                                    | M2       |
| DM5 | Versions minimales prises en charge (proposé : Android 8 et iOS 15), à confirmer avec les téléphones réels des premiers utilisateurs                              | M2, M4   |
| DM6 | Durée d'usage hors ligne sur mobile et verrouillage (proposé : 7 jours ; verrouillage après 5 minutes)                                                            | M2       |

Autres démarches : trois ou quatre téléphones de test (un Android d'entrée de gamme, un Android récent, un iPhone), groupe de testeurs pour la bêta, et la passerelle SMS (D7), qui reste le repli quand la notification n'arrive pas.

## 8. Risques

| Risque                                                                       | Parade                                                                                                     |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Lenteur sur téléphone d'entrée de gamme                                      | Mesures dès M0 ; budget de performance en intégration continue ; écrans patients allégés en M1             |
| Refus d'Apple (« simple enveloppe d'un site »)                               | Fonctions natives réelles (notifications, biométrie, hors ligne, lecteur de QR) ; iOS après Android        |
| Téléconsultation instable dans la vue web                                    | Essai en M0 (Android) et au début de M4 (iOS) ; repli : composant natif LiveKit pour ce seul écran         |
| Application ancienne face à un serveur plus récent                           | Version minimale imposée (M2.7) ; choix d'empaquetage de M0                                                |
| Notification qui n'arrive pas (économie de batterie, pas de services Google) | SMS de repli pour les rappels de rendez-vous ; état lisible dans l'application                             |
| Périmètre trop large                                                         | Patients d'abord ; les modules non médicaux suivent les drapeaux existants (`VITE_FEATURE_*`, décision D6) |
