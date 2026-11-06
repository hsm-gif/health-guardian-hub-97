# MediLink — Analyse produit, marché algérien et feuille de route

> Version 1.0 — 13 octobre 2026
> **Suite** : [PLAN-V2.md](PLAN-V2.md) (messagerie @medilink.dz, design andalou-moderne, mises à jour desktop et tutoriels), [PLAN-FINALISATION.md](PLAN-FINALISATION.md) (état d'avancement et étapes restantes) et [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md).
> Périmètre : application web MediLink (TanStack Start + Supabase), positionnée comme **super-app santé** : soins, gestion de cabinet et clinique, laboratoire, commerce médical, communauté.
> Sources : analyse du code de ce dépôt (151 routes, 94 migrations, environ 190 tables). Les éléments de marché marqués _(à valider)_ doivent être confirmés par une étude terrain ou juridique avant d'engager des développements.

---

## 1. Résumé exécutif

**Forces.** Le périmètre fonctionnel est exceptionnel pour un produit de cet âge.

| Domaine                      | Ce qui existe                                                       |
| ---------------------------- | ------------------------------------------------------------------- |
| Soins                        | DPI, agenda, file d'attente avec écran TV, téléconsultation LiveKit |
| Laboratoire                  | Connexion des automates en ASTM/HL7, signature des résultats        |
| Imagerie et interopérabilité | DICOM, FHIR                                                         |
| IA                           | Scribe, aide à la décision, contrôle d'ordonnance, RAG médical      |
| Gestion                      | Stock par lots, comptabilité, appels d'offres fournisseurs          |
| Multi-acteurs                | Patient, médecin, clinique, labo, fournisseur, admin                |
| Langues                      | Interface en arabe (RTL), français, anglais, tamazight              |
| Communauté et commerce       | Social, reels, live, publicité, boutiques                           |

**Faiblesses.**

- **Finition et cohérence.**
  - La navigation menait à des impasses.
  - Il y avait trois logiques de redirection concurrentes.
  - Le mode sombre était inactif.
  - Beaucoup de textes restent codés en dur en français.
- **Monétisation non opérationnelle.**
  - Les passerelles SATIM, Edahabia et Stripe sont des stubs.
  - Les abonnements sont activés à la main.
  - Le gel des essais n'est jamais planifié.
- **Conformité algérienne absente.**
  - Rien sur CNAS, CASNOS ou la carte Chifa.
  - Rien sur la loi 18-07, alors que des données médicales sont envoyées à un fournisseur d'IA étranger.
  - Pas de référentiel des wilayas et communes.
  - Pas de nomenclature nationale des médicaments.

**Les 5 priorités.**

1. **Sécurité et hygiène** : secrets, règles d'accès en base (RLS), webhooks, tests d'accès. Phase 0.
2. **Navigation et système de design unifiés.** Phase 1, livrée avec ce document (§ 9).
3. **Paiements locaux et conformité 18-07 / ANPDP**, qui conditionnent tout lancement commercial. Phase 2.
4. **Tiers payant CNAS/CASNOS et chaîne ordonnance → pharmacie** : la différenciation décisive sur le marché algérien. Phase 3.
5. **Mobile d'abord** (PWA puis application native) avec un mode dégradé hors ligne. Phase 5.

---

## 2. Inventaire fonctionnel

Légende : ✅ opérationnel · 🟡 partiel ou à fiabiliser · 🔴 stub ou absent

### 2.1 Espace public

| Module                                          | Routes                                               | État | Remarques                                                                                                                                          |
| ----------------------------------------------- | ---------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing, À propos, Contact, FAQ, Presse, Démo   | `/`, `/about`, `/contact`, `/faq`, `/press`, `/demo` | 🟡   | En-tête et pied de page unifiés en phase 1. Contenus encore en français codé en dur. Les téléchargements de `/press` sont « bientôt disponibles ». |
| Tarifs                                          | `/pricing`                                           | 🔴   | Codés en dur : 9 900 DA « Cabinet ». Ils ne correspondent pas aux plans en base (`free`, `pro` 2 500 DA, `max` 8 000 DA).                          |
| Blog santé                                      | `/blog`, `/blog/$slug`                               | ✅   | À vérifier : nettoyage du HTML (`dangerouslySetInnerHTML`).                                                                                        |
| Annuaire et prise de RDV                        | `/book/$doctorId`, `/clinic/$slug`, `/u/$id`         | 🟡   | Pas de moteur de recherche par spécialité et wilaya.                                                                                               |
| Vérification d'ordonnance et résultats par lien | `/verify-prescription/$token`, `/r/$token`           | ✅   |                                                                                                                                                    |
| Comparateur, boutiques                          | `/compare`, `/shop/$slug`, `/p/$slug`                | ✅   |                                                                                                                                                    |

### 2.2 Patient

| Module                                                                | État | Remarques                                                                          |
| --------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------- |
| Portail : RDV, réservation, visites, ordonnances, analyses, documents | ✅   | Onglets accessibles par lien (`?tab=`) depuis la phase 1.                          |
| Demandes, résultats, transactions                                     | ✅   | **Corrigé en phase 1** : ces pages affichaient le portail au lieu de leur contenu. |
| Téléconsultation (vidéo LiveKit, invités, consentement)               | ✅   |                                                                                    |
| Messagerie, assistance, panier, commandes                             | ✅   | Accès débloqués en phase 1 : la protection d'accès bloquait le patient.            |
| Paiement en ligne                                                     | 🔴   | Dépend des passerelles.                                                            |

### 2.3 Médecin et clinique

| Module                                                 | État | Remarques                                                                                                  |
| ------------------------------------------------------ | ---- | ---------------------------------------------------------------------------------------------------------- |
| Tableau de bord, agenda, patients, DPI                 | ✅   |                                                                                                            |
| IA : scribe, aide à la décision, contrôle d'ordonnance | 🟡   | Passe par la passerelle IA Lovable (Gemini), donc des données sont envoyées hors d'Algérie : risque 18-07. |
| Codage                                                 | 🟡   | CIM-10 et CCAM (nomenclature française), pas de nomenclature algérienne (NGAP DZ _(à valider)_).           |
| File d'attente et écran salle d'attente                | ✅   |                                                                                                            |
| Stock, lots, alertes de péremption                     | ✅   |                                                                                                            |
| Comptabilité, export, sauvegarde                       | 🟡   | Pages qui n'étaient reliées à aucun menu avant la phase 1.                                                 |
| Personnel, salles, appels d'offres                     | 🟡   | Pages qui n'étaient reliées à aucun menu avant la phase 1.                                                 |
| Synchronisation agenda Google/Outlook                  | 🔴   | Stub (`stub: true`).                                                                                       |
| Vérification KYC, carte CPS, Ordre des médecins        | 🟡   | La correspondance avec l'Ordre est un stub. Le concept de carte CPS est français.                          |
| SMS                                                    | 🔴   | Tables présentes, aucun opérateur branché.                                                                 |

### 2.4 Laboratoire

| Module                                                          | État |
| --------------------------------------------------------------- | ---- |
| Échantillons et étiquettes, factures labo                       | ✅   |
| Automates ASTM/HL7 (API publique), signature des résultats, PDF | ✅   |
| Création des comptes techniciens depuis l'interface             | 🔴   |

### 2.5 Fournisseur et commerce

| Module                                                               | État                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Boutique, produits, commandes reçues                                 | ✅                                                                                    |
| Constructeur de boutiques (modèles, tests A/B, pixels, statistiques) | ✅                                                                                    |
| Publicité (posts sponsorisés, statistiques)                          | 🟡 Les statistiques sont falsifiables, car la règle d'accès en insertion est ouverte. |

### 2.6 Communauté

| Module                           | État                                                  |
| -------------------------------- | ----------------------------------------------------- |
| Fil social, groupes, sondages    | ✅                                                    |
| Reels, live et pièces virtuelles | 🟡 Les pièces ne sont pas reliées à un paiement réel. |
| Modération                       | 🟡 Interface minimale.                                |

### 2.7 Administration plateforme

| Module                                                  | État                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Vérifications, médecins, fournisseurs, CPS, permissions | ✅                                                                             |
| Plans, promotions, codes de facturation, maladies       | ✅                                                                             |
| KPI                                                     | 🟡 Affichés en €, pas en DA.                                                   |
| Paiements SATIM, Edahabia, Stripe                       | 🔴 Configuration seulement, pas de redirection ni de confirmation de paiement. |
| SSO SAML                                                | 🔴 Stockage de configuration seulement.                                        |
| Épidémiologie, RAG, clés API, webhooks, FHIR            | ✅                                                                             |

---

## 3. Étude du marché algérien

### 3.1 Contexte

- **Population** : environ 47 millions d'habitants, jeune et largement équipée en smartphones Android. Usage massif de WhatsApp et Facebook, avec une connexion mobile de qualité variable selon les wilayas.
- **Système mixte** :
  - secteur public : CHU, EPH, EPSP, polycliniques ;
  - secteur privé en forte croissance : cabinets, cliniques, laboratoires, centres d'imagerie.
- **Parcours patient actuel** : prise de RDV surtout par téléphone ou sur place. Ordonnances papier. Résultats d'analyses retirés au labo. Paiement majoritairement en espèces.
- **Assurance maladie** :
  - CNAS pour les salariés, CASNOS pour les non-salariés ;
  - carte électronique **Chifa** avec tiers payant en pharmacie conventionnée ;
  - remboursement de l'acte médical privé faible : tarifs de référence anciens _(à valider)_.

### 3.2 Paiement

| Moyen                                           | Usage                                                                                    | Intégration MediLink                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Espèces                                         | Dominant                                                                                 | Encaissement sur place à tracer (déjà prévu : `on_site`)                                     |
| CIB, carte Edahabia (via SATIM / GIE Monétique) | En croissance pour le e-paiement                                                         | Stubs à finaliser                                                                            |
| **Chargily Pay**                                | Passerelle locale CIB/Edahabia, courante chez les e-commerçants _(conditions à valider)_ | **Absente**, à ajouter en priorité                                                           |
| **BaridiMob** (Algérie Poste)                   | Virements mobiles très répandus                                                          | **Absent** : paiement par preuve de virement, puis paiement direct si une API est disponible |
| Stripe                                          | Non disponible pour les marchands algériens                                              | À garder pour la diaspora et les clients étrangers seulement                                 |

### 3.3 Cadre légal _(revue juridique obligatoire)_

- **Loi 18-11 relative à la santé** : encadre la télémédecine et l'exercice des professionnels.
  - Prévoir le consentement du patient, l'identification du praticien et la traçabilité des actes.
- **Loi 18-07 sur la protection des données personnelles**, autorité **ANPDP** :
  - les données de santé sont des données sensibles ;
  - déclaration ou autorisation préalable ;
  - registre des traitements ;
  - droits des personnes ;
  - **transfert vers l'étranger soumis à autorisation**.
  - Conséquences directes pour MediLink : l'hébergement Supabase et la passerelle IA Lovable/Gemini sont hors d'Algérie.
- **Hébergement des données de santé** : privilégier un hébergement en Algérie, ou obtenir une autorisation de transfert. Prévoir une architecture permettant de basculer vers une base en Algérie.
- **Ordre des médecins / CNOM** : vérifier les inscriptions des praticiens et respecter la déontologie, notamment l'interdiction de la publicité médicale. Cela impacte le module publicité, qui doit être limité aux fournisseurs et aux produits.
- **Médicaments** : nomenclature nationale (ministère de l'Industrie pharmaceutique, ANPP) _(à valider)_, prix publics réglementés.

### 3.4 Langues et territoire

- Arabe (RTL) et français obligatoires. Tamazight en caractères latins et tifinagh pour l'inclusion. Darija pour les contenus patients (vidéos, messages vocaux).
- **69 wilayas** depuis la réorganisation territoriale de 2026. Les 11 nouvelles wilayas (59 à 69 : Aflou, Barika, El Kantara, Bir El Ater, El Aricha, Ksar Chellala, Aïn Oussara, Messaad, Ksar El Boukhari, Bou Saâda, El Abiodh Sidi Cheikh) suivent la numérotation du décret présidentiel publié au JO n°40. Les communes, environ 1 541, sont réparties entre anciennes et nouvelles wilayas. La wilaya est le critère de recherche n°1 des patients.

### 3.5 Concurrence

- **Locale** : plusieurs annuaires et plateformes de RDV algériens, de taille modeste _(recensement à faire : couverture, prix, fonctionnalités)_. Logiciels de cabinet installés localement, souvent sans cloud.
- **Régionale** : DabaDoc (Maghreb), Vezeeta (Égypte, Golfe), Altibbi (téléconsultation en arabe), Med.tn (Tunisie).
- **Opportunité** : aucun acteur ne combine aujourd'hui DPI, labo, tiers payant Chifa et paiement local. MediLink peut devenir l'« OS de santé » algérien.

### 3.6 Persona et proposition de valeur

| Persona                       | Douleur                                                  | Proposition MediLink                                                                               |
| ----------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Patient urbain de 25 à 45 ans | Files d'attente, RDV par téléphone, résultats papier     | Recherche par wilaya et spécialité, RDV en ligne, résultats et ordonnances dans l'app, rappels SMS |
| Médecin libéral               | Agenda papier, absences des patients, aucune statistique | Agenda, rappels, DPI, ordonnances sécurisées, téléconsultation                                     |
| Clinique ou polyclinique      | Coordination entre services, stock, comptabilité         | Multi-praticiens, file d'attente, stock par lots, comptabilité, tableaux de bord                   |
| Laboratoire                   | Saisie manuelle, remise des résultats                    | Connexion des automates, signature, envoi sécurisé                                                 |
| Fournisseur ou grossiste      | Prospection, devis                                       | Catalogue, appels d'offres, boutique                                                               |

---

## 4. Benchmark mondial et écarts

Acteurs de référence :

- **Doctolib** (France, Allemagne) : prise de RDV et logiciel praticien.
- **Practo** (Inde) : marketplace et logiciel Ray.
- **Docplanner / Doctoralia** : marketplace internationale.
- **Vezeeta** et **Altibbi** : région MENA.
- **Epic MyChart** : portail patient.
- **Teladoc** : téléconsultation.
- **Zocdoc** : recherche et assurance.

| Fonctionnalité                                      | Référence                       | MediLink                                             | Écart                                                                             | Priorité            |
| --------------------------------------------------- | ------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------- |
| Recherche médecin (spécialité, lieu, disponibilité) | Doctolib, Zocdoc                | Profils publics sans moteur de recherche             | Recherche par wilaya/commune, spécialité, prochaine disponibilité, langue parlée  | **P1**              |
| Prise de RDV en 3 clics avec créneaux réels         | Doctolib                        | Formulaire de demande avec validation par le médecin | Créneaux réservables en temps réel, motifs de consultation, règles de délai       | **P1**              |
| Rappels SMS et WhatsApp, liste d'attente            | Doctolib, Practo                | Tables présentes, pas d'opérateur                    | Passerelle SMS locale, rappels J-1 et H-2, confirmation par réponse               | **P1**              |
| Salle d'attente virtuelle, file en temps réel       | Doctolib, Teladoc               | ✅ File et écran TV                                  | Position dans la file envoyée au patient par SMS ou web                           | P2                  |
| Portail patient (dossier, résultats, partage)       | MyChart                         | ✅ Portail                                           | Partage familial (enfants, parents âgés), carnet de vaccination                   | P2                  |
| Tiers payant et remboursement                       | Doctolib (Carte Vitale), Zocdoc | 🔴                                                   | Lecture de la carte Chifa et feuille de soins électronique (via partenaire agréé) | **P1**              |
| Ordonnance électronique transmise à la pharmacie    | Doctolib, Practo                | Ordonnance avec QR de vérification                   | Envoi direct à une pharmacie et suivi de disponibilité du médicament              | **P1**              |
| Paiement en ligne et pré-autorisation               | Doctolib, Teladoc               | 🔴                                                   | Chargily/SATIM/Edahabia, acompte de réservation                                   | **P1**              |
| Logiciel praticien complet                          | Doctolib Pro, Practo Ray        | ✅ Très riche                                        | Modèles de consultation par spécialité, raccourcis, dictée                        | P2                  |
| Interopérabilité (FHIR, HL7, DICOM)                 | Epic                            | ✅                                                   | Annuaire de partenaires, API documentée publiquement                              | P3                  |
| IA clinique                                         | Doctolib (assistant), Epic      | ✅ Scribe, aide à la décision                        | Hébergement conforme, anonymisation, évaluation clinique                          | **P1** (conformité) |
| Application mobile native et notifications push     | Tous                            | 🔴 Web seulement, pas de PWA                         | PWA installable, puis app native                                                  | **P1**              |
| Hors ligne / réseau faible                          | Practo (marchés émergents)      | Cache des requêtes seulement                         | Service worker, files de synchronisation                                          | P2                  |
| Avis vérifiés                                       | Practo, Zocdoc                  | 🟡 Avis praticiens                                   | Avis liés à un RDV honoré, modération                                             | P3                  |
| Communauté, contenus santé                          | Altibbi                         | ✅ Social, blog, live                                | Questions-réponses médicales modérées, contenu en darija                          | P3                  |
| Accessibilité WCAG 2.1 AA                           | Doctolib, MyChart               | 🟡                                                   | Audit complet, contrastes, navigation clavier                                     | P2                  |

---

## 5. Navigation et UX cible

### 5.1 Principes (mis en œuvre en phase 1)

1. **Une seule source de vérité** : [src/lib/navigation.ts](../src/lib/navigation.ts) définit pour chaque rôle :
   - l'accueil (`getRoleHome`) ;
   - le menu (`getNavSections`) ;
   - les onglets mobiles (`getMobileTabs`) ;
   - les règles d'accès (`resolveRedirect`).
2. **Un layout par espace** :
   - **Pros** : barre latérale groupée et repliable (pattern Doctolib Pro), placée à droite en RTL.
   - **Patients** : en-tête simple et onglets mobiles (pattern MyChart et apps grand public).
   - **Public** : en-tête et pied de page unifiés.
   - **Connexion et inscription** : en-tête minimal.
3. **Aucune impasse** : chaque lien de menu est accessible au rôle qui le voit, ce qui est vérifié automatiquement (§ 9.3).
4. **Fil d'Ariane** « Section › Page » sur ordinateur, bouton Retour qui revient à l'accueil du rôle quand il n'y a pas d'historique.
5. **Mobile** : au plus 4 onglets plus « Plus », qui ouvre le menu complet. Le contenu n'est plus masqué par la barre du bas.

### 5.2 Arborescence par rôle

```
Médecin / Admin clinique
├── Soins        : Tableau de bord · Rendez-vous · Patients · File d'attente · Téléconsultation · Analyses · Modèle d'ordonnance
├── Gestion      : [clinique] Ma clinique · Personnel · Stock · Lots · Salles & équipements · Appels d'offres · Fournisseurs
│                  [clinique] Comptabilité · Export · Statistiques · Audit médical · Sauvegarde
├── Commerce     : Mes boutiques · Publicité · Performances pub
├── Communauté   : Communauté · Vidéos · Live · (médecin) Rédiger un article
└── Compte       : Profil · Abonnement · Sécurité · Vérification · Synchronisation agenda · Paramètres · Assistance

Patient
├── Ma santé     : Mon espace · Prendre RDV · Téléconsultation · Mes résultats · Mes demandes
├── Achats       : Panier · Mes commandes · Favoris · Paiements
├── Communauté   : Communauté · Vidéos · Live
└── Compte       : Messages · Notifications · Paramètres · Assistance

Laboratoire   : Tableau de bord · Analyses · Factures labo · Fournisseurs (+ Communauté, Compte)
Fournisseur   : Tableau de bord · Produits · Commandes reçues · Boutiques · Commandes boutiques · Publicité (+ Communauté, Compte)
Admin plateforme : Administration · Vérifications · Indicateurs · Paiements · Modération · Blog · SMS · Intégrations
```

### 5.3 Évolutions UX suivantes (phases 2 à 5)

- **Recherche globale** (⌘K) : patients, RDV, pages, commandes.
- **Sélecteur d'espace** pour les comptes à plusieurs rôles (Admin ↔ Cabinet).
- **Onboarding guidé par rôle** : liste de démarrage (profil, horaires, premier patient).
- **Centre de notifications** temps réel : il est aujourd'hui minimal (25 lignes).

---

## 6. Système de design

| Sujet             | État après la phase 1                                                                              | Suite                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Tokens de couleur | Palette oklch claire et sombre ; ajout de `info` ; alias hérités supprimés                         | Remplacer les quelque 238 couleurs codées en dur (amber, emerald…) par `success`, `warning`, `info`, `destructive` |
| Mode sombre       | ✅ Clair / Sombre / Système, sans flash au chargement, notifications (toasts) adaptées             | Vérifier les contrastes page par page                                                                              |
| RTL               | Shell en propriétés logiques (`ms`, `me`, `start`, `end`), sidebar inversée                        | Migrer environ 350 classes physiques (`ml`, `mr`, `left`, `right`) vers des classes logiques                       |
| Typographie       | DM Sans / Space Grotesk / Cairo, ajout de Noto Sans Tifinagh, suppression des polices non chargées | Échelle typographique documentée                                                                                   |
| Composants d'état | `PageHeader`, `EmptyState`, `LoadingState` (squelettes), `ErrorState`, états par défaut du routeur | Les appliquer aux pages restantes (environ 50 pages ont un spinner maison)                                         |
| Erreurs           | 404 et erreur traduites (ar, fr, en), page d'erreur serveur bilingue et brandée                    | Suivi des erreurs (Sentry ou équivalent)                                                                           |
| Icônes et PWA     | Favicon SVG, icônes 192, 512 et maskable, manifeste corrigé, zoom réactivé                         | Service worker, mode hors ligne                                                                                    |
| Marque            | « MedPulse » et « العيادة » remplacés par MediLink / ميديلينك                                      | Charte graphique, logotype arabe                                                                                   |
| Accessibilité     | Lien « Aller au contenu », `aria-label` sur les boutons icônes, zoom autorisé                      | Audit WCAG 2.1 AA complet                                                                                          |

---

## 7. Feuille de route détaillée

Cadence : sprints de 2 semaines. S1 commence le **lundi 19 octobre 2026**.

### Phase 0 — Hygiène et sécurité (S1 : 19 oct. – 1er nov. 2026) — 🟡 en grande partie livrée

| #    | Livrable                                                                                                                                                                                                                                                    | État                                                                                                                                                                                                                                                                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | Retirer `.env` du suivi git et l'ajouter à `.gitignore`                                                                                                                                                                                                     | ⏸ **Décision à prendre**. Le fichier ne contient que l'URL Supabase et la clé publique (conçue pour être exposée). La synchronisation Lovable s'appuie probablement sur ce fichier : à retirer seulement si le projet quitte Lovable ou si les variables sont configurées ailleurs. |
| 0.2  | Statistiques pub : suppression de toute insertion côté client dans `ad_impressions`, `ad_clicks` et `ad_events`. Les écritures se font déjà uniquement côté serveur (`ads.functions.ts`).                                                                   | ✅ Migration `20261013120000_phase0_security_hardening.sql`                                                                                                                                                                                                                         |
| 0.2b | Notifications : la règle « insertion pour soi uniquement » était déjà en place, mais elle cassait silencieusement la notification d'assignation de tâche (insertion côté client dans `TasksManager`). Elle est remplacée par un trigger `SECURITY DEFINER`. | ✅ Même migration                                                                                                                                                                                                                                                                   |
| 0.3  | Vérification de la signature du webhook Stripe : HMAC-SHA256, comparaison à temps constant, tolérance de 5 min contre le rejeu, plusieurs `v1` acceptés                                                                                                     | ✅ [stripe-signature.server.ts](../src/lib/stripe-signature.server.ts) ; un appel non signé ou falsifié renvoie 401                                                                                                                                                                 |
| 0.4  | `freeze_expired_trials()` planifiée chaque heure (pg_cron) ; exécution retirée aux rôles `anon` et `authenticated`                                                                                                                                          | ✅ Même migration                                                                                                                                                                                                                                                                   |
| 0.5  | Nettoyage du HTML des articles à l'affichage, en plus de l'écriture (la règle d'accès en base permet aux auteurs d'écrire directement dans `blog_posts`)                                                                                                    | ✅ [sanitize-html.ts](../src/lib/sanitize-html.ts), partagé entre l'écriture et l'affichage                                                                                                                                                                                         |
| 0.6  | Tests automatisés : `npm run test:unit` (règles d'accès de la navigation, signature Stripe, nettoyage XSS)                                                                                                                                                  | ✅ Livré. 🔲 Reste : tests des règles d'accès en base sur une instance Supabase locale (Docker)                                                                                                                                                                                     |
| 0.7  | `PAYMENT_ENCRYPTION_KEY` obligatoire                                                                                                                                                                                                                        | ✅ Déjà le cas dans `server-crypto.server.ts` (aucun repli sur la clé de service)                                                                                                                                                                                                   |

**À appliquer** : la migration doit être exécutée sur la base Supabase, via la synchronisation Lovable ou `supabase db push`.

### Phase 1 — Navigation et thème (S1–S3 : 19 oct. – 29 nov. 2026) — ✅ livrée

Voir le § 9 pour le détail. Compléments livrés :

- **201 couleurs codées en dur** (39 fichiers) remplacées par les tokens `success`, `warning`, `warning-ink`, `info` et `destructive`, qui s'adaptent au mode sombre. Exceptions volontaires : aperçu d'impression d'ordonnance, surimpressions vidéo (reels, live), pièces dorées, graphiques épidémiologiques.
- Composants d'état partagés appliqués aux pages Patients, Rendez-vous, Dossier patient et Médecins (admin).
- Tableau de bord médecin entièrement traduit (arabe, français, anglais).
- Reste ouvert : tests manuels avec un compte de test par rôle ; traduction progressive des pages encore en français codé en dur (clinique, labo, admin).

### Phase 2 — Conformité et paiements Algérie (S4–S8 : 30 nov. 2026 – 7 févr. 2027) — 🟡 code livré, contrats à signer

| #    | Livrable                                                                                                                                                                                                         | État                                                                                                                                                                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1  | **Chargily Pay** (Edahabia et CIB) : création du paiement, redirection, webhook signé HMAC-SHA256 (contrôle de la signature, traitement idempotent), mise à jour de la transaction et de la téléconsultation     | ✅ Code livré : [chargily.server.ts](../src/lib/chargily.server.ts), [webhook](../src/routes/api/public/payments/chargily/webhook.ts), page admin `/admin/payments/chargily`, bouton « Payer » côté patient, option dans les boutiques. 🔲 Contrat marchand et clés |
| 2.2  | Finalisation **SATIM CIB / Edahabia** en direct                                                                                                                                                                  | 🔲 Certification SATIM. Chargily couvre ces deux cartes en attendant.                                                                                                                                                                                               |
| 2.3  | **BaridiMob / CCP** : paiement par preuve de virement                                                                                                                                                            | 🟡 Le flux « virement + preuve » existe ; libellé BaridiMob ajouté dans les boutiques                                                                                                                                                                               |
| 2.4  | Page `/pricing` dynamique depuis `subscription_plans`                                                                                                                                                            | ✅ Activation en libre-service : 🔲 (dépend de 2.1 en production)                                                                                                                                                                                                   |
| 2.5  | Référentiel des **69 wilayas** : table `wilayas`, colonne `wilaya_code` sur profils, cliniques et patients, sélecteur sur le profil et la fiche clinique                                                         | ✅ Communes : 🔲 (rattachement officiel aux nouvelles wilayas à intégrer à partir du JO)                                                                                                                                                                            |
| 2.6  | **Passerelle SMS**                                                                                                                                                                                               | 🔲 Contrat opérateur                                                                                                                                                                                                                                                |
| 2.7  | **Dossier ANPDP**                                                                                                                                                                                                | 🔲 Juriste                                                                                                                                                                                                                                                          |
| 2.8  | **IA conforme** : masquage des identifiants avant envoi (téléphones, e-mails, NIN, numéros longs, nom du patient) dans l'aide à la décision et le contrôle d'ordonnance                                          | ✅ [pii-redact.ts](../src/lib/pii-redact.ts). 🔲 Modèle hébergé localement, interrupteur IA par clinique, scribe audio                                                                                                                                              |
| 2.9  | Étude d'hébergement en Algérie                                                                                                                                                                                   | 🔲                                                                                                                                                                                                                                                                  |
| 2.10 | KPI de l'admin en DA                                                                                                                                                                                             | ✅                                                                                                                                                                                                                                                                  |
| 2.11 | Sécurité des secrets de paiement : chiffrement uniquement avec `PAYMENT_ENCRYPTION_KEY`, migration automatique des anciens secrets                                                                               | ✅                                                                                                                                                                                                                                                                  |
| 2.12 | Bugs corrigés en passant : statut `succeeded` refusé par la base (le paiement d'une téléconsultation n'était jamais enregistré) ; moyens de paiement SATIM/Edahabia impossibles à enregistrer dans les boutiques | ✅                                                                                                                                                                                                                                                                  |

**À appliquer en base** : les 6 migrations `20261013*.sql`, dans l'ordre et avec les points de contrôle décrits dans [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md). Variable d'environnement serveur obligatoire : `PUBLIC_SITE_URL`.

### Chantier transverse — MediLink Desktop (installation locale) — 🟡 v1 livrée

Application installable (Windows `.exe`, puis macOS et Linux) avec une base de données locale chiffrée, un usage hors ligne par rôle et l'activation de l'appareil après une connexion en ligne vérifiée (TOTP pour les pros). Étude complète : [ETUDE-APPLICATION-LOCALE.md](ETUDE-APPLICATION-LOCALE.md). Code : [desktop/](../desktop/README.md).

| #     | Livrable                                                                                                                                                                    | État                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| D1–D4 | Coffre chiffré, base PGlite, activation et déverrouillage hors ligne, synchronisation par rôle, création hors ligne (patients, RDV), révocation à distance, installeur NSIS | ✅                                                                           |
| D5    | Saisie hors ligne des résultats labo et des ordonnances                                                                                                                     | 🔲                                                                           |
| D6    | Mises à jour automatiques et signature de code                                                                                                                              | ✅ Mises à jour automatiques (lot D1 du plan v2). 🔲 Certificat de signature |
| D7    | Détection et résolution de conflits                                                                                                                                         | 🔲                                                                           |
| D8    | Page « Ordinateurs » dans la plateforme web                                                                                                                                 | ✅ (dans _Sécurité_)                                                         |

### Phase 3 — Profondeur clinique (S9–S14 : 8 févr. – 2 mai 2027)

| #   | Livrable                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------- |
| 3.1 | **Recherche de médecins** par wilaya, commune, spécialité, prochaine disponibilité et langue                   |
| 3.2 | **Créneaux réservables en temps réel**, motifs de consultation, liste d'attente automatique                    |
| 3.3 | **Feuille de soins CNAS/CASNOS** et lecture de la carte Chifa (via partenaire agréé), tiers payant             |
| 3.4 | **Nomenclature nationale des médicaments** (DCI, forme, prix), substitution par les génériques                 |
| 3.5 | **Espace pharmacie** (nouveau rôle `pharmacist`) : réception des ordonnances, disponibilité, préparation       |
| 3.6 | Rôles `assistant`/secrétaire effectifs (agenda et file sans accès au dossier médical complet)                  |
| 3.7 | Création des comptes `clinic_admin` et `lab_technician` depuis l'interface, avec invitations par e-mail ou SMS |
| 3.8 | Modèles de consultation par spécialité, carnet de vaccination, partage familial                                |
| 3.9 | Correspondance automatique avec le registre de l'Ordre des médecins (CNOM)                                     |

### Phase 4 — Verticales super-app (S15–S20 : 3 mai – 25 juil. 2027)

| #   | Livrable                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------- |
| 4.1 | Communauté : questions-réponses médicales modérées, badges « médecin vérifié », signalements                          |
| 4.2 | Live et reels : pièces achetables en DA, reversement aux créateurs, modération en direct                              |
| 4.3 | Marketplace fournisseurs : comparateur d'appels d'offres, notation, logistique et livraison par wilaya                |
| 4.4 | Publicité : statistiques fiables (événements signés), conformité déontologique (pas de publicité médicale nominative) |
| 4.5 | Recherche globale ⌘K et sélecteur d'espace pour les comptes à plusieurs rôles                                         |
| 4.6 | Centre de notifications temps réel et préférences de notification                                                     |

### Phase 5 — Mobile et passage à l'échelle (S21–S26 : 26 juil. – 17 oct. 2027)

| #   | Livrable                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 5.1 | PWA installable : service worker, mise en cache des routes clés, file d'actions hors ligne                                           |
| 5.2 | Application native (Capacitor pour réutiliser le code) : notifications push, biométrie                                               |
| 5.3 | Observabilité : Sentry, journaux structurés, tableaux de bord de disponibilité                                                       |
| 5.4 | Tests de bout en bout (Playwright) par rôle et par parcours critique ; tests visuels RTL étendus                                     |
| 5.5 | Performance sur réseau 3G : découpage du code (l'admin n'est pas découpé aujourd'hui), images optimisées, budget de 200 ko par route |
| 5.6 | Audit d'accessibilité WCAG 2.1 AA et corrections                                                                                     |

### 7.1 Diagramme de Gantt

```mermaid
gantt
  title MediLink — Feuille de route 2026-2027
  dateFormat YYYY-MM-DD
  axisFormat %b %y
  section Socle
  Phase 0 Hygiène & sécurité      :p0, 2026-10-19, 14d
  Phase 1 Navigation & thème      :p1, 2026-10-19, 42d
  section Algérie
  Phase 2 Paiements & conformité  :p2, 2026-11-30, 70d
  Desktop v2 (labo, ordonnances, MAJ auto) :d2, 2026-12-14, 56d
  Phase 3 Profondeur clinique     :p3, 2027-02-08, 84d
  section Croissance
  Phase 4 Verticales super-app    :p4, 2027-05-03, 84d
  Phase 5 Mobile & échelle        :p5, 2027-07-26, 84d
  section Jalons
  Lancement commercial (paiements + 18-07) :milestone, 2027-02-08, 0d
  Tiers payant CNAS pilote                  :milestone, 2027-05-03, 0d
  App mobile publiée                        :milestone, 2027-10-17, 0d
```

---

## 8. Pilotage

### 8.1 KPI par phase

| Phase | KPI                                                | Cible                                      |
| ----- | -------------------------------------------------- | ------------------------------------------ |
| 0     | Failles critiques ouvertes                         | 0                                          |
| 1     | Clics d'un menu vers une page interdite            | 0 (test automatisé)                        |
| 1     | Pages avec en-tête et états standard               | 100 % des pages principales                |
| 2     | Taux de réussite des paiements en ligne            | ≥ 90 %                                     |
| 2     | Délai d'activation d'un abonnement                 | < 5 min (contre plusieurs jours en manuel) |
| 3     | RDV pris en ligne par semaine et par médecin actif | ≥ 15                                       |
| 3     | Taux d'absence aux RDV                             | −30 % grâce aux rappels SMS                |
| 4     | Utilisateurs actifs par mois, communauté           | +50 %                                      |
| 5     | Installations de l'app ; temps de chargement en 3G | ≥ 40 % des utilisateurs actifs ; < 3 s     |

### 8.2 Équipe type

| Rôle                                        | Effectif                   | Charge (j/h) sur 12 mois |
| ------------------------------------------- | -------------------------- | ------------------------ |
| Responsable produit                         | 1                          | 220                      |
| Développeurs full-stack (React + Supabase)  | 3                          | 660                      |
| Développeur mobile                          | 1 (à partir de la phase 4) | 110                      |
| Designer UX/UI (bilingue arabe et français) | 1                          | 150                      |
| QA / automatisation des tests               | 1                          | 180                      |
| DevOps / sécurité                           | 0,5                        | 100                      |
| Juriste santé et données (prestataire)      | —                          | 20                       |
| Médecin référent (validation clinique)      | —                          | 30                       |
| **Total**                                   |                            | **≈ 1 470 j/h**          |

Budget indicatif = charge × taux journalier de l'équipe, auquel s'ajoutent :

- les frais récurrents : hébergement, SMS (au volume), commissions des passerelles de paiement, IA (aux jetons consommés) ;
- les certifications : SATIM, ANPDP, partenaire CNAS.

### 8.3 Risques

| Risque                                                             | Impact   | Probabilité | Mitigation                                                                                           |
| ------------------------------------------------------------------ | -------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| Refus ou délai d'autorisation ANPDP pour le transfert à l'étranger | Bloquant | Moyenne     | Démarrer le dossier en phase 2, préparer l'hébergement local, anonymiser les données envoyées à l'IA |
| Accès au tiers payant CNAS limité aux partenaires agréés           | Fort     | Élevée      | Partenariat avec un éditeur agréé, pilote avec quelques pharmacies                                   |
| Certification SATIM longue                                         | Moyen    | Moyenne     | Chargily en premier, SATIM en parallèle                                                              |
| Adoption par les médecins (habitudes du papier)                    | Fort     | Moyenne     | Onboarding guidé, formation sur site, offre d'essai, ambassadeurs                                    |
| Dispersion produit (super-app)                                     | Moyen    | Élevée      | Verticales communauté et commerce derrière des feature flags ; priorité aux soins et au paiement     |
| Dette technique (code généré, couverture de tests faible)          | Moyen    | Élevée      | Phase 0 de tests, revue de code obligatoire, suppression progressive des `any`                       |
| Déontologie (publicité médicale)                                   | Moyen    | Moyenne     | Règles de publicité validées par un juriste, modération                                              |

---

## 9. Phase 1 livrée — détail technique

### 9.1 Navigation

| Avant                                                                                                                   | Après                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menus qui envoyaient patients, labos et fournisseurs vers des pages interdites (`/appointments`, `/messages`, `/cart`…) | Menus et règles d'accès générés par la même source : [navigation.ts](../src/lib/navigation.ts)                                                    |
| `/patient` laissait passer `/patients` (test par préfixe)                                                               | Test par segment de chemin (`matchesPath`)                                                                                                        |
| Pages clinique (comptabilité, personnel, audit…) ouvertes à tout pro et reliées à aucun menu                            | Réservées à l'admin clinique et présentes dans la section « Gestion »                                                                             |
| Boucle de redirection labo/fournisseur pendant l'inscription MFA (`/security` interdit)                                 | `/security` autorisé à tous les rôles                                                                                                             |
| Page interdite affichée un instant avant la redirection                                                                 | Écran de chargement tant que la décision d'accès n'est pas prise                                                                                  |
| Login, MFA, landing et bouton Retour : quatre logiques d'accueil                                                        | `getRoleHome()` partout                                                                                                                           |
| Sidebar seulement sur `/dashboard`, en-tête à 10 liens qui débordait                                                    | Barre latérale pro repliable et groupée ([AppShell.tsx](../src/components/layout/AppShell.tsx)), en-tête patient, fil d'Ariane                    |
| Barre du bas masquant le bas des pages ; bandeau hors ligne sous l'en-tête                                              | Marge basse sur `<main>`, bandeau hors ligne déplacé en bas de l'écran                                                                            |
| `/patient/requests`, `/patient/results` et `/patient/transactions` affichaient le portail (pas d'`<Outlet>`)            | `patient.tsx` renommé en `patient.index.tsx` ; onglets accessibles par lien via `?tab=`                                                           |
| 4 en-têtes publics différents, pages sans en-tête                                                                       | [PublicLayout.tsx](../src/components/layout/PublicLayout.tsx) sur toutes les pages publiques ; en-tête minimal pour la connexion et l'inscription |

### 9.2 Thème et qualité

- [theme.tsx](../src/lib/theme.tsx) : choix Clair / Sombre / Système, appliqué avant le premier affichage, notifications (toasts) adaptées.
- [PageStates.tsx](../src/components/common/PageStates.tsx) et [PageHeader.tsx](../src/components/common/PageHeader.tsx), avec états par défaut branchés dans le routeur.
- 404, erreur de route et page d'erreur serveur traduites.
- Icônes PWA, manifeste et `theme-color` clair/sombre corrigés ; `maximum-scale=1` supprimé.
- Marque unifiée (MediLink / ميديلينك) ; id de dégradé du logo unique.
- Clés i18n `nav_*`, `theme_*`, `state_*`, `footer_*` et `trial_*` ajoutées en arabe, français et anglais.

### 9.3 Vérification

- `tsc --noEmit` passe, et le build de production passe.
- Script de contrôle des règles d'accès pour 6 profils (patient, médecin, admin clinique, labo, fournisseur, admin plateforme) :
  - chaque lien de menu ou d'onglet est accessible ;
  - aucune redirection ne boucle ;
  - cas ciblés : `/patients` interdit au patient, `/admin` interdit au médecin, inscription MFA, médecin non vérifié, compte gelé.
- Captures dans un vrai navigateur des pages publiques en français, arabe et anglais, en clair et en sombre, sur ordinateur et à 375 px : pas de débordement horizontal.
- **À faire** : tester l'interface connectée avec un compte de test par rôle. Je n'en avais pas, donc les espaces connectés n'ont pas été vus dans un navigateur.
