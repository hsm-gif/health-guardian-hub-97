# MediLink — État d'avancement et plan de finalisation

> Version 1.0 — 14 octobre 2026. Complète [ROADMAP.md](ROADMAP.md) et [PLAN-V2.md](PLAN-V2.md). Mise en service du code déjà livré : [MISE-EN-PRODUCTION.md](MISE-EN-PRODUCTION.md).
> Périmètre : le travail de **code** réalisable sans partenaire externe, découpé en étapes. Les démarches externes (contrats, juriste, certificats, données officielles) sont en annexe et relèvent du porteur du projet.
> Chaque étape se termine par un commit poussé, et la ligne « Avancement » ci-dessous est mise à jour.

**Avancement** : É1 à É4 ✅ (14 oct. 2026) · **É5 ✅** (15 oct. 2026) : annuaire, créneaux et liste d'attente, secrétaire, pharmacie, invitations par e-mail, modèles de consultation, carnet de vaccination (calendrier national, rappels ; à valider par un médecin) ; secret médical complet (périmètre des labos, plus d'accès des administrateurs, partage de dossier, ordonnances pour l'accueil, l'infirmière et le pharmacien, 39 vérifications d'accès `npm run test:rls`) ; correctif de la messagerie. **É6 ✅** (15 oct. 2026) : saisie hors ligne des consultations, ordonnances et résultats de labo, modification hors ligne, détection et écran de résolution des conflits (21 tests desktop). **É7 ✅ (à confirmer en local)** : recherche ⌘K, préférences de notification et PWA faites. La PWA comprend un service worker, une page hors ligne et un cache chiffré (AES-GCM, clé non exportable, lié à l'utilisateur) des derniers dossiers consultés, effacé à la déconnexion ; le cache était auparavant en clair dans le localStorage. Performance faite : `npm run size` mesure après le build le JavaScript de chaque page (budget de 200 ko compressés en plus de l'entrée commune ; exceptions motivées pour la vidéo LiveKit et deux pages de graphiques). Entrée commune ramenée de 534 à 354 ko : 4 pages d'administration réutilisées par la gestion de clinique échappaient au découpage par route. jsPDF, l'éditeur TipTap et la carte Leaflet ne sont plus chargés qu'à l'usage. Prochain gain prévu avec É10 : charger seulement la langue active (~340 ko bruts de traductions dans l'entrée). Accessibilité : `npm run test:a11y` (axe-core, WCAG 2.1 AA) passe sans violation sur les 18 pages publiques, en arabe, français et anglais, en thèmes clair et sombre. Corrections : bleu principal assombri pour atteindre 5,2:1 (au lieu de 3,5:1), gris secondaire et rouge d'alerte ajustés, libellés reliés aux listes déroulantes, nom accessible du bouton de langue et du logo, état de chargement annoncé, lien souligné, animations framer-motion soumises au réglage « réduire les animations ». Les pages connectées seront auditées par le même script avec les comptes de test de Playwright. Playwright : `npm run test:e2e` (tests/e2e/roles.mjs) parcourt, pour les 7 comptes de test, l'accueil du rôle, chaque entrée du menu (sans erreur ni impasse) et le refus des pages des autres rôles, plus la connexion par le formulaire. La double authentification est passée par un code TOTP calculé. Avec `A11Y=1`, il audite aussi l'accessibilité des pages connectées. **À exécuter en local** (Docker et Supabase local) : non lancé en session cloud. **É7 ✅** sous réserve de ce premier passage local. **É8 ✅** (15 oct. 2026) : piste « Andalousie moderne » retenue (choix délégué) et présentée face à l'ancienne sur `/design`. Elle comprend des tokens clair et « nuit de Grenade » (stuc ivoire, encre, lapis, émeraude, or, terre cuite), chacun des 22 couples texte et fond à 4,5:1 au moins dans les deux thèmes, vérifiés par `tests/unit/design-tokens.test.mjs`. Titres de marque en Fraunces et en coufique Reem Kufi ; titres de l'application en DM Sans. Bibliothèque `src/components/brand/andalus/` : étoile à huit branches, zellige, arc outrepassé, muqarnas. Nouveau logo (le M dans l'étoile, version monochrome) et icônes PWA. Déploiement sur l'accueil, le pied de page public, les écrans de connexion et les états vides ; jamais derrière des données médicales. Accessibilité : 0 violation sur 114 audits ; références visuelles RTL mises à jour. Faits ensuite : badge « vérifié » doré, logo monochrome sur l'ordonnance imprimée, e-mails Supabase (invitation, confirmation, mot de passe, lien de connexion) en arabe, français et anglais (`supabase/templates/`, générés par `scripts/build-email-templates.mjs`). Cartes d'action en arc livrées avec É10. Frise chronologique du patient livrée : nouvel onglet « Frise » de la fiche patient, qui réunit consultations, ordonnances (révoquées signalées), vaccinations, antécédents, documents, analyses (en attente signalées) et imagerie, par année. Elle lit les mêmes tables et suit les mêmes règles d'accès que les onglets, sans jamais la note confidentielle ; un exemple fictif figure sur `/design`. **É8 ✅**. **É10 ✅** : section « Toute l'Algérie, reliée » sur l'accueil. Une carte des 69 wilayas (contour Natural Earth, domaine public ; chefs-lieux GeoAlgeria, MIT ; 1,6 ko de tracé SVG produit par `scripts/build-algeria-map.mjs`) montre un patient à Tamanrasset, un cardiologue à Alger et une pharmacie de proximité, avec 1 570 km à vol d'oiseau et 3 140 km de trajet aller-retour évité, signalés comme « exemple illustratif ». Elle s'accompagne de trois cartes d'étape en arc ; l'animation est désactivée si l'appareil demande moins de mouvement. Traduction intégrale de l'interface : `scripts/find-hardcoded-text.mjs` (analyse de l'arbre syntaxique : texte JSX, attributs visibles, toasts, ternaires de langue, libellés d'objets) a relevé 166 textes en dur ; 89 sont traduits en arabe, français et anglais (`src/i18n/ui.ts`). Le reste se compose d'exceptions motivées (termes des fournisseurs, exemples de format, consignes à l'IA) et de 12 messages serveur enregistrés en français (dette à migrer vers des clés). `tests/unit/hardcoded-text.test.mjs` bloque tout nouveau texte en dur et toute clé définie dans deux modules. Ce contrôle a révélé 4 bogues d'affichage existants, corrigés : la page Stock affichait « Inviter par e-mail », la fenêtre d'invitation au groupe aussi, la désactivation de la double authentification demandait « Retirer l'accès de … ? » et le formulaire CPS montrait les libellés de l'écran d'administration. Messages serveur : faits. Les notifications étaient enregistrées mais jamais affichées (la page `/notifications` était vide) ; elles sont maintenant listées dans la langue du lecteur, avec un compteur sur la cloche et « Tout marquer comme lu ». Les 21 envois du code passent par `sendNotification` (clé, paramètres, dates formatées par le lecteur ; migration 26), et les réponses de paiement portent une `message_key`. La dette serveur est à 0 (57 clés vérifiées). Notifications créées en SQL : faites (migration 27, 7 fonctions redéfinies à l'identique avec leur clé ; syntaxe validée par l'analyseur de PostgreSQL, à exécuter en local). Les 3 notifications des groupes passent par le serveur, et `notify_user`, qui permettait à tout compte connecté de notifier n'importe qui, est fermée. SMS : faits ; ils sont écrits dans la langue de l'interface du destinataire (`profiles.ui_language`, migration 28), et en français pour les numéros sans compte ; titres d'onglet : faits. Le titre suit la langue choisie (`src/lib/page-titles.ts` pour 23 pages publiques, libellé du menu pour les pages connectées) ; le titre rendu par le serveur reste celui lu par les moteurs de recherche ; contenu par public : fait. La page `/comment-ca-marche` a un onglet par public (patients, médecins, pharmacies, laboratoires, cliniques), quatre étapes et un bouton d'action chacun, en arcs outrepassés. La FAQ intégrée compte 14 questions, par public plus une rubrique sécurité, en trois langues ; elle remplace les 3 questions de secours en français, et les entrées publiées en base restent affichées à la suite. Les données structurées (JSON-LD) sont dans la langue affichée. Le contenu ne décrit que des fonctions livrées, sans prix, certification ni promesse médicale. Audit : 0 violation sur 120 pages. Chargement de la seule langue active : fait. Un plugin Vite (`scripts/vite-i18n-packs.mjs`) produit un paquet par langue à partir des sources inchangées de `src/i18n/` ; les dictionnaires historiques sont déplacés de `src/lib/i18n.tsx` vers `src/i18n/core/base.ts`. L'arabe reste dans l'entrée, puisque le rendu serveur se fait en arabe ; le français, l'anglais et le tamazight (environ 45 ko chacun) sont chargés au choix de la langue. L'entrée commune passe de 362 à 283 ko et son budget de 370 à 300 ko. Les 3 194 clés se résolvent comme avant dans les quatre langues (`tests/unit/i18n-packs.test.mjs`), avec 0 violation d'accessibilité sur 114 audits et des captures RTL inchangées. Documents imprimables : faits. La facture du laboratoire, les étiquettes de tubes, le rapport de prélèvement du patient et la carte QR du profil étaient produits par jsPDF, dont les polices n'ont ni glyphes ni liaison arabes : l'arabe sortait illisible. Ils sont désormais en HTML imprimé par le navigateur (`src/lib/print-document.ts`, « Enregistrer en PDF » reste proposé), dans la langue et le sens de lecture du lecteur, montants et codes isolés de gauche à droite ; les dimensions des modèles d'étiquettes, lues en base, ne passent dans le CSS que comme nombres (`tests/unit/print-document.test.mjs`). jsPDF n'est plus importé (dépendance à retirer lors de la prochaine remise à plat du fichier de verrouillage). **Demande du 16 oct. 2026 ✅ (migrations 29 et 30 et test RLS à exécuter en local)**. Le patient a sa page « Mon dossier médical » (`/patient/record`). Elle réunit les dossiers que tiennent ses médecins : identité, allergies, antécédents, diagnostics, consultations, traitements, vaccinations, analyses validées, imagerie et liste des documents. Le dossier s'imprime en A4 structuré : en-tête, encadré des allergies, sommaire, sections numérotées en tableaux, numéros de page, en arabe de droite à gauche. Il se partage par lien et code (`/dossier/<lien>`, jamais indexé), et la tentative est comptée avant la vérification du code, ce qui bloque les essais simultanés. La note confidentielle, la note privée du médecin et les codes d'ordonnance ne sortent jamais de la base (`tests/unit/patient-record.test.mjs`). Les documents ont un en-tête conçu par l'établissement, avec aperçu en direct identique à l'impression (`src/components/letterhead/`). L'administrateur de clinique conçoit l'ordonnance et les documents de laboratoire (`/clinic/documents`), le laboratoire les siens (`/lab/documents`), le pharmacien le bon de délivrance, nouveau, imprimable depuis l'ordonnance scannée (`/pharmacy/documents`). L'ordonnance passe à l'impression HTML. Sans en-tête de clinique, elle garde les réglages du médecin. Les textes saisis sont échappés, le logo n'est accepté qu'en image http(s), et les quatre couleurs dépassent 4,5:1 sur papier blanc (`tests/unit/letterhead.test.mjs`). Accessibilité : 0 violation. Note confidentielle protégée en base (migration 31 : table `visit_private_notes`, auteur seul ; test RLS à exécuter en local). **É9 ✅ (prototype ; à exécuter en local : Docker, migration 32, test RLS)**. Le registre de modules (`src/modules/registry.ts`) déclare pour chaque module son entrée de menu, ses routes, ses rôles et son interrupteur. La navigation et le garde d'accès le lisent sans importer le module. La messagerie reste invisible tant que `VITE_MODULE_MAIL` n'est pas à « on ». Le contrat `mail/v1` (OpenAPI 3.1, 12 opérations) est implémenté par une passerelle JMAP montée sur `/api/mail/v1` pour le prototype. Elle exige la double authentification, un rôle professionnel et un compte vérifié, et n'ouvre que la boîte du compte connecté, via l'utilisateur maître de Stalwart. Le quota est de 1 Go, et les destinataires sont limités au domaine local tant que `MAIL_ALLOW_EXTERNAL` n'est pas à « on ». Le webmail (`/mail`) gère les dossiers et les conversations, la recherche à opérateurs en trois langues, la lecture sûre (HTML nettoyé dans un cadre sans scripts, images distantes bloquées, bandeau « expéditeur extérieur »), l'écriture (Cc, Cci, pièces jointes de 25 Mo, brouillon, envoi annulable, signature), les réponses, le transfert, l'archivage, le spam, la corbeille et la jauge de quota. Les tests unitaires couvrent la passerelle (`mail-gateway`, 51 vérifications contre un serveur JMAP en mémoire) et l'affichage des messages (`mail-html`, 8 vérifications). Accessibilité : 0 violation en arabe, en français et en anglais. Mode d'emploi : `docs/MESSAGERIE-PROTOTYPE.md`. **Plan de finalisation terminé côté code** ; restent les vérifications locales listées dans `docs/MISE-EN-PRODUCTION.md` et les démarches du porteur (annexe 3). Reprise possible en session cloud : voir `CLAUDE.md`. **Laboratoire (demande du 16 oct. 2026)** : analyse d'écart et plan L0 à L10 dans [LABORATOIRE-PLAN.md](LABORATOIRE-PLAN.md) ; L1 ✅ (sécurité : automates et signature limités au laboratoire, résultats signés verrouillés, historique des corrections ; migration 33 et test RLS passés sur la base jetable `npm run db:scratch`, à rejouer en local). L2 et L3 ✅ : catalogue d'analyses, analyses demandées, protocoles ASTM et HL7 réécrits avec interrogation hôte, écran des automates (migration 34). L4 ✅ : connecteur `lab-connector/` (ASTM E1381 série ou réseau, HL7 MLLP, file hors ligne, simulateur, `npm run test:connector`). L5 ✅ : imprimantes partagées par tous les postes (étiquettes ZPL à code-barres, tickets ESC/POS, arabe rendu en image, file avec postes d'impression du connecteur et de l'application de bureau ; migration 35). L6 ✅ : carte de groupage sanguin (déterminations, validation du biologiste, double détermination, carte CR80 et A4 ; migration 36 ; règle à valider par un biologiste). L7 ✅ : validation technique puis biologique, intervalles par sexe et âge, valeurs critiques notifiées au médecin traitant, delta check, auto-validation, saisie manuelle, antériorités ; correctif de l'empreinte de signature, qui n'incluait pas les valeurs (migration 37). L8 ✅ : contrôle qualité interne (matériaux par analyse et automate, règles de Westgard, graphique de Levey-Jennings, contrôles reçus des automates, auto-validation suspendue après un contrôle rejeté, action corrective tracée ; migration 38). L9 ✅ : microbiologie (culture, germes, antibiogramme S/I/R selon les seuils du laboratoire, compte rendu imprimé et visible par le patient, verrouillé après signature) et sous-traitance (envoi, bordereau, résultats rattachés au partenaire ; migration 39). L10 ✅ : réactifs par lot (péremption, mouvements tracés, alertes), indicateurs (délai de rendu, délais promis, valeurs critiques, contrôles, auto-validation), facturation d'un échantillon avec tiers payant CNAS, CASNOS ou mutuelle (migration 40). L11 ✅ : catalogue complet (276 paramètres en 20 familles, dont parasitologie, mycologie, hémostase, spermiologie et liquides biologiques ; 26 bilans ; réponses qualitatives ; feuille de saisie ; migration 41). **Plan laboratoire terminé côté code.** Migration 18 réparée (bloc dupliqué).

