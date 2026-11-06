# MediLink — Plan v2 : reste à faire et nouveaux chantiers

> Version 1.0 — 13 octobre 2026. Ce plan complète [ROADMAP.md](ROADMAP.md) (phases 0 à 5) et [ETUDE-APPLICATION-LOCALE.md](ETUDE-APPLICATION-LOCALE.md).
> Il couvre quatre lots : **A** (ce qu'il reste à faire), **B** (messagerie électronique @medilink.dz), **C** (nouveau design andalou-moderne), **D** (serveur de mises à jour desktop et tutoriels).
> **Avancement et étapes restantes** : [PLAN-FINALISATION.md](PLAN-FINALISATION.md).

---

## 0. Vue d'ensemble

| Lot                                     | Objectif                                                                                                | Sprints (2 sem.) | Charge (j/h)                   | Dépendances clés                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------ | ----------------------------------------- |
| **A** Reste à faire                     | Mettre en production ce qui est livré, puis finir les phases 2 et 3                                     | S1 → S14         | (déjà chiffré dans la roadmap) | Supabase, contrats Chargily et SMS        |
| **B** Messagerie @medilink.dz           | Messagerie professionnelle sécurisée, hébergée en Algérie, intégrée au portail                          | S3 → S14         | ≈ 230                          | Nom de domaine, hébergeur algérien, ANPDP |
| **C** Design andalou-moderne            | Nouvelle identité visuelle fidèle à l'héritage médical andalou, sans perdre en lisibilité ni en vitesse | S2 → S8          | ≈ 120                          | Designer, validation de la direction      |
| **D** Mises à jour desktop et tutoriels | Mise à jour automatique au démarrage et centre d'aide relié à la plateforme                             | S2 → S6          | ≈ 60                           | Certificat de signature de code           |

Calendrier : S1 commence le 19 octobre 2026.

```mermaid
gantt
  title Plan v2 — lots A à D
  dateFormat YYYY-MM-DD
  axisFormat %b %y
  section A · Reste à faire
  A1 Mise en production des livrables     :a1, 2026-10-19, 14d
  A2 Fin phase 2 (communes, SMS, ANPDP)    :a2, 2026-11-02, 70d
  A3 Phase 3 profondeur clinique           :a3, 2027-01-11, 84d
  section B · Messagerie @medilink.dz
  B0 Prérequis (domaine, hébergeur, ANPDP) :b0, 2026-11-16, 42d
  B1 Infrastructure mail en Algérie        :b1, 2026-12-28, 28d
  B2 Module messagerie dans le portail     :b2, 2027-01-11, 56d
  B3 Quotas, achat d'espace, sécurité      :b3, 2027-02-22, 28d
  B4 Audit, pilote, ouverture              :b4, 2027-03-22, 28d
  section C · Design andalou-moderne
  C1 Direction artistique                   :c1, 2026-11-02, 14d
  C2 Système de design (tokens, motifs)     :c2, 2026-11-16, 28d
  C3 Déploiement public puis applicatif     :c3, 2026-12-14, 42d
  section D · Mises à jour et tutoriels
  D1 Serveur de mises à jour desktop        :d1, 2026-11-02, 28d
  D2 Centre d'aide et tutoriels             :d2, 2026-11-16, 42d
```

---

## A. Ce qu'il reste à faire

### A1 — Mettre en production ce qui est livré (S1–S2)

| #    | Action                                                                                                                                                                                                    | Responsable         |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| A1.1 | Créer et relire la pull request `feat/roadmap-phases-0-2-desktop`, puis la fusionner dans `main`                                                                                                          | Équipe              |
| A1.2 | Appliquer les 6 migrations `supabase/migrations/20261013*.sql` (sécurité, wilayas, Chargily, appareils, tarifs publics, versions desktop) : procédure dans [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md) | DevOps              |
| A1.3 | Définir `PUBLIC_SITE_URL` et vérifier `PAYMENT_ENCRYPTION_KEY` côté serveur                                                                                                                               | DevOps              |
| A1.4 | Créer un compte de test par rôle et faire la recette manuelle des espaces connectés (menus, accès, mode sombre, RTL)                                                                                      | QA                  |
| A1.5 | Commiter séparément `package-lock.json` (resynchronisé avec `package.json`) — ✅ fait                                                                                                                     | Dev                 |
| A1.6 | Décider du sort de `.env` dans git (contraintes Lovable)                                                                                                                                                  | Responsable produit |

### A2 — Fin de la phase 2 (S2–S6)

- **Communes** : rattachement des ~1 541 communes aux 69 wilayas d'après les textes officiels (JO), table `communes` et sélecteur dépendant de la wilaya.
- **Chargily en production** : contrat marchand, clés, test d'un paiement réel, puis activation de l'abonnement en libre-service (paiement → prolongation automatique).
- **Passerelle SMS** : contrat opérateur ou agrégateur. Interface `SmsProvider` interchangeable. Rappels de RDV, codes OTP.
- **Dossier ANPDP (loi 18-07)** : registre des traitements, mentions et consentements, procédure de déclaration. Il couvre aussi la messagerie (lot B) et le desktop.
- **Hébergement en Algérie** : choix de l'hébergeur, commun aux lots A et B (voir B0).
- **IA** : interrupteur IA par clinique ; étude d'un modèle hébergé localement ; consentement explicite pour le scribe audio.

### A3 — Phase 3 « profondeur clinique » et desktop v2 (S7–S14)

Inchangée par rapport à la roadmap (§ 7, phase 3) : recherche de médecins par wilaya, créneaux en temps réel, CNAS/CASNOS et Chifa, nomenclature des médicaments, espace pharmacie, rôle secrétaire.

Côté desktop : saisie hors ligne des résultats labo et des ordonnances (D5), gestion des conflits (D7).

---

## B. Messagerie électronique @medilink.dz

### B.1 Besoin

Le médecin gère **tout depuis un seul portail** : dossiers, RDV, téléconsultation, et désormais ses **e-mails professionnels** en `prenom.nom@medilink.dz`.

| Exigence                                                | Traduction technique                                                                                                               |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Envoi et réception, options avancées « comme Gmail »    | Webmail complet (voir B.4)                                                                                                         |
| Sécurité avancée et chiffrement                         | TLS obligatoire, chiffrement des boîtes au repos, chiffrement de bout en bout entre utilisateurs MediLink, double authentification |
| Échanges protégés et **stockés en Algérie** (loi 18-07) | Serveurs mail, stockage et sauvegardes dans un datacenter situé en Algérie ; aucun relais ni service tiers hors du pays            |
| Quota initial de **1 Go**, extensible par achat         | Quotas par boîte, achat d'espace via Chargily, mise à jour automatique du quota                                                    |
| Mises à jour **sans toucher au cœur**                   | Module indépendant, relié au cœur par une API versionnée (voir B.3)                                                                |

### B.2 Prérequis (B0, S3–S5) — bloquants

1. **Nom de domaine `medilink.dz`** : vérifier sa disponibilité et l'enregistrer auprès du registre du `.dz` (NIC.dz, géré par le CERIST), avec les justificatifs demandés.
   - Alternative si le nom est pris : `medilink-dz.dz` ou une marque déposée.
2. **Hébergeur en Algérie** : datacenter certifié (opérateur national ou hébergeur privé agréé, à mettre en concurrence).
   - Exigences : IP fixes avec **reverse DNS**, port 25 sortant ouvert, SLA ≥ 99,9 %, sauvegardes hors site en Algérie.
3. **Conformité** :
   - déclaration ANPDP du traitement « messagerie professionnelle de santé » ;
   - politique de conservation et d'archivage ;
   - charte d'usage signée par chaque médecin ;
   - procédure de réquisition judiciaire.
4. **Délivrabilité** : réputation des IP (préchauffage progressif), inscription aux boucles de retour des grands fournisseurs.

### B.3 Architecture — un module « branché » sur le cœur

```
┌──────────── Portail MediLink (cœur, inchangé) ────────────┐
│  Shell, auth Supabase, rôles, paiements, notifications    │
│        ▲ registre de modules (manifest + feature flag)    │
│        │                                                  │
│  ┌─────┴──────── Module « Messagerie » (paquet séparé) ─┐ │
│  │  UI webmail (React, chargée à la demande)            │ │
│  │  Client JMAP  ◄── API Mail Gateway v1 (contrat)      │ │
│  └──────────────────────────────────────────────────────┘ │
└───────────────────────────────┬──────────────────────────┘
                                │ HTTPS (jeton OIDC court)
                     ┌──────────▼───────────┐   Datacenter en Algérie
                     │  Mail Gateway (API)  │── provisioning, quotas, achats
                     ├──────────────────────┤
                     │  Serveur mail        │  SMTP / IMAP / JMAP, antispam,
                     │  (ex. Stalwart)      │  antivirus, chiffrement au repos
                     ├──────────────────────┤
                     │  Stockage chiffré +  │  sauvegardes chiffrées
                     │  sauvegardes (DZ)    │  (2ᵉ site en Algérie)
                     └──────────────────────┘
```

**Isolation du cœur** :

1. **Contrat d'API versionné** (`/mail/v1/...`, OpenAPI) entre le portail et la passerelle. Le cœur ne connaît que ce contrat, jamais le serveur mail.
2. **Le module est un paquet séparé** (`modules/mail`), chargé à la demande et déclaré dans un registre (`src/modules/registry.ts`) :
   - point d'entrée dans le menu ;
   - routes ;
   - permissions requises ;
   - indicateur d'activation (feature flag).

   Le cœur n'importe jamais le module directement.

3. **Déploiements indépendants** :
   - le serveur mail et la passerelle ont leur propre cycle de mise à jour (images conteneur, migrations propres) ;
   - le module UI est versionné à part.

   Une mise à jour de la messagerie ne redéploie pas le cœur, et inversement.

4. **Authentification unique** : la passerelle accepte un jeton OIDC court délivré à partir de la session Supabase. Pas de second mot de passe, et la double authentification du portail s'applique.
5. **Base de données séparée** pour les données mail (comptes, quotas, achats, journaux), sur l'infrastructure algérienne.

**Serveur mail recommandé (à valider par un prototype en B1)** : _Stalwart Mail Server_ (open source, Rust). Il couvre en un seul composant :

- SMTP, IMAP et **JMAP** (l'API moderne utilisée par le webmail) ;
- quotas par compte ;
- filtre antispam ;
- chiffrement des messages au repos avec la clé de l'utilisateur ;
- authentification OIDC.

Alternative éprouvée : Postfix + Dovecot + Rspamd (plus de composants à opérer).

### B.4 Fonctionnalités « type Gmail »

| Catégorie                 | Fonctionnalités                                                                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base                      | Boîte de réception, envoyés, brouillons, corbeille, spam ; conversations groupées ; pièces jointes (jusqu'à 25 Mo) ; éditeur riche ; signature professionnelle (nom, spécialité, n° d'Ordre, cabinet) |
| Organisation              | Libellés, dossiers, étoiles, archivage, filtres et règles automatiques, recherche plein texte avec opérateurs (`de:`, `pj:`, `avant:`)                                                                |
| Productivité              | Réponses types (modèles), envoi programmé, annulation d'envoi (10 s), réponse automatique (absence), rappels de relance, raccourcis clavier                                                           |
| Contacts                  | Carnet d'adresses partagé du cabinet, annuaire MediLink des professionnels vérifiés, autocomplétion                                                                                                   |
| Intégration santé         | Joindre un **dossier patient** ou une **ordonnance** depuis le DPI ; partager un dossier entre médecins MediLink ; ouvrir un e-mail patient dans sa fiche ; transformer un e-mail en RDV              |
| Mobilité                  | Web responsive, IMAP/SMTP pour les clients mail (optionnel, désactivable par la clinique), application desktop (lot D)                                                                                |
| Administration (clinique) | Création de boîtes pour le personnel, boîtes partagées (`accueil@…`), délégation, journal d'audit                                                                                                     |

### B.5 Sécurité et chiffrement

- **Transport** :
  - TLS 1.2+ obligatoire (MTA-STS, TLS-RPT, DANE si le `.dz` est signé DNSSEC) ;
  - SPF, **DKIM** (clés tournantes) et **DMARC** en `p=reject`.
- **Au repos** :
  - boîtes chiffrées par utilisateur ;
  - disques chiffrés ;
  - sauvegardes chiffrées (clés en HSM ou coffre, hébergé en Algérie).
- **De bout en bout entre médecins MediLink** : chiffrement automatique (OpenPGP ou S/MIME géré par la plateforme, clés publiées dans l'annuaire), sans action de l'utilisateur.
- **Vers l'extérieur** : un e-mail contenant des données de santé n'est pas envoyé en clair. Le destinataire reçoit un **lien sécurisé** (consultation sur le portail, code à usage unique par SMS), avec expiration et révocation.
- **Protection** :
  - antispam, antivirus et sandbox des pièces jointes ;
  - détection d'hameçonnage (domaines ressemblants) ;
  - bannière « expéditeur externe ».
- **Comptes** : double authentification obligatoire, alertes de connexion inhabituelle, sessions révocables, mots de passe d'application pour IMAP.
- **Traçabilité** : journal d'audit des accès et des partages de dossiers ; conservation configurable ; export des données (portabilité 18-07).

### B.6 Quotas et achat d'espace

| Élément               | Règle                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Quota initial         | **1 Go** par médecin vérifié (KYC validé)                                                                                           |
| Packs supplémentaires | Ex. +5 Go, +20 Go, +50 Go, mensuels ou annuels. Prix fixés dans l'admin (table `mail_storage_plans`)                                |
| Achat                 | Depuis le portail, paiement Chargily (Edahabia / CIB) ou BaridiMob ; le quota est appliqué au retour du webhook de paiement         |
| Alertes               | E-mail et notification à 80 % et 95 % ; à 100 %, réception suspendue (rebond temporaire 4xx) et envoi bloqué, sans perte de données |
| Fin d'abonnement      | Période de grâce de 30 jours, puis lecture seule ; jamais de suppression silencieuse                                                |
| Comptage              | Messages et pièces jointes ; les dossiers patients partagés par lien ne sont pas comptés (stockés dans le DPI)                      |

### B.7 Découpage (S7–S14)

| Étape | Contenu                                                                                                                                                                                               | j/h |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| B1    | Infrastructure : serveurs en Algérie, DNS (MX, SPF, DKIM, DMARC, MTA-STS), serveur mail, antispam, sauvegardes, supervision ; prototype de validation                                                 | 45  |
| B2    | Passerelle `mail/v1` (provisioning, OIDC, quotas), registre de modules dans le cœur, module webmail (lecture, envoi, conversations, recherche, libellés, filtres, modèles, pièces jointes, signature) | 110 |
| B3    | Quotas et achat d'espace (Chargily), chiffrement de bout en bout interne, liens sécurisés externes, intégration au DPI                                                                                | 45  |
| B4    | Tests de charge, audit de sécurité (pentest), pilote avec 20 médecins, ouverture progressive                                                                                                          | 30  |

Critères de sortie : délivrabilité vérifiée vers les grands fournisseurs (score SPF/DKIM/DMARC conforme), pentest sans faille critique, restauration de sauvegarde testée, temps d'ouverture d'une boîte inférieur à 1 s.

---

## C. Nouveau design : « Andalousie moderne »

### C.1 Intention

Raconter que **MediLink prolonge l'excellence médicale andalouse** :

- Al-Zahrawi (Abulcasis), père de la chirurgie, à Cordoue ;
- Ibn Zuhr (Avenzoar), pionnier de la médecine expérimentale ;
- Ibn Rushd (Averroès) ;
- Ibn al-Khatib et sa théorie de la contagion.

Cet héritage se combine avec la **modernité** d'une plateforme connectée.

Les forces à rendre visibles :

| Force de la solution                                              | Expression visuelle                                                                                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Liaison entre les acteurs (médecins, labos, pharmacies, patients) | Motif de l'**étoile à huit branches** dont les branches relient des pictogrammes d'acteurs ; lignes de connexion animées |
| Rapidité de communication                                         | Micro-animations courtes (150–250 ms), transitions fluides, indicateurs temps réel                                       |
| Précision et disponibilité de l'historique médical                | Frise chronologique du patient inspirée des frises de stuc ; grilles géométriques rigoureuses                            |
| Transmission facile du dossier entre médecins                     | Composant « transmettre le dossier » mis en avant, avec arc (porte) symbolique                                           |
| Prise de RDV facile, téléconsultation                             | Parcours en 3 étapes illustrés ; cartes d'action sous forme d'arcs outrepassés stylisés                                  |

### C.2 Leçon du premier essai

Un thème « mauresque » a déjà existé (mai 2026 : dossier `andalusia/`, couleurs ivoire, lapis et laiton) avant d'être remplacé par le style actuel. Pour réussir cette fois :

- **L'ornement est une couche, pas la structure** : motifs en fond très léger (opacité 3–6 %), réservés aux zones de marque (landing, en-têtes de section, écrans vides, connexion). **Jamais** derrière des données médicales ou des formulaires.
- **Lisibilité clinique d'abord** : contraste WCAG AA, densité adaptée aux écrans pros, aucun ornement dans les tableaux et le DPI.
- **Performance** : motifs en SVG inline réutilisables (< 2 Ko chacun), pas d'images lourdes ; budget de 200 ko par route maintenu.
- **Mise en œuvre par les tokens** : le passage aux tokens sémantiques (phase 1) permet de changer d'identité **sans réécrire les pages**.

### C.3 Système de design

- **Palette** (à affiner en C1, contrastes vérifiés en clair et en sombre) :

  | Rôle            | Inspiration                           | Usage                                                       |
  | --------------- | ------------------------------------- | ----------------------------------------------------------- |
  | `primary`       | Bleu lapis des zelliges de l'Alhambra | Actions, liens, navigation                                  |
  | `accent`        | Vert émeraude andalou                 | Succès, santé, validations                                  |
  | `gold`          | Or et laiton des muqarnas             | Distinctions (médecin vérifié), éléments premium, sans abus |
  | `terracotta`    | Terre cuite de Cordoue                | Alertes douces, mises en avant                              |
  | `ivory` / `ink` | Stuc ivoire / encre                   | Fonds clairs / texte et mode sombre « nuit de Grenade »     |

- **Typographie** :
  - arabe : une coufique moderne pour les titres de marque (ex. Reem Kufi ou Alexandria) et une naskh lisible pour le texte (Cairo conservé ou IBM Plex Sans Arabic) ;
  - latin : un humaniste élégant pour les titres de marque (ex. Fraunces), DM Sans pour l'interface ;
  - un tifinagh harmonisé.
- **Motifs** (bibliothèque `src/components/brand/andalus/`) :
  - étoile à 8 branches (Rub el-Hizb) ;
  - entrelacs géométrique de type zellige (tuile SVG répétable) ;
  - arc outrepassé (cadres d'images, cartes d'action) ;
  - frise de muqarnas stylisée (séparateurs) ;
  - arabesque fine (coins).
- **Composants signature** : en-tête de landing avec arc et constellation d'acteurs ; cartes d'accès rapide en arcs ; frise chronologique patient ; écran de connexion avec motif animé lent ; badge « médecin vérifié » doré ; états vides illustrés.
- **Logo** : évolution du « M » actuel, inscrit dans une étoile à 8 branches stylisée (déclinaison monochrome pour les ordonnances imprimées).
- **Mouvement** : animations discrètes respectant `prefers-reduced-motion`.

### C.4 Livrables et étapes

| Étape                   | Contenu                                                                                                                                                                                                 | j/h |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| C1 Direction artistique | Moodboard (Alhambra, Mezquita de Cordoue, manuscrits d'Al-Zahrawi), 2 pistes graphiques, tests auprès de 10 médecins et 10 patients, choix                                                              | 15  |
| C2 Système de design    | Tokens (clair et sombre), typographies, bibliothèque de motifs SVG, composants signature, guide d'usage (où l'ornement est interdit), page `/design` interne                                            | 40  |
| C3 Déploiement          | Landing et pages publiques (storytelling de l'héritage andalou et des forces), écrans d'authentification, shell applicatif, tableaux de bord, desktop, e-mails transactionnels, impression d'ordonnance | 55  |
| C4 Contrôle             | Audit d'accessibilité, tests visuels RTL (mise à jour des références), mesure des performances                                                                                                          | 10  |

Critères de sortie : contraste AA partout, aucune régression de performance supérieure à 5 %, adhésion d'au moins 70 % lors des tests utilisateurs.

---

## D. Serveur de mises à jour desktop et tutoriels

### D.1 Mises à jour automatiques de MediLink Desktop

**Fonctionnement côté application** (`electron-updater`) :

1. **À chaque démarrage**, puis toutes les 6 heures, l'application interroge le serveur de mises à jour.
2. Si une version plus récente existe sur son canal (`stable`, `beta`), elle est téléchargée en arrière-plan (téléchargement différentiel).
3. L'utilisateur voit « Mise à jour prête » et peut redémarrer maintenant ou plus tard. Une **mise à jour obligatoire** (faille de sécurité) s'installe au redémarrage suivant, sans possibilité de la repousser.
4. **Vérifications de sécurité** : somme SHA-512 du paquet ; **signature Authenticode** contrôlée avant installation (d'où l'obligation de signer) ; uniquement en HTTPS.
5. Les données locales chiffrées ne sont jamais touchées par une mise à jour. Les migrations de la base locale sont versionnées et exécutées au démarrage.

**Serveur de mises à jour** (dans la plateforme, sans nouvelle infrastructure) :

| Élément                  | Détail                                                                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stockage                 | Bucket privé `desktop-releases` (Supabase Storage). À migrer vers l'hébergement en Algérie avec le lot B.                                                                                                                            |
| Table `desktop_releases` | version, canal, plateforme, fichiers et sommes, notes de version (ar et fr), **déploiement progressif en %**, version minimale exigée, date de publication, statut                                                                   |
| Endpoint                 | `/api/public/desktop/update/{canal}/{plateforme}/latest.yml` : génère le manifeste `electron-updater` à partir de la release active, applique le déploiement progressif (hachage de l'identifiant d'appareil) et la version minimale |
| Téléchargement           | URL signée à durée courte vers le fichier `.exe` / `.blockmap`                                                                                                                                                                       |
| Administration           | Page `/admin/desktop-releases` : publier (upload), passer de bêta à stable, suspendre une version, consulter les appareils par version (table `user_devices.app_version`)                                                            |
| Publication              | Script CI `npm run release` : build, signature, upload et création de la release en statut « bêta »                                                                                                                                  |

### D.2 Tutoriels et centre d'aide relié à la plateforme

- **Centre d'aide `/aide`** (public, arabe, français, anglais) :
  - guides par rôle (médecin, clinique, labo, fournisseur, patient) ;
  - recherche plein texte ;
  - vidéos courtes ;
  - FAQ (réutilise `faq_entries`) ;
  - pages « Nouveautés » liées aux notes de version.
- **Contenu administrable** : tables `help_articles` et `help_tours`, éditées depuis `/admin/aide` avec l'éditeur riche existant, avec versions et statut publié ou brouillon.
- **Tutoriel intégré** :
  - visites guidées pas à pas (bibliothèque légère type _driver.js_) déclenchées à la première visite d'un espace : agenda, dossier patient, téléconsultation, paiement, messagerie ;
  - rejouables depuis le menu « Aide » ;
  - progression mémorisée par utilisateur.
- **Aide contextuelle** : bouton « ? » dans l'en-tête de chaque page, qui ouvre l'article lié à la route (`help_articles.route`).
- **Lien avec le desktop** :
  - l'application desktop ouvre `/aide?source=desktop&version=x.y.z` (menu « Tutoriel » et premier lancement) ;
  - les notes de version de chaque mise à jour renvoient vers l'article « Nouveautés » correspondant ;
  - un parcours d'activation est expliqué hors ligne avec une aide embarquée minimale.

### D.3 Étapes

> **Avancement (13 octobre 2026)** : **D1 livré**.
>
> - Migration `20261013170000_desktop_releases.sql` (table, bucket privé).
> - Endpoints `/api/public/desktop/update/…` et `/api/public/desktop/download/…`.
> - Page `/admin/desktop-releases`.
> - `electron-updater` et bandeau dans le desktop, script `npm run release`.
> - Tests unitaires.
>
> Restent : l'achat du certificat de signature (décision E6), l'application de la migration et le réglage de la taille maximale des fichiers Storage. Le déploiement progressif repose sur le `stagingPercentage` natif d'electron-updater (tirage aléatoire stable par poste) plutôt que sur un hachage côté serveur.
>
> **D2 livré (14 octobre 2026)** : centre d'aide `/aide`, administration `/admin/aide`, aide contextuelle « ? », 5 visites guidées, nouveautés, liens et aide hors ligne dans le desktop. Détail dans [PLAN-FINALISATION.md](PLAN-FINALISATION.md) (étape É2).

| Étape | Contenu                                                                                                                                              | j/h |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| D1    | `electron-updater` dans le desktop, table `desktop_releases`, endpoint de manifeste, page admin de publication, script de release, signature de code | 25  |
| D2    | Centre d'aide `/aide`, administration du contenu, visites guidées, aide contextuelle, lien desktop, premiers contenus (10 guides, 5 visites)         | 35  |

Critères de sortie :

- une mise à jour publiée en bêta atteint 100 % des postes bêta en moins de 24 h ;
- une version suspendue n'est plus proposée ;
- chaque espace principal a sa visite guidée en arabe et en français.

---

## E. Décisions à prendre

| #   | Décision                                                      | Recommandation                                                                                                          | Échéance |
| --- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | Hébergeur en Algérie (plateforme + messagerie)                | Appel d'offres auprès de 3 hébergeurs agréés ; critères : certification, IP fixes et reverse DNS, port 25, SLA, 2ᵉ site | S3       |
| 2   | Enregistrement de `medilink.dz`                               | Vérifier la disponibilité **immédiatement** (délais administratifs)                                                     | S1       |
| 3   | Serveur mail                                                  | Prototype Stalwart en B1 ; repli sur Postfix + Dovecot + Rspamd                                                         | S7       |
| 4   | Prix des packs de stockage mail                               | Grille à fixer avec le modèle économique (coût stockage + sauvegardes + support)                                        | S10      |
| 5   | Piste graphique andalou-moderne                               | Choix après les tests utilisateurs de C1                                                                                | S4       |
| 6   | Certificat de signature de code (Authenticode, idéalement EV) | Indispensable pour D1 et pour éviter SmartScreen                                                                        | S2       |
| 7   | Budget et équipe                                              | +1 ingénieur système/réseau (lot B), designer à temps plein sur S2–S8                                                   | S1       |

## F. Risques

| Risque                                                             | Impact | Mitigation                                                                                          |
| ------------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------- |
| Délivrabilité faible des e-mails (nouvelles IP, nouveau domaine)   | Fort   | Préchauffage des IP, DMARC strict, surveillance des listes noires, relais de secours **en Algérie** |
| Délais administratifs (domaine `.dz`, ANPDP, hébergeur)            | Fort   | Démarrer B0 dès S1–S3, en parallèle des autres lots                                                 |
| Coût d'exploitation d'un service mail (support, spam, sauvegardes) | Moyen  | Automatisation, supervision, quotas payants qui financent le stockage                               |
| Rejet d'un design trop chargé (comme le premier essai)             | Moyen  | Ornement en couche légère, tests utilisateurs avant le déploiement, déploiement progressif          |
| Mise à jour défectueuse diffusée à tous les postes                 | Fort   | Canal bêta, déploiement progressif en %, suspension immédiate d'une version                         |
