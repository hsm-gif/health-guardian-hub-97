# MediLink — Analyse de la solution et plan de perfectionnement

> Version 1.0 — 6 novembre 2026. Branche `feat/roadmap-phases-0-2-desktop`, commit `014d4fb`.
> Fait suite à [PLAN-FINALISATION.md](PLAN-FINALISATION.md) (terminé côté code) et à [LABORATOIRE-PLAN.md](LABORATOIRE-PLAN.md) (L1 à L12 faits).
> Chaque phase se termine par un commit poussé ; la ligne « Avancement » ci-dessous est mise à jour.

**Avancement** : **P1 ✅** (6 nov. 2026, bilan en fin de section P1) · P2 ⏳ (tout fait sauf l'étape 4 : tests navigateur dans l'intégration continue, traitée avec le point GitHub en fin de plan) · P3 ✅ (côté code ; D2, D3, D4 ouvertes) · P4 ✅ (côté code ; référentiels officiels à fournir, D5) · P5 🔲 · P6 🔲

## 1. Résumé

MediLink est une plateforme très complète pour son stade : patients, médecins, cliniques, laboratoires, pharmacies, fournisseurs, téléconsultation, application de bureau, trois langues, secret médical appliqué en base. Le plan de finalisation est terminé côté code.

L'analyse fait ressortir **quatre faiblesses à traiter avant toute mise en production** :

1. **Sécurité** : une faille critique connue dans le cadre applicatif (TanStack Start), un accès FHIR qui contourne le secret médical, et des points d'entrée publics sans limite de débit.
2. **Absence d'intégration continue** : rien ne vérifie automatiquement le code à chaque envoi ; les tests navigateur n'ont jamais tourné.
3. **Dépendance à Lovable** : l'IA passe par la passerelle de Lovable, et des liens pointent encore vers `lovable.app`.
4. **Profondeur médicale** : les ordonnances sont en texte libre, sans référentiel national du médicament ; les référentiels (médicaments, interactions, codes) sont embryonnaires.

Viennent ensuite la maintenabilité (fichiers de plus de 1 000 lignes, 517 `any`), l'exploitation (supervision, sauvegardes, hébergement conforme à la loi 18-07) et un risque produit : les modules réseau social, publicité et boutiques, qui alourdissent la plateforme et posent une question déontologique.

Le plan propose **six phases** (P1 à P6), soit environ **15 à 22 sessions de travail**, plus les démarches du porteur du projet.

## 2. Méthode et mesures

Analyse faite le 6 novembre 2026 sur le poste local, base Supabase locale démarrée.

| Mesure                                     | Valeur                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| Code TypeScript (`src/`)                   | ~133 000 lignes                                                           |
| Routes / composants / bibliothèques        | 197 / 158 / 158 fichiers                                                  |
| Fonctions serveur                          | 320, dont 73 fichiers utilisant la clé de service (`supabaseAdmin`)       |
| Migrations                                 | 135                                                                       |
| Tables                                     | 221, **toutes avec RLS activée**                                          |
| Tables couvertes par un test RLS           | **52 / 221**                                                              |
| Tests RLS (`npm run test:rls`)             | **91 contrôles sur 92 passent** (voir 3.1, point S6)                      |
| Tests unitaires (`npm run test:unit`)      | passent, sauf 9 échecs dus aux fins de ligne Windows (voir 3.2, point Q2) |
| Tests navigateur (`npm run test:e2e`)      | **jamais exécutés** (navigateur Playwright non installé)                  |
| Intégration continue                       | **aucune** (pas de dossier `.github/`)                                    |
| Vulnérabilités (dépendances de production) | **23 : 6 critiques, 10 élevées, 5 moyennes, 2 faibles**                   |
| `any` dans `src/`                          | 517                                                                       |
| Requêtes `select("*")`                     | 196 (103 appels `.limit`/`.range` dans tout le code)                      |
| Références à Lovable                       | 39 fichiers (passerelle IA, `lovable.app`, paquets `@lovable.dev`)        |
| Référentiels médicaux en base              | 25 médicaments, 20 règles d'interaction, 41 codes                         |
| Paquet initial du navigateur               | 283 ko (budget 300 ko) ✅                                                 |

## 3. Points faibles

Gravité : 🔴 critique (bloque la production) · 🟠 majeur · 🟡 moyen · ⚪ mineur.

### 3.1 Sécurité