## Décisions du porteur du projet (15 oct. 2026)

- **Secret médical** : le dossier n'est visible que du médecin traitant et des médecins avec qui il le partage (lecture seule, révocable, date d'expiration facultative, tracé). L'administrateur plateforme et l'administrateur de clinique n'y ont pas accès. Le laboratoire voit ses analyses et l'identité du patient.
- **Ordonnances** : la réceptionniste (secrétaire), l'infirmière (rattachée à une clinique) et le pharmacien voient l'ordonnance seule, pour l'imprimer ou délivrer. Le pharmacien la consulte en scannant son code, confirme la délivrance, garde l'historique de ses délivrances et peut écrire au médecin traitant. Ses comptes sont vérifiés par l'administrateur, comme les médecins.
- **Invitations** : administrateur plateforme → administrateurs de clinique, laboratoires, pharmaciens ; administrateur de clinique → infirmières et personnel ; médecin → secrétaire.
- **Vaccination** : calendrier vaccinal national pré-chargé, avec rappels ; contenu à faire valider par un médecin avant la production.
- **PWA hors ligne** : les derniers dossiers consultés restent lisibles hors ligne sur l'appareil du médecin, chiffrés, effacés à la déconnexion.
- **Journal d'audit** : lisible par l'administrateur plateforme (traces d'accès, jamais le contenu).
- **Design (É8)** : choix de la piste délégué ; la piste retenue est déployée directement.
- **Messagerie (É9)** : prototype local (serveur mail sous Docker) dès maintenant, branché plus tard sur le domaine et l'hébergeur.
- **Contenu et page d'accueil (É10)** : vérification intégrale des trois langues, contenu enrichi, page d'accueil illustrée et animée avec carte de l'Algérie ; liberté d'expertise laissée pour perfectionner la plateforme et son design.
- **Mise en production** : pas pour l'instant ; tout reste sur la branche et se teste en local.
- **Dossier du patient (16 oct. 2026)** : le patient consulte tout son dossier, l'imprime en document organisé (PDF par la boîte d'impression) et le partage avec qui il veut. Le partage se fait par un lien et un code à 6 chiffres, avec une durée de 90 jours au plus, un retrait possible et le choix des parties partagées. Chaque ouverture est notifiée au patient. La note confidentielle du médecin n'en fait jamais partie.
- **Note confidentielle (16 oct. 2026)** : réservée au médecin qui l'a écrite, y compris face au patient et aux médecins destinataires d'un partage. Elle est exclue du dossier du patient et de l'export « Mes données ».
- **Documents imprimés (16 oct. 2026)** : l'administrateur de la clinique conçoit l'ordonnance (en-tête, pied de page, logo, coordonnées). Le laboratoire conçoit ses documents (factures, comptes rendus) et le pharmacien ceux de sa pharmacie (bon de délivrance).