| #   | Gravité | Constat                                                                                                                                                                                                                                                                                                                                                                                             | Où                                                                                         |
| --- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| S1  | 🔴      | **Faille XSS critique dans TanStack Start**, exploitable sans être connecté, dans les réponses des fonctions serveur (avis GHSA-qx66-fv34-fjm8). 23 vulnérabilités au total ; toutes ont un correctif par `npm audit fix`.                                                                                                                                                                          | `package.json`                                                                             |
| S2  | 🔴      | **L'accès FHIR contourne le secret médical** : un partenaire muni d'une clé `Patient.read` lit le dossier de **n'importe quel patient** (identité, consultations, ordonnances) par son identifiant, sans consentement du patient ni lien avec le médecin traitant. Contraire à la règle « seul le médecin traitant et ceux avec qui il partage ».                                                   | `src/routes/api/public/fhir/Patient.$id.ts`                                                |
| S3  | 🟠      | **Inscription des pharmaciens** : compte créé avec `email_confirm: true` sans vérifier l'adresse, et sans limite de débit ni captcha (création de comptes en masse possible).                                                                                                                                                                                                                       | `src/lib/pharmacist-account.functions.ts` (même modèle à vérifier pour `supplier-account`) |
| S4  | 🟠      | **Traduction automatique publique** : `translateText` appelle une IA payante sans authentification ni limite (abus et coûts).                                                                                                                                                                                                                                                                       | `src/lib/auto-translate.functions.ts`                                                      |
| S5  | 🟠      | **Aucune limite de débit générale** sur les points d'entrée publics (inscription, vérification de résultats par jeton, appels d'offres, suivi des boutiques). Seules les clés d'API en ont une.                                                                                                                                                                                                     | `src/routes/api/public/*`, fonctions serveur publiques                                     |
| S6  | 🟡      | **169 tables sans test RLS**, dont des tables médicales ou sensibles : `teleconsultations` (et participants, invités, captures), `appointments`, `diagnoses`, `prescription_items`, `medical_files`, `dicom_studies`, `dicom_instances`, `scribe_sessions`, `lab_result_access`, `identity_verifications`, `cps_credentials`, `payment_provider_secrets`, `api_keys`, `audit_log`, `user_consents`. | `tests/rls/`                                                                               |
| S7  | 🟡      | **Test RLS fragile** : `lab-scoping.sql` suppose une base sans échantillon et échoue dès qu'un essai en a créé un (ce n'est pas une fuite). Les tests dépendent de l'état de la base.                                                                                                                                                                                                               | `tests/rls/lab-scoping.sql`                                                                |
| S8  | ⚪      | Deux migrations anciennes déclarent des fonctions `SECURITY DEFINER` sans `SET search_path` (à vérifier, puis corriger par une nouvelle migration si les fonctions existent encore).                                                                                                                                                                                                                | `supabase/migrations/20260511072121_*.sql`, `20260711230433_*.sql`                         |
| S9  | 🔴      | **Trouvé pendant P1.** La règle « Users update own profile » laissait chacun modifier toutes les colonnes de son profil depuis le navigateur : `verification_status`, `verified_badge`, `account_status`, dates d'essai (auto-vérification d'un médecin ou d'un pharmacien, dégel d'un compte, essai de dix ans).                                                                                   | `profiles`                                                                                 |
| S10 | 🔴      | **Trouvé pendant P1.** Les dossiers et rendez-vous créés par un médecin étaient rattachés à un compte d'après le téléphone du profil, saisi librement, à l'inscription et à chaque visite du portail : il suffisait d'entrer le numéro d'une autre personne pour recevoir son dossier.                                                                                                              | `patient-account.functions.ts` (avant correction)                                          |

### 3.2 Qualité et outillage

| #   | Gravité | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | 🔴      | **Aucune intégration continue** : formatage, typage, lint, tests et build ne sont lancés qu'à la main, sur un seul poste.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Q2  | 🟡      | **9 tests unitaires échouent sous Windows** (thème `styles.css`, modèles d'e-mails) car Git convertit les fins de ligne (`core.autocrlf=true`) ; même cause pour `src/routeTree.gen.ts` qui apparaît modifié. Pas de `.gitattributes`.                                                                                                                                                                                                                                                                                                                                                                                                               |
| Q3  | 🟠      | **Tests navigateur jamais exécutés** : le navigateur de Playwright n'est pas installé ; les parcours par rôle (É7) ne sont pas vérifiés.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Q4  | 🟡      | **517 `any`** et 36 désactivations d'ESLint : le typage ne protège pas les zones les plus manipulées (fonctions serveur, réponses Supabase).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Q5  | 🟡      | **Types Supabase édités à la main** (`src/integrations/supabase/types.ts`) : risque d'écart avec la base réelle, qui ne se voit qu'à l'exécution.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Q6  | ⚪      | 20 `console.*` dans le code de l'application ; pas de journalisation structurée.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Q7  | 🟠      | **Trouvé pendant P1.** Une `Response` levée dans une fonction serveur arrive au navigateur comme un **résultat normal**, pas comme une erreur : les pages affichent alors un succès (une inscription avec une adresse déjà prise affichait « Enregistré »). Corrigé dans les fichiers touchés par P1 ; le motif `throw new Response` reste dans d'autres fonctions serveur.                                                                                                                                                                                                                                                                          |
| Q8  | 🟠      | **Parcours par rôle (`test:e2e`), premier passage le 6 nov. 2026** avec Edge, sur 6 comptes (admin@ et labo@ exclus pour ne pas toucher à leur double authentification) ; mêmes résultats avant et après la mise à jour des dépendances. Médecin : `/appointments`, `/patients/shared`, `/teleconsultations`, `/billing`, `/aide` affichent l'état d'erreur ; `/clinic/rfq` : relation ambiguë entre `rfq_requests` et `rfq_quotes` dans une requête embarquée. Secrétaire : `/dashboard`, `/clinic/queue`, `/settings/availability` redirigent vers `/social` au lieu de `/secretariat`. Le script s'arrête ensuite sur une navigation interrompue. |
| Q9  | 🟡      | L'entrée commune du navigateur pèse **303 ko** pour un budget de 300 ko (302 ko avant la mise à jour de TanStack ; le chiffre de 283 ko de `CLAUDE.md` n'était plus à jour).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### 3.3 Architecture et maintenabilité

| #   | Gravité | Constat                                                                                                                                                                                                                                                                                                                                |
| --- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | 🟠      | **Dépendance à Lovable** : la passerelle IA `ai.gateway.lovable.dev` (10 appels), 8 liens `lovable.app`, les paquets `@lovable.dev/cloud-auth-js` et `@lovable.dev/vite-tanstack-config`, un `bun.lock`. Une coupure ou un changement de tarif chez Lovable arrête l'IA (scribe, ordonnance assistée, traduction, aide à la décision). |
| A2  | 🟡      | **Fichiers trop longs** : `teleconsultation.$id.tsx` et `clinic.manage.tsx` (1 213 lignes), `social.groups.$slug.tsx` (1 181), `admin.ads.tsx` (1 045), `teleconsultations.functions.ts` (1 003), et 15 autres au-delà de 670 lignes. Ils sont difficiles à relire et à tester.                                                        |
| A3  | 🟡      | **Requêtes non paginées** : 196 `select("*")` pour 103 limites dans tout le code. Les listes (patients, échantillons, messages, journaux) ralentiront avec le volume réel.                                                                                                                                                             |
| A4  | 🟡      | **135 migrations**, dont les premières aux noms générés par Lovable et une qui exige des droits de propriétaire (`realtime.messages`, contournée par `db-local.mjs`). Pas de migration de référence (« baseline ») pour une base neuve.                                                                                                |
| A5  | ⚪      | Seulement 3 composants de reprise d'erreur (`errorComponent`) pour 197 routes : une erreur dans une page affiche l'écran générique.                                                                                                                                                                                                    |

### 3.4 Exploitation et conformité

| #   | Gravité | Constat                                                                                                                                                                                                                                                                        |
| --- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E1  | 🟠      | **Aucune supervision** : pas de suivi des erreurs ni d'alerte ; une panne en production ne serait connue que par les utilisateurs.                                                                                                                                             |
| E2  | 🟠      | **Sauvegardes et restauration non documentées** pour des données de santé.                                                                                                                                                                                                     |
| E3  | 🟠      | **Hébergement et loi 18-07** : la base Supabase hébergée et l'hébergement Cloudflare sont hors d'Algérie ; le transfert de données de santé à l'étranger est encadré par la loi 18-07 et l'ANPDP. Point à trancher avec le juriste avant le lancement (démarche n° 5 et n° 8). |
| E4  | 🟡      | **Pas d'environnement de préproduction** entre le poste local et la production.                                                                                                                                                                                                |

### 3.5 Profondeur médicale

| #   | Gravité | Constat                                                                                                                                                                                    |
| --- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1  | 🟠      | **Ordonnance en texte libre** : `prescriptions.medication` est une chaîne, sans lien avec un référentiel (DCI, forme, dosage). Le référentiel `standard_medications` contient 25 produits. |
| M2  | 🟠      | **Interactions médicamenteuses** comparées sur le nom saisi, à partir de 20 règles : fiabilité insuffisante pour une aide à la prescription.                                               |
| M3  | 🟡      | **Codage des diagnostics** : la CIM-10 est présente dans certains écrans (`CodingTab`, `DiagnosisCombobox`) mais avec 41 codes en base ; le codage n'est pas systématique.                 |
| M4  | 🟡      | **Intervalles de référence du laboratoire** : aucun n'est fourni (choix assumé) ; il manque un outil pour que le biologiste les saisisse en masse (import de tableau) par sexe et âge.     |
| M5  | ⚪      | **Contenu « à valider par un médecin »** (calendrier vaccinal, modèles, catalogue du laboratoire) : la validation n'est pas tracée (qui, quand, quelle version).                           |

### 3.6 Produit

| #   | Gravité | Constat                                                                                                                                                                                                                                                                                                                                                                |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | 🟠      | **Périmètre très large** : réseau social, groupes, vidéos courtes, direct avec cadeaux, publicité, boutiques et expériences A/B (25 routes et environ 60 tables). Ces modules alourdissent la sécurité, la modération et la maintenance, et la publicité faite par des médecins pose une question déontologique (code de déontologie médicale) à soumettre au juriste. |
| R2  | ⚪      | Certificat de signature du desktop absent : Windows affiche un avertissement à l'installation (démarche n° 6).                                                                                                                                                                                                                                                         |

### 3.7 Points forts à préserver

- Secret médical appliqué **en base** (RLS sur les 221 tables), avec tests sur les parcours clés (partage de dossier, note confidentielle, ordonnances, laboratoire).
- Traduction complète en trois langues, avec contrôle automatique des textes en dur.
- Laboratoire au niveau des logiciels du marché (L1 à L12) : automates (ASTM, HL7), contrôle qualité Westgard, microbiologie, 533 paramètres.
- Budget du paquet initial respecté (283 ko sur 300) ; un seul paquet de langue chargé.
- Documentation de pilotage tenue à jour (plans, mise en production, tests en local).

## 4. Plan de perfectionnement

L'ordre suit la règle : **sécuriser, outiller, rendre autonome, approfondir, alléger, recentrer**. P1 et P2 sont des préalables à toute mise en production.

### P1 — Sécurité urgente (1 à 2 sessions) 🔴

Objectif : plus aucune faille connue ni contournement du secret médical.

1. **Dépendances** (S1) : `npm audit fix` ; vérifier TanStack Start à une version corrigée (≥ 1.168.60 pour `react-start`, ≥ 1.169.39 pour `start-server-core`) ; build, typage, tests ; `npm audit --omit=dev` sans critique ni élevée.
2. **FHIR** (S2) : un partenaire ne lit un patient que si celui-ci lui a donné son consentement, ou si le partenaire est rattaché à la clinique du médecin traitant.
   - nouvelle table de consentement `fhir_patient_grants` (patient, partenaire, portée, expiration, retrait) avec RLS ;
   - contrôle dans `Patient.$id.ts` avant toute lecture ; journal d'accès dans `audit_log` ;
   - écran patient « Applications autorisées » (accorder, retirer) ;
   - test RLS `tests/rls/fhir-grants.sql`.
3. **Inscriptions publiques** (S3) : pharmaciens et fournisseurs
   - vérification de l'adresse e-mail (lien de confirmation) au lieu de `email_confirm: true` ;
   - limite de débit par adresse IP et par adresse e-mail ;
   - refus si l'adresse existe déjà, sans révéler son existence.