## 1. État d'avancement au 14 octobre 2026

Branche `feat/roadmap-phases-0-2-desktop`, poussée (dernier commit `98a3340`). La PR n'est pas créée, faute de connexion de `gh`. **Aucune migration du 13 octobre n'est appliquée en base** (6 fichiers `supabase/migrations/20261013*.sql`).

| Chantier                             | État                                         | Reste à coder                                                                                                                                                                                                            | Bloqué par l'externe                                                   |
| ------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Phase 0 — Sécurité                   | 🟢 ~90 %                                     | Tests des règles d'accès en base (RLS) sur un Supabase local                                                                                                                                                             | Décision sur `.env`                                                    |
| Phase 1 — Navigation et thème        | 🟢 livrée                                    | **Traduction : 98 pages sur 131 n'utilisent pas `useI18n`** (texte français en dur)                                                                                                                                      | —                                                                      |
| Phase 2 — Paiements et conformité DZ | 🟡 ~60 %                                     | Activation de l'abonnement en libre-service par Chargily, interface `SmsProvider`, interrupteur IA par clinique, consentement au scribe, volet technique 18-07 (registre, consentements, export), structure des communes | Contrats Chargily et SMS, juriste ANPDP, liste officielle des communes |
| Desktop                              | 🟡 v1 + mises à jour automatiques            | D5 (labo et ordonnances hors ligne), D7 (conflits)                                                                                                                                                                       | Certificat de signature                                                |
| Lot D2 — Aide et tutoriels           | 🔲 0 %                                       | Tout (aucune table `help_*`, pas de visites guidées)                                                                                                                                                                     | —                                                                      |
| Phase 3 — Profondeur clinique        | 🔲 ~10 % (`book.$doctorId`, liste d'attente) | Recherche de médecins, créneaux, secrétaire, invitations, pharmacie, modèles, vaccination                                                                                                                                | CNAS/Chifa, nomenclature des médicaments, CNOM                         |
| Phase 4 — Super-app                  | 🔲 ~10 % (`cmdk` présent)                    | Recherche ⌘K, préférences de notification, modération et Q&R                                                                                                                                                             | Reversement aux créateurs                                              |
| Phase 5 — Mobile et échelle          | 🔲 0 %                                       | PWA, Playwright, découpage du code, accessibilité, Sentry (optionnel)                                                                                                                                                    | Comptes stores, DSN Sentry                                             |
| Lot C — Design andalou               | 🔲                                           | Deux pistes sur une page `/design`, puis déploiement par les tokens                                                                                                                                                      | **Choix de la piste**                                                  |
| Lot B — Messagerie @medilink.dz      | 🟡 prototype local (É9)                      | Registre de modules, contrat d'API `mail/v1`, interface webmail                                                                                                                                                          | Domaine `.dz`, hébergeur DZ, ANPDP                                     |

Corrigé à l'étape É1 : la ligne D6 (mises à jour automatiques) de `ROADMAP.md` est passée à ✅. Également corrigé : le SMS « résultats labo disponibles » utilise désormais `PUBLIC_SITE_URL`. Auparavant, sans `PUBLIC_APP_URL`, il envoyait un lien vers `app.lovable.app`.

## 2. Étapes de finalisation, par ordre de priorité

La priorité va à ce qui rend la plateforme lançable, puis à la différenciation, puis à la qualité.

### É1 — Consolidation (1 session) — ✅ livrée

- Mettre à jour les états dans `ROADMAP.md` et `PLAN-V2.md`.
- Écrire `docs/MISE-EN-PRODUCTION.md` : ordre d'application des 6 migrations, variables d'environnement (`PUBLIC_SITE_URL`, `PAYMENT_ENCRYPTION_KEY`), réglages Storage, procédure de recette par rôle.
- Préparer le texte de la PR, prêt à coller.

### É2 — Lot D2 : centre d'aide et tutoriels (2 à 3 sessions) — ✅ livrée

> **Livré** :
>
> - migration `20261014100000_help_center.sql` (11 guides en français et en arabe) ;
> - pages `/aide`, `/aide/$slug` et `/aide/nouveautes` ;
> - administration `/admin/aide` ;
> - bouton « ? » contextuel et 5 visites guidées (agenda, dossier patient, téléconsultations, abonnement, messagerie) ;
> - aide embarquée hors ligne et liens dans le desktop ;
> - tests `help.test.mjs` et `i18n.test.mjs`.
>
> **Écarts au plan** :
>
> - visites guidées par un composant maison plutôt que `driver.js` : le dépôt contient aussi un `bun.lock` (Lovable), impossible à mettre à jour sur ce poste ;
> - étapes des visites définies dans le code, à côté des éléments qu'elles désignent ; seule la progression est en base (`help_tour_progress`).

- **Migration** :
  - `help_articles` (slug, rôle, `route`, titres et contenus en ar/fr/en, statut, version) ;
  - `help_tours` (étapes en JSON) et `help_tour_progress` (par utilisateur) ;
  - règles d'accès : lecture publique de ce qui est publié, écriture réservée à l'admin.
- **Pages** :
  - page publique `/aide` (`PublicLayout`, recherche, filtre par rôle, réutilise `faq_entries`), et `/aide/$slug` ;
  - page « Nouveautés » liée aux notes de version de `desktop_releases`.
- **Administration** : `/admin/aide`, avec l'éditeur riche existant et `sanitize-html.ts`.
- **Visites guidées** :
  - bibliothèque `driver.js` (version épinglée, installée avec le contournement du proxy) ;
  - déclenchées à la première visite de l'agenda, du dossier patient, de la téléconsultation et du paiement ;
  - rejouables depuis le menu.
- **Aide contextuelle** : bouton « ? » dans `HeaderControls.tsx`, qui ouvre l'article dont la `route` correspond à la page.
- **Desktop** :
  - menu « Tutoriel » qui ouvre `/aide?source=desktop&version=x` par `openOnlinePlatform` ;
  - lien « Nouveautés » dans le bandeau de mise à jour.
- **Contenu initial** : 10 guides et 5 visites, en français et en arabe, insérés par la migration (seed).

### É3 — Traduction complète (4 à 5 sessions, par lots d'espaces)

- Passer les 98 pages en dur sur `useI18n` (`src/lib/i18n.tsx`), dans cet ordre : patient, médecin, clinique, labo, fournisseur, admin, pages publiques.
- Ajouter les clés en arabe, français et anglais.
- Étendre `tests/visual-rtl/assert-no-french.mjs` à chaque lot traduit.

### É4 — Phase 2, partie codable (2 sessions)

- **Abonnement en libre-service** : le webhook Chargily (`api/public/payments/chargily/webhook.ts`) prolonge automatiquement `user_subscriptions` quand le paiement porte sur un abonnement. Tests de signature et d'idempotence dans `tests/unit/security.test.mjs`.
- **SMS** : interface `SmsProvider` (`src/lib/sms/`), avec un fournisseur « journal » par défaut. Elle sert aux rappels (`hooks/sms-reminders.ts`) et aux codes OTP.
- **IA** :
  - interrupteur IA par clinique (colonne et contrôle dans `ai-*.functions`) ;
  - consentement explicite avant le scribe audio.
- **Loi 18-07, volet technique** :
  - page « Mes données » : consentements, export JSON (portabilité), demande de suppression ;
  - registre des traitements dans l'admin.
  - Le juriste valide les textes.
- **Communes** :
  - table et sélecteur dépendant de la wilaya (`WilayaSelect.tsx`) ;
  - script d'import depuis un CSV officiel. La liste n'est pas saisie à la main, pour éviter des erreurs administratives.

### É5 — Phase 3, partie sans partenaire (3 à 4 sessions)

- **3.1** Annuaire public `/medecins` : wilaya, commune, spécialité, langue, prochaine disponibilité ; lien vers `book.$doctorId`.
- **3.2** Créneaux en temps réel (Supabase Realtime) et motifs de consultation ; branchement sur `waitlist.functions.ts`.
- **3.6** Rôle secrétaire : agenda et file d'attente, sans accès au dossier médical. Règles d'accès en base et `src/lib/navigation.ts`.
- **3.7** Invitations de comptes `clinic_admin` et `lab_technician` par e-mail.
- **3.5** Rôle `pharmacist` et espace pharmacie : réception des ordonnances (`verify-prescription.$token`), disponibilité.
- **3.8** Modèles de consultation par spécialité, carnet de vaccination.

### É6 — Desktop v2 (2 sessions)

- **D5** : saisie hors ligne des résultats labo et des ordonnances (`writableTables` dans `desktop/src/core/sync.js`).
- **D7** : détection des conflits (`updated_at` serveur plus récent que la version locale), écran de résolution, tests dans `desktop/test/core.test.js`.

### É7 — Qualité et mobile (3 sessions)

- **PWA** : service worker, cache des routes clés, page hors ligne (`public/manifest.json` existe déjà).
- **Playwright** : parcours critiques par rôle, sur Supabase local avec des comptes de test créés par un seed.
- **Tests des règles d'accès** (Phase 0, point 0.6) sur le même Supabase local.
- **Performance** : découpage du code de l'admin, budget de 200 ko par route mesuré au build.
- **Accessibilité** : audit WCAG AA sur les écrans principaux et corrections.
- **Recherche ⌘K** (4.5) et **préférences de notification** (4.6).

### É8 — Design andalou-moderne (après le choix de la piste)

- **C1** : deux pistes (tokens, typographies, motifs SVG) présentées sur une page interne `/design`, pour un choix.
- **C2/C3** : tokens de la piste choisie et bibliothèque `src/components/brand/andalus/`, déployés d'abord sur les pages publiques, puis dans l'application et le desktop.
- **Règle** : aucun ornement derrière des données médicales.

### É10 — Contenu, traduction intégrale et page d'accueil (demande du porteur, 15 oct. 2026)

- **Traduction vérifiée partout** : toutes les pages et tout le contenu en arabe, français et anglais, y compris les textes en base (guides d'aide, plans, registre, notifications, e-mails, SMS, PDF d'ordonnance et de résultats). Contrôle automatique : aucune clé manquante, aucun texte français en dur, parcours de chaque page dans les trois langues (Playwright), relecture du sens médical.
- **Contenu enrichi** : textes de présentation par public (patients, médecins, pharmaciens, laboratoires, cliniques), FAQ, pages « Comment ça marche », exemples concrets algériens.
- **Page d'accueil illustrée et animée** : médecins, patients et pharmaciens chacun derrière son écran, reliés en direct pour une meilleure prise en charge ; **carte de l'Algérie** montrant les distances entre eux (un patient du Sud, un spécialiste à Alger, une pharmacie de proximité) et le trajet évité ; animations sobres qui respectent la préférence « réduire les animations ».
- **Sources** : illustrations et cartes libres de droits (licence vérifiée et citée), carte de l'Algérie dessinée en SVG à partir de données ouvertes (69 wilayas).
- Réalisé avec la piste graphique d'É8 (choix délégué).

### É9 — Messagerie, partie code (après les décisions B0)

- Registre de modules `src/modules/registry.ts` (menu, routes, permissions, interrupteur).
- Contrat OpenAPI `mail/v1`.
- Interface webmail branchée sur un serveur Stalwart local (Docker), pour le prototype.

## 3. Annexe — Démarches du porteur du projet

| #   | Démarche                                                                                            | Débloque                     |
| --- | --------------------------------------------------------------------------------------------------- | ---------------------------- |
| 1   | `gh auth login`, puis création de la PR et fusion                                                   | Mise en production           |
| 2   | Appliquer les migrations (synchronisation Lovable ou `supabase db push`), définir `PUBLIC_SITE_URL` | Tout ce qui est livré        |
| 3   | Contrat marchand Chargily et clés                                                                   | É4 en production             |
| 4   | Contrat SMS (opérateur ou agrégateur)                                                               | OTP, rappels                 |
| 5   | Juriste 18-07 et dossier ANPDP                                                                      | Lancement commercial         |
| 6   | Certificat de signature de code (Authenticode, idéalement EV)                                       | Diffusion du desktop         |
| 7   | Liste officielle des communes (CSV issu du JO)                                                      | Communes                     |
| 8   | Disponibilité de `medilink.dz` (NIC.dz), choix de l'hébergeur DZ                                    | Lot B, hébergement           |
| 9   | Choix de la piste graphique                                                                         | É8                           |
| 10  | Partenaires CNAS/Chifa, nomenclature des médicaments, CNOM                                          | Phase 3 (3.3, 3.4, 3.9)      |
| 11  | Docker Desktop sur ce poste (si possible)                                                           | Tests RLS et Playwright (É7) |

## 4. Vérification, à chaque étape

- `npm run test:unit` (racine) et `cd desktop && npm test`.
- `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .`, puis `npx vite build`, qui régénère aussi `routeTree.gen.ts`.
- `npx eslint` et `npx prettier --write` sur les fichiers modifiés.
- Pages modifiées : lancement de `npm run dev` (port 8080) et vérification dans le navigateur, en clair, en sombre et en RTL. À partir de l'étape É3 : `tests/visual-rtl`.
- Mise à jour de la ligne « Avancement » dans `PLAN-V2.md` et de la mémoire de progression, commit, push.

Temps total estimé : environ 20 à 25 sessions de travail. Le premier jalon est la fin de l'étape É4 : la plateforme est alors prête pour le lancement, dès que les contrats 3 à 5 sont signés.