4. **Limite de débit commune** (S4, S5) : une fonction `rateLimit(clé, fenêtre, plafond)` adossée à une table `rate_limits` (ou au cache de Cloudflare). Appliquée à `translateText` (qui exige en plus d'être connecté), aux inscriptions, à la vérification de résultats par jeton, aux appels d'offres et au suivi des boutiques. Tests unitaires.
5. **Fonctions `SECURITY DEFINER`** (S8) : vérifier les deux migrations ; corriger par une migration qui fixe `search_path` si les fonctions existent encore.
6. **Test `lab-scoping.sql` autonome** (S7) : il crée son laboratoire, ses comptes et son patient, comme `lab-security.sql`.

Fin de phase : `npm audit --omit=dev` sans critique ni élevée ; `npm run test:rls` à 100 % ; ligne dans `docs/MISE-EN-PRODUCTION.md` pour chaque migration.

**Bilan de P1 (6 nov. 2026)** — 9 commits poussés, migrations 42 à 45 appliquées en local, `npm run test:rls` : **110 vérifications sur 110** (contre 91 sur 92).

| Point  | Résultat                                                                                                                                                                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1     | ✅ TanStack Start 1.168.61 (dernière version compatible avec Vite 7) et `npm audit fix` : **0 vulnérabilité** (23 avant). Deux régressions de la mise à jour corrigées : pages d'erreur typées, écran de chargement du routeur rendu hors des fournisseurs (toutes les pages répondaient 500). |
| S2     | ✅ FHIR sur consentement du patient (migration 42, carte « Applications autorisées » dans « Mes données ») ; 404 sans consentement, lecture tracée. Vérifié de bout en bout.                                                                                                                   |
| S9     | ✅ Colonnes privilégiées du profil protégées par un déclencheur (migration 43).                                                                                                                                                                                                                |
| S10    | ✅ Rattachement au seul numéro vérifié par code SMS (migrations 44 et 45) ; parcours vérifié dans un navigateur.                                                                                                                                                                               |
| S3     | ✅ Inscriptions publiques confirmées par e-mail, limitées, adresse existante non révélée ; parcours vérifié avec Mailpit. Réglage « Confirm email » à activer sur le projet hébergé.                                                                                                           |
| S4, S5 | ✅ Limite de débit commune (codes SMS, inscriptions, traduction) ; traduction réservée aux comptes connectés.                                                                                                                                                                                  |
| S7     | ✅ `lab-scoping.sql` ne dépend plus des échantillons déjà présents (son technicien et ses données sont créés par le test). Il s'appuie encore sur les comptes de démonstration (`db:seed`) : il tourne en local, pas dans l'intégration continue.                                              |
| S8     | ✅ Rien à faire : aucune fonction `SECURITY DEFINER` sans `search_path` en base.                                                                                                                                                                                                               |

Avant la mise en production de P1 : passerelle SMS (décision D7), réglage « Confirm email », audit des rattachements faits avant la migration 45, et prévenir les partenaires FHIR (voir `MISE-EN-PRODUCTION.md`, lignes 42 à 45).

### P2 — Fondations qualité (2 à 3 sessions) 🔴

Objectif : chaque envoi est vérifié automatiquement, sur les deux postes et dans le cloud.

0. ✅ **Écrans en erreur et redirections** (Q8) : corriger les pages du médecin et les redirections de la secrétaire, puis faire passer `test:e2e` en entier ; ajouter au script un filtre de comptes (variable d'environnement) pour ne pas réinitialiser la double authentification des comptes configurés à la main.
   - Fait (6 nov.) : cause commune des cinq pages du médecin, la progression des visites guidées (`HelpProvider`) rangée dans une `Map` ; le cache des requêtes est enregistré en JSON (`src/router.tsx`), la `Map` revenait en objet vide et toute page ayant une visite guidée plantait. Même défaut corrigé pour les notes confidentielles (`VisitsTab`). `/clinic/rfq` : relation nommée (`rfq_quotes!rfq_quotes_rfq_id_fkey`). Secrétaire : pas de défaut de l'application, le script restait sur la page précédente quand une navigation tardive interrompait la suivante ; il réessaie désormais une fois.
   - Patient : `/cart` était refusée par l’API faute de clé étrangère sur `cart_items` (migration 46). Le script ouvre désormais la session de chaque compte juste avant son passage (une session ouverte au départ expirait au bout d’une heure).
   - Autres corrections du script : code TOTP réessayé à la fenêtre suivante ; script d'initialisation ignoré dans les cadres isolés (aperçus d'en-tête et d'ordonnance) ; pages réservées vérifiées pour les accueils de tous les rôles, même quand la liste des comptes est filtrée.
   - `E2E_ACCOUNTS=docteur,secretaire npm run test:e2e` limite les comptes (admin@ et labo@ gardent leur double authentification).
   - **Résultat** : médecin, secrétaire, patient, biologiste, infirmière et pharmacien passent sans échec (le dernier défaut du pharmacien, dû au script, vérifié page par page après correction). admin@ et labo@ non parcourus : leur double authentification est configurée sur le téléphone du porteur du projet.
1. ✅ **Erreurs des fonctions serveur** (Q7) : remplacer les `throw new Response(...)` restants par des `Error` à clé de message traduite, avec un test qui interdit ce motif.
   - Fait (6 nov.) : 44 occurrences dans 10 fichiers (middleware d'authentification, boutiques, publicité, vérification, médecins) ; clés `err_*` dans `src/i18n/common.ts` ; les pages traduisent avec `errorText(e, t)` (`src/lib/i18n.tsx`). `tests/unit/security.test.mjs` refuse le motif et vérifie que chaque clé `err_*` levée est traduite en trois langues (il a relevé `err_too_many_items`, oubliée en P1).
2. ✅ **Fins de ligne** (Q2) : fichier `.gitattributes` (`* text=auto eol=lf`) puis renormalisation ; les 9 tests Windows repassent et `routeTree.gen.ts` cesse d'apparaître modifié.
   - Fait (6 nov.) : l'index était déjà en LF, seules les copies de travail Windows changent ; `npm run test:unit` passe en entier sous Windows. `routeTree.gen.ts` régénéré une fois (ordre de tri de TanStack Router 1.170) : un build ne le modifie plus.
3. ✅ **Intégration continue GitHub Actions** (Q1) :
   - à chaque envoi : `prettier --check`, `tsc`, `eslint`, `test:unit`, `vite build`, budget du paquet, `test:connector`, tests du desktop ;
   - tests RLS sur un PostgreSQL jetable (`npm run db:scratch -- test`) pour les tests autonomes ;
   - aucune clé dans l'intégration continue : uniquement la base jetable.
   - Fait (6 nov.) : `.github/workflows/ci.yml`, trois tâches. **Application** : Prettier, `tsc`, ESLint (hors `no-explicit-any`, Q4), `test:unit`, build, arbre des routes à jour, budget du paquet (signalé sans bloquer jusqu'à P5 / Q9). **Connecteur et desktop**. **Sécurité de la base** : `node scripts/db-scratch.mjs test --self-contained` rejoue les 140 migrations sur PostgreSQL 16 et lance les 12 tests RLS autonomes (vérifié dans un conteneur PostgreSQL 16 et 17).
   - Préalables : formatage Prettier de tout le dépôt (174 fichiers, commit listé dans `.git-blame-ignore-revs`) ; 3 erreurs de lint corrigées, dont un vrai bogue (la page des paiements de l'administrateur cessait de s'afficher une fois la session chargée : hook appelé après un retour anticipé).
   - `profile-privileged.sql` et `phone-verification.sql` échouaient sur une base vide : le premier compte créé y devient administrateur de la plateforme (déclencheur d'amorçage), qui peut modifier ces colonnes. Ils créent désormais ce compte d'abord.
   - Les 10 autres tests RLS s'appuient sur les comptes de démonstration : `npm run test:rls` en local. Les rendre autonomes fait partie de l'étape 5.
4. **Tests navigateur** (Q3) : `npx playwright install chromium`, premier passage de `npm run test:e2e`, corrections, puis exécution dans l'intégration continue avec Supabase local (service Docker).
5. ✅ **Couverture RLS** (S6), par ordre de priorité :
   - lot 1 : téléconsultation (4 tables), `appointments`, `diagnoses`, `prescription_items`, `medical_files`, DICOM, `scribe_sessions` ;
   - lot 2 : `identity_verifications`, `cps_credentials`, `payment_provider_secrets`, `api_keys`, `audit_log`, `user_consents`, `lab_result_access` ;
   - lot 3 : paiements, abonnements, commandes des boutiques, messages de support ;
   - tous autonomes (comptes créés par le test), pour tourner dans l'intégration continue.
   - Fait (7 nov.) : 5 tests autonomes (`clinical-records`, `accounts-and-secrets`, `definer-functions`, `commerce-and-support`, `operations`) ; **102 tables couvertes sur 224** (88 avant) ; `test:rls` en local 147/147 ; les 17 tests autonomes passent sur PostgreSQL 16 jetable (intégration continue).
   - **9 failles trouvées et corrigées** (migrations 47 à 51, `src/lib/authz.server.ts`) :
     - écriture dans le dossier du patient d'un autre médecin (11 tables : visites, diagnostics, ordonnances, fichiers, imagerie…) ;
     - lecture OCR de la pièce d'identité de n'importe quel compte (`kyc-ocr.functions`) ;
     - épidémiologie ouverte à tout compte (12 fonctions serveur et 5 fonctions SQL `epi_*`, diagnostics par âge et sexe sur une fenêtre libre) ;
     - recherche d'un compte par e-mail et tâches de maintenance appelables depuis le navigateur ;
     - vérification d'identité ou carte CPS déposée déjà « approuvée », avis de l'IA et scores falsifiables ;
     - commande « payée » ou paiement d'abonnement « approuvé » insérés directement ;
     - message dans le ticket de support d'un autre compte, note « interne » ;
     - écriture dans le journal d'examen de la vérification d'un autre compte ;
     - (défaut) le patient ne voyait jamais les rappels de ses rendez-vous.
   - Relevé des fonctions serveur qui utilisent la clé de service sans contrôle de l'appelant : celles qui restent sont publiques par nature (blog, aide, créneaux, boutiques, jetons) ou limitées au compte appelant.
6. ✅ **Types Supabase générés** (Q5) : `supabase gen types` depuis la base locale, comparé à `types.ts` dans l'intégration continue ; fin de l'édition à la main.
   - Fait (7 nov.) : `npm run db:types` (`scripts/db-types.mjs`) régénère le fichier, `-- --check` signale un fichier en retard ; la comparaison dans l'intégration continue arrive avec Supabase sur GitHub (étape 4). Le fichier manuel était proche de la base : 7 écarts, tous des précisions ajoutées à la main, désormais faites dans le code (`letterheadFromRow`, arguments optionnels des fonctions SQL, pièces jointes des messages).
7. ✅ **Réduction des `any`** (Q4) : règle ESLint `no-explicit-any` en erreur pour les nouveaux fichiers ; objectif de moins de 150 `any` en fin de phase, en commençant par les fonctions serveur.
   - Fait (7 nov.) : **336 → 147** `any` (48 fichiers). Retraits vérifiés par `tsc` (types Supabase générés) ; `catch (e: any)` remplacés par `errorText(e, t)`, qui traduit aussi les clés d'erreur. La règle est en erreur partout sauf dans les fichiers de `eslint.legacy-any.js` ; l'intégration continue l'applique.
   - Deux défauts révélés : le patient ne voyait jamais le type de ses analyses (`patient.results`, colonnes inexistantes) ; identifiants nuls dans l'envoi de SMS.

Fin de phase : intégration continue verte sur la branche ; au moins 90 tables couvertes par un test RLS ; `test:e2e` vert.

### P3 — Autonomie et préparation à l'exploitation (2 à 3 sessions) 🟠

Objectif : la plateforme ne dépend plus de Lovable et peut être exploitée sereinement.

1. ✅ **Fournisseur d'IA interchangeable** (A1) : une interface `AiProvider` (texte, vision, transcription) dans `src/lib/ai/`, configurée par variable d'environnement ; les 10 appels à `ai.gateway.lovable.dev` passent par elle. Fournisseurs prévus : Claude (Anthropic), un modèle compatible OpenAI, et un fournisseur « désactivé » par défaut en local. Tests avec un faux fournisseur.
   - Fait (7 nov.) : `src/lib/ai/` (`config.ts` pur et testé, `provider.server.ts`). `aiText`, `aiJsonLoose`, `aiObject` (schéma zod), `gatewayFetch` pour l'audio, les plongements et les images. Fournisseurs : passerelle compatible OpenAI (défaut, comportement inchangé), **Claude par le SDK officiel** (`claude-opus-5-5`, repli serveur en cas de refus), désactivé. Les 15 appels directs à la passerelle Lovable passent par ce module ; erreurs traduites (`err_ai_*`). `tests/unit/ai-provider.test.mjs` vérifie le choix du fournisseur et les requêtes émises (passerelle et Claude) avec un `fetch` simulé, et interdit tout nouvel appel direct.
   - Trouvé au passage : **faille SSRF** dans `enhanceProductImage` (le serveur téléchargeait toute adresse fournie) ; l'image source doit venir du stockage `storefront-media` du projet.
   - Reste au porteur du projet (D2) : choisir le fournisseur et le budget ; aucune clé n'est configurée en local, donc aucun appel réel n'a été fait.
2. ✅ **Nettoyage Lovable** (A1) : remplacer les liens `lovable.app` par `PUBLIC_SITE_URL` ; retirer `@lovable.dev/cloud-auth-js` si inutilisé ; remplacer `@lovable.dev/vite-tanstack-config` par une configuration Vite explicite ; supprimer `bun.lock` (une seule source : `package-lock.json`).
   - Fait (7 nov.) : `vite.config.ts` explicite (mêmes greffons : Tailwind, chemins, TanStack Start, Nitro `cloudflare-module`, React, paquets de langue) à la place de `@lovable.dev/vite-tanstack-config` ; sortie du build **identique** (1 066 fichiers, même `wrangler.json`, même poids) ; serveur de développement vérifié dans un navigateur. `@lovable.dev/cloud-auth-js` et `src/integrations/lovable` (inutilisés) retirés ; `bun.lock` supprimé. Adresse du site unique : `SITE_BASE_URL` (`VITE_PUBLIC_SITE_URL`, adresse actuelle par défaut) pour le référencement, le flux RSS, le plan du site et `robots.txt` (devenu une route). Fichier `.ics` et messages d'erreur sans Lovable.
   - Reste : la clé `VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY` est encore lue en secours (`VITE_GOOGLE_MAPS_BROWSER_KEY` d'abord) ; le domaine définitif est à fixer par `VITE_PUBLIC_SITE_URL` et `PUBLIC_SITE_URL` à la mise en ligne.
3. ✅ **Supervision** (E1) : suivi des erreurs côté navigateur et serveur (Sentry ou équivalent auto-hébergé, sans donnée médicale dans les rapports : filtrage des champs) ; page `/admin/sante` (état de la base, des tâches planifiées, du connecteur laboratoire) ; composants de reprise d'erreur par espace (A5).
   - Fait (7 nov.) sans service tiers (décision D3 ouverte, données gardées sur la plateforme) : `src/lib/monitoring/` (expurgation testée, rapport du navigateur, enregistrement serveur) ; erreurs des pages (écran d'erreur du routeur et racine), erreurs non interceptées du navigateur et erreurs du serveur (`src/server.ts`) enregistrées dans `error_events` (migration 52) ; page **`/admin/sante`** : base, tâches planifiées (pg_cron), laboratoire (automates et imprimantes muets), SMS (envoyés, simulés, en échec), vérifications à traiter, erreurs des 7 derniers jours regroupées. Vérifié de bout en bout (erreur envoyée, enregistrée sans e-mail ni identifiant ; page ouverte dans un navigateur). Tests : `monitoring.sql`, `tests/unit/monitoring.test.mjs`.
   - Un service externe (Sentry ou auto-hébergé) pourra recevoir les mêmes rapports expurgés si D3 le décide : un seul point à brancher, `storeErrorReport`.
4. ✅ **Sauvegardes** (E2) : procédure écrite et script `npm run db:backup` / `db:restore` (local), politique de rétention, exercice de restauration ; section dans `MISE-EN-PRODUCTION.md`.
   - Fait (7 nov.) : `npm run db:backup` et `npm run db:restore` (`scripts/db-backup.mjs`) : copie complète en local, restauration dans une base séparée, vérification des lignes, règles d'accès, fonctions et déclencheurs. Procédure de production (copie quotidienne, copie externe chiffrée, conservation, exercice trimestriel, fichiers du stockage) dans `MISE-EN-PRODUCTION.md` § 9, à valider avec l'hébergeur (D4).
   - **Le premier exercice a révélé un vrai défaut** : trois règles d'accès (cliniques, membres, services) n'étaient pas recréées par une restauration (`is_clinic_member` ambigu) ; corrigé par la migration 53, et la vérification compte désormais les règles d'accès.
5. ✅ **Migration de référence** (A4) : instantané du schéma (« baseline ») pour les bases neuves, en gardant l'historique pour la base existante ; suppression du contournement `realtime.messages`.
   - Fait (7 nov.) : instantané `supabase/schema.sql` (schéma `public` complet : 225 tables, règles d'accès, fonctions, déclencheurs) régénéré par `npm run db:schema`, `-- --check` pour le vérifier. L'historique des migrations reste la source : c'est lui qu'une base existante ou neuve applique ; l'instantané sert à la lecture et aux revues (un diff montre ce qu'une migration change vraiment).
   - Contournement `realtime.messages` **conservé** (décision technique) : une migration Lovable pose des règles sur cette table, qui appartient au service Realtime dans l'image locale ; `db-local.mjs` ne rejoue en superutilisateur local que ce cas, et sans lui la messagerie en temps réel ne serait pas protégée en local. Sur le projet hébergé, la migration passe telle quelle.
6. **Préproduction** (E4) : environnement séparé (projet Supabase et déploiement distincts), données fictives uniquement ; procédure de promotion. À mettre en place après la décision d'hébergement (E3).
   - Procédure écrite (7 nov.) dans `MISE-EN-PRODUCTION.md` § 10 : projet séparé, données fictives, passerelles en mode test, promotion. Mise en place par le porteur du projet après la décision D4 (rien n'est créé sur un projet hébergé depuis ce dépôt).

Fin de phase : aucune référence à Lovable dans `src/` ; IA activable et désactivable par variable ; restauration testée.

### P4 — Profondeur médicale (3 à 5 sessions) 🟠

Objectif : des ordonnances et des diagnostics structurés, fiables et sourcés.

1. ✅ **Référentiel du médicament** (M1) : table `medications` alimentée par import de la **nomenclature nationale des produits pharmaceutiques** (ministère de l'Industrie pharmaceutique, fichier officiel fourni par le porteur) : DCI, nom commercial, forme, dosage, classe ATC, remboursement. Pas de saisie à la main.
   - Fait (7 nov.) : `standard_medications` complété (migration 54) ; import de la nomenclature dans **`/admin/medicaments`** : modèle téléchargeable, en-têtes reconnus sous plusieurs graphies, bilan ligne par ligne (liste, ATC, tarif, statut, doublons), aperçu, écriture par lots sous la session de l'administrateur. Lecteur commun `src/lib/import/table.ts` et panneau `ImportPanel`, réutilisés par les imports suivants. Vérifié dans un navigateur avec un fichier fictif. **Reste : le fichier officiel (D5).**
2. ✅ **Ordonnance structurée** (M1) : `prescription_items` relié au référentiel (DCI, posologie, durée), texte libre conservé en secours ; impression et QR inchangés ; reprise des ordonnances existantes en lecture seule.
   - Constat (7 nov.) : déjà en place (`prescription_items` relié au référentiel : médicament, posologie, fréquence, durée, quantité ; texte libre conservé dans `prescriptions`). Corrigé : le sélecteur chargeait tout le référentiel, plafonné à 1 000 lignes ; il cherche désormais sur le serveur (migration 55), sans accents, et ne propose que les médicaments commercialisés.
3. ✅ **Interactions et contre-indications** (M2) : règles par DCI, à partir d'une source citée (thesaurus de l'ANSM ou base équivalente, licence vérifiée) ; alertes graduées (contre-indication, précaution, à prendre en compte) ; signalement « à valider par un médecin ».
   - Fait (7 nov.) : moteur `src/lib/medications/interactions.ts` (DCI du référentiel ou classe ATC, mots entiers, quatre niveaux ANSM, entre lignes d'une même ordonnance et avec les traitements en cours, testé avec des molécules fictives) ; import du thésaurus (migration 56, `/admin/medicaments`). **Le contrôle n'était appelé nulle part et ses alertes n'étaient affichées nulle part** : il tourne désormais après chaque consultation ou ordonnance (`checkVisitInteractions`), avec un avertissement immédiat, et l'onglet Ordonnances montre les alertes (passer outre avec un motif). Mention « à valider par un médecin ». **Reste : le thésaurus et sa licence (D5).**
4. ✅ **CIM-10** (M3) : import de la CIM-10 de l'OMS (version française et arabe si disponible, licence vérifiée) ; diagnostic codé proposé dans chaque consultation ; statistiques épidémiologiques fondées sur ce code.
   - Fait (7 nov.) : import de la CIM-10 dans `medical_codes` (page `/admin/diseases`) : codes normalisés (casse, point manquant, dague), parent déduit, plages et doublons écartés ; la recherche du codage était déjà côté serveur, son texte est désormais nettoyé (la syntaxe du filtre PostgREST pouvait casser ou modifier la recherche). Le codage de chaque consultation existe (onglet Codage, `visit_codes`). **Reste : la classification et sa licence (D5)** ; relier les statistiques épidémiologiques aux codes CIM-10 demandera de faire converger `standard_diseases` et `medical_codes`.
5. ✅ **Laboratoire** (M4) : import d'intervalles de référence par le biologiste (tableau : paramètre, sexe, âge, bornes, valeurs critiques) avec contrôle et aperçu ; modèle de fichier téléchargeable.
   - Fait (7 nov.) : import des intervalles par le biologiste dans `/lab/tests` (`src/lib/lab/ranges-import.ts`, `RangesImport`) : modèle téléchargeable, sexe et âge (années, ou jours pour les nouveau-nés), bornes et valeurs critiques contrôlées (ordre, valeur critique hors intervalle, chevauchement des tranches), aperçu ; pour chaque analyse du fichier, intervalles remplacés (nouveaux écrits avant la suppression des anciens) ; codes inconnus et unités différentes signalés. Vérifié dans un navigateur avec le compte du biologiste. Aucune valeur fournie par la plateforme (choix assumé).
6. ✅ **Traçabilité des validations** (M5) : table `content_validations` (contenu, version, validé par, date) ; badge « validé par Dr X le … » ou « à valider » sur le calendrier vaccinal, les modèles et le catalogue.
   - Fait (7 nov.) : `content_validations` (migration 57, ajout seul, signature relevée dans le profil) ; composant `ContentValidation` dans l'onglet Vaccinations (médecin vérifié, version de l'arrêté) et dans `/lab/tests` (biologiste du laboratoire, version = dernière modification du catalogue). Test `content-validations.sql` ; vérifié dans un navigateur. Les modèles de documents pourront utiliser le même composant.

Fin de phase : ordonnance rédigée à partir du référentiel, avec alertes d'interaction ; diagnostic codé dans la consultation ; tests unitaires et RLS des nouvelles tables.

### P5 — Maintenabilité et performance (2 à 3 sessions) 🟡

Objectif : un code plus simple à faire évoluer, et rapide avec des volumes réels.

1. **Découpage des gros fichiers** (A2) : les 5 fichiers de plus de 1 000 lignes en sous-composants et crochets (`hooks`) testables, sans changement de comportement ; seuil d'alerte de 600 lignes dans l'intégration continue.
2. **Pagination** (A3) : pagination par curseur ou par page sur les listes (patients, échantillons, résultats, messages, journaux, commandes) ; colonnes explicites au lieu de `select("*")` sur les tables volumineuses.
3. ✅ **Index** : relevé des requêtes lentes sur une base chargée de données fictives (100 000 patients, 1 million de résultats) ; index manquants par migration.
   - Fait (7 nov.) : relevé des 129 clés étrangères sans index ; 39 index ajoutés sur les chemins de requête et de règles d'accès (migration 58). Mesure sur une copie restaurée chargée de 300 000 visites (jamais la base de travail) : parcours complet remplacé par une lecture d'index. Une campagne plus large (100 000 patients, 1 million de résultats) reste utile avant la mise en production, avec les requêtes réelles relevées par `pg_stat_statements`.
4. ✅ **Budget par route** : mesure de chaque route au build (objectif 200 ko), découpage des espaces administration et laboratoire.
   - Fait (7 nov.) : l'entrée commune passe de 307 à **283 ko** (budget 300 ko) : `zod` (229 ko non compressés) y était tiré par une option de route (`validateSearch` des messages) et par des schémas définis au niveau du module (promotions, aide, blog) dans des fichiers importés par des pages publiques ; validation écrite à la main ou schémas construits à l'usage. Budget désormais **bloquant** dans l'intégration continue (constat Q9 résolu). Chaque route reste sous 200 ko (exceptions documentées : vidéo, graphiques).
5. ✅ **Journalisation** (Q6) : remplacement des `console.*` par un journal structuré sans donnée médicale.
   - Fait (7 nov.) : `src/lib/log.ts`, une ligne JSON par événement (niveau, nom, date, champs), texte expurgé comme les rapports d'erreur ; les 21 `console.*` du code serveur (fonctions, routes d'API, passerelle de messagerie) remplacés par des événements nommés ; un test interdit tout nouveau `console.*` dans le code serveur.

Fin de phase : aucun fichier de plus de 800 lignes ; listes paginées ; temps de réponse mesuré sur la base chargée.

### P6 — Recentrage produit et conformité (1 à 2 sessions de code, plus décisions) 🟡

Objectif : un périmètre maîtrisé et conforme.

1. **Modules optionnels** (R1) : réseau social, vidéos courtes, direct, publicité et boutiques passent dans le registre de modules (`src/modules/registry.ts`, comme la messagerie), **désactivés par défaut** et activables par l'administrateur. Le cœur médical ne les importe jamais.
2. **Revue juridique** (R1, E3) : publicité par des médecins, téléconsultation, hébergement et transfert des données (loi 18-07), registre des traitements, mentions et consentements. Le code applique ensuite les décisions.
3. **Accessibilité** : audit WCAG AA (`npm run test:a11y`) sur les parcours patient, médecin, laboratoire et pharmacie, avec corrections.
4. **Desktop** (R2) : signature du code dès réception du certificat.

Fin de phase : modules non médicaux désactivables sans erreur ; décisions juridiques reportées dans les « Décisions du porteur du projet ».

## 5. Décisions attendues du porteur du projet

| #   | Décision                                                                                                                                                                                    | Débloque                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| D1  | FHIR : accès sur consentement du patient seul (**appliqué en P1**, règle la plus stricte), ou aussi pour les partenaires rattachés à la clinique du médecin                                 | P1.2                     |
| D2  | Fournisseur d'IA retenu (Claude, autre) et budget mensuel                                                                                                                                   | P3.1                     |
| D3  | Outil de supervision : service en ligne (Sentry) ou auto-hébergé                                                                                                                            | P3.3                     |
| D4  | Hébergement : en Algérie, ou à l'étranger avec autorisation de l'ANPDP (avis du juriste)                                                                                                    | P3.6, E3                 |
| D5  | Source de la nomenclature nationale des médicaments et du thésaurus des interactions                                                                                                        | P4.1 à P4.3              |
| D6  | Sort des modules social, vidéos, direct, publicité et boutiques : garder actifs, désactiver par défaut, retirer                                                                             | P6.1                     |
| D7  | Passerelle SMS : depuis P1, un patient ne retrouve ses dossiers qu'après vérification de son numéro par SMS ; sans passerelle en production, la vérification est impossible (démarche n° 4) | Mise en production de P1 |

## 6. Annexe — Tables sans test RLS (169 au 6 nov. 2026 ; 122 au 7 nov.)

Lot 1 et lot 2 (priorité) : voir P2.4. Liste complète au 6 novembre 2026, obtenue en comparant les `CREATE TABLE` des migrations aux noms cités dans `tests/rls/` :

accounting_exports, accounting_settings, ad_clicks, ad_events, ad_impressions, ad_orders, ad_packages, admin_actions, ai_prescription_checks, ai_usage_counters, ai_usage_logs, api_key_usage, api_keys, appointment_reminders, appointments, audit_log, billing_codes, blog_comment_reactions, blog_comments, blog_posts, blog_views, blog_votes, booked_slots, calendar_links, cart_items, clinic_api_tokens, clinic_doctors, clinic_expenses, clinic_inventory, clinic_resources, clinic_revenues, clinic_rooms, clinic_services, clinic_sms_settings, clinic_tasks, communes, consent_events, consultation_reasons, conversation_participants, corpus_sources, cps_credentials, desktop_releases, diagnoses, dicom_instances, dicom_studies, diseases, doctor_assistants, doctor_availability, doctor_reviews, doctor_time_off, drug_interaction_rules, epi_alert_rules, epi_alerts, faq_entries, fhir_partners, follows, gift_catalog, help_articles, help_tour_progress, identity_verifications, inventory_alerts, inventory_lots, inventory_movements, invitations, kpi_daily, lab_analyzer_messages, lab_micro_breakpoints, lab_result_access, lab_ticket_counters, label_templates, live_chat_messages, live_gifts_sent, live_streams, live_viewers, medical_codes, medical_corpus_chunks, medical_files, message_attachments, moderation_decisions, ordre_medecins_directory, payment_provider_secrets, payment_providers, payment_transactions, payment_webhooks_log, payments, platform_ads, platform_ai_settings, platform_invoices, post_reactions, post_reports, prescription_alerts, prescription_items, pricing_rules, processing_register, product_variants, promo_codes, promo_redemptions, purchase_order_items, purchase_orders, resource_bookings, rfq_invitations, rfq_items, rfq_quote_items, rfq_quotes, rfq_requests, room_bookings, scribe_sessions, service_requests, short_video_comments, short_video_likes, short_video_views, short_videos, sms_messages, sms_templates, social_group_invites, social_group_join_requests, social_group_members, social_group_posts, social_groups, social_post_poll_options, social_post_poll_votes, social_post_polls, sponsored_posts, staff_leave_requests, staff_shifts, staff_time_entries, standard_diseases, standard_medications, storefront_ai_logs, storefront_events, storefront_experiment_variants, storefront_experiments, storefront_orders, storefront_reviews, storefront_templates, storefronts, subscription_payments, subscription_plans, supplier_order_items, supplier_orders, supplier_products, supplier_storefronts, suppliers, support_tickets, teleconsultation_guest_invites, teleconsultation_participants, teleconsultation_reschedule_requests, teleconsultation_snapshots, teleconsultations, tenant_sso_links, ticket_messages, translation_cache, user_coins, user_consents, user_devices, user_e2e_keys, user_interest_profile, user_subscriptions, verification_audit_log, visit_codes, waiting_room_playlist_items, waiting_room_playlists, waiting_room_queue, waitlist_entries, waitlist_offers, webhook_deliveries, webhook_endpoints, wilayas, wishlist_items.
