# MediLink Laboratoire — analyse d'écart et plan

> Demande du porteur du projet (16 oct. 2026) : analyser la gestion de laboratoire, la comparer aux logiciels de laboratoire (SIL) modernes, en tirer l'écart, faire un plan et commencer le développement. Exigences explicites : communication avec les différents automates, imprimantes de tickets et d'étiquettes partagées dans le laboratoire, impression des cartes de groupage.
>
> **Avancement** : L0 (analyse) ✅ · L1 (sécurité) ✅ · L2 (catalogue) ✅ · L3 (protocoles) ✅ · L4 (connecteur) ✅ · L5 (imprimantes) ✅ · L6 (carte de groupage) ✅ · L7 (validation) ✅ · L8 (contrôle qualité) ✅ · L9 (microbiologie, sous-traitance) ✅ · L10 (gestion) ✅ · L11 (catalogue complet par familles) ✅ · L12 (catalogue enrichi : 533 paramètres, 68 bilans) ✅ — **plan terminé côté code**. Les migrations et tests RLS sont **à exécuter en local** (voir `docs/MISE-EN-PRODUCTION.md`).

## 1. Ce qui existait au 16 octobre 2026

| Domaine               | Existant                                                                                                                               | Limites constatées                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dossier d'échantillon | `lab_samples` : un code, un patient, **une** famille d'analyses en texte libre (« Biochimie »…), une couleur de tube, urgence, statut  | Pas de catalogue d'analyses, pas de demande à plusieurs analyses, un seul tube par demande, statuts incohérents entre l'écran (`collected`, `processing`, `completed`, `rejected`) et l'ingestion (`analyzed`, `final`)                                                                                                                                                                                                                          |
| Résultats             | `lab_results` remplie seulement par les automates ; lecture dans une fenêtre                                                           | Pas de saisie manuelle à l'écran ; un résultat signé restait modifiable par l'API ; pas d'historique des corrections                                                                                                                                                                                                                                                                                                                             |
| Validation            | Signature du biologiste (mot de passe), empreinte SHA-256, lien et code envoyés par SMS au patient                                     | Pas de validation technique distincte, pas de valeurs critiques, pas de contrôle de cohérence (delta check), pas d'antériorités                                                                                                                                                                                                                                                                                                                  |
| Automates             | Tables `lab_analyzers`, `lab_analyzer_messages` ; points d'entrée HTTP `/api/public/lab/astm/results` et `/api/public/lab/hl7/results` | Aucun écran pour déclarer un automate ; analyseur ASTM décalé d'un champ (le code d'échantillon lu était l'identifiant de l'instrument), délimiteurs figés, une seule demande par message ; HL7 sans caractères d'échappement ; aucune liaison physique (série, TCP, protocole bas niveau E1381, MLLP) ; pas de liste de travail envoyée à l'automate (interrogation hôte) ; pas de correspondance entre les codes de l'automate et le catalogue |
| Étiquettes            | Modèles d'étiquettes (QR) imprimés par le navigateur                                                                                   | Pas de code-barres linéaire lisible par les automates (Code 128), pas d'imprimante thermique (ZPL), pas d'imprimante partagée ni de file d'impression                                                                                                                                                                                                                                                                                            |
| Facturation           | Factures, lignes, paiements ; codes d'actes                                                                                            | Pas de lien automatique entre les analyses demandées et la facture                                                                                                                                                                                                                                                                                                                                                                               |
| Groupage sanguin      | —                                                                                                                                      | Inexistant                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Failles de sécurité trouvées pendant l'analyse (corrigées en L1)

1. **Automates** : `upsertAnalyzer` et `rotateAnalyzerKey` écrivaient avec la clé de service sans vérifier l'appelant. Tout compte connecté pouvait déclarer un automate pour n'importe quel laboratoire, ou régénérer la clé d'un automate d'un autre laboratoire et en recevoir les résultats.
2. **Ingestion** : un automate retrouvait l'échantillon par son seul code, sur toute la plateforme. Un automate du laboratoire A pouvait donc écrire des résultats dans un échantillon du laboratoire B. L'adresse IP autorisée (`allowed_ip`) n'était jamais contrôlée.
3. **Signature** : un biologiste pouvait signer, et publier au patient, les résultats d'un échantillon d'un autre laboratoire. La vérification du rôle n'était pas suivie d'une vérification du périmètre.
4. **Intégrité** : un résultat déjà signé restait modifiable par un technicien via l'API, sans trace de la valeur d'origine.
5. **Rattachement** : un technicien pouvait rattacher un échantillon à un laboratoire dont il n'est pas membre.

## 2. Référentiel : ce que fait un SIL moderne

Comparaison établie sur les fonctions communes aux SIL du marché (par exemple Clinisys GLIMS, Kalisil, Orchard Harvest, CGM LABDAQ) et sur les normes qu'ils implémentent. La comparaison porte sur les fonctions attendues, et non sur un produit en particulier.

- **Normes d'échange** :
  - CLSI LIS1-A (ex-ASTM E1381) : liaison bas niveau ENQ/ACK, trames, somme de contrôle ;
  - CLSI LIS2-A2 (ex-ASTM E1394) : enregistrements H, P, O, R, C, Q, L ;
  - HL7 v2.5.1 : ORU^R01, OML^O33, QBP^Q11, ACK, sur MLLP ;
  - IHE LAW (Laboratory Analytical Workflow) ;
  - LOINC pour les analyses et UCUM pour les unités.
- **Pré-analytique** : catalogue d'analyses (tube, volume, conservation, délai), demande à plusieurs analyses, regroupement automatique en tubes, étiquette code-barres par tube, suivi du prélèvement à la réception, non-conformités.
- **Interfaçage des automates** :
  - mode bidirectionnel : l'automate interroge le SIL (« host query ») pour connaître les analyses d'un tube ;
  - correspondance des codes d'analyses par automate ;
  - journal des messages et rejeu ;
  - prise en charge des drapeaux de l'automate.
- **Validation** :
  - validation technique puis biologique ;
  - valeurs de référence par sexe et âge ;
  - valeurs critiques avec alerte ;
  - contrôle de cohérence avec le résultat précédent (delta check) ;
  - auto-validation par règles (guide CLSI AUTO15) ;
  - antériorités et compte rendu cumulatif.
- **Qualité (ISO 15189)** : contrôle qualité interne (Levey-Jennings, règles de Westgard), traçabilité des lots de réactifs, indicateurs de délai de rendu (TAT), journal d'audit.
- **Impression** : étiquettes thermiques (ZPL), tickets (ESC/POS), imprimantes partagées par poste, comptes rendus avec en-tête.
- **Immuno-hématologie** : déterminations ABO-RH1, phénotype RH-KEL1, recherche d'agglutinines irrégulières (RAI), règles de double détermination, document de groupage.
- **Autres** : microbiologie (antibiogramme), sous-traitance à un autre laboratoire, stocks de réactifs, facturation selon la nomenclature et les conventions des caisses.

## 3. Écart et priorités

| #   | Écart                                                                                                                                    | Priorité                   | Étape |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ----- |
| 1   | Failles d'autorisation (automates, ingestion, signature)                                                                                 | Bloquant                   | L1    |
| 2   | Résultats signés modifiables, pas d'historique                                                                                           | Bloquant                   | L1    |
| 3   | Pas de catalogue d'analyses ni de demande à plusieurs analyses                                                                           | Majeur                     | L2    |
| 4   | Protocoles automates incomplets et erronés, pas de bidirectionnel                                                                        | Majeur (demande explicite) | L3    |
| 5   | Aucune liaison physique avec les automates (série, TCP)                                                                                  | Majeur (demande explicite) | L4    |
| 6   | Pas d'étiquettes code-barres ni d'imprimantes partagées ou de tickets                                                                    | Majeur (demande explicite) | L5    |
| 7   | Pas de carte de groupage sanguin                                                                                                         | Majeur (demande explicite) | L6    |
| 8   | Validation technique et biologique, valeurs critiques, delta check, auto-validation, antériorités                                        | Majeur                     | L7    |
| 9   | Contrôle qualité interne (Westgard)                                                                                                      | Majeur (ISO 15189)         | L8    |
| 10  | Microbiologie, sous-traitance                                                                                                            | Moyen                      | L9    |
| 11  | Stocks de réactifs, indicateurs TAT, facturation liée aux analyses                                                                       | Moyen                      | L10   |
| 12  | Catalogue incomplet : familles (parasitologie, mycologie, hémostase, spermiologie…), paramètres détaillés, bilans, réponses qualitatives | Majeur (demande explicite) | L11   |

## 4. Plan

### L1 — Sécurité (fait)

- Les fonctions des automates vérifient que l'appelant est du personnel du laboratoire concerné.
- L'ingestion ne cherche l'échantillon que dans le laboratoire de l'automate et contrôle l'adresse IP déclarée.
- La signature vérifie le périmètre avec les droits de l'utilisateur.
- Un déclencheur interdit toute modification d'un résultat signé. Chaque correction est conservée dans `lab_result_history`, avec l'ancienne valeur, l'auteur et le motif.
- Les statuts d'échantillon sont harmonisés : `collected` → `received` → `in_progress` → `analyzed` → `validated`, ou `rejected`.

### L2 — Catalogue et demandes (fait)

- `lab_tests` (migration 34) est le catalogue du laboratoire : code, libellés en trois langues, code LOINC, section, type de tube, unité, décimales, valeurs de référence, valeurs critiques, prix, délai de rendu.
- Écran `/lab/tests` (menu « Catalogue d'analyses ») :
  - recherche, ajout, modification ;
  - import d'un catalogue de base de 35 analyses (`src/lib/lab/catalog-defaults.ts`), avec code LOINC, unité et tube.
- Le catalogue de base n'a **ni valeurs de référence ni prix**. Les intervalles dépendent de la méthode, des réactifs et de l'automate : ils sont à fixer par le biologiste (« à valider par un biologiste »).
- `lab_sample_tests` liste les analyses demandées pour chaque échantillon, et seulement celles du catalogue du laboratoire de l'échantillon. À la création d'un prélèvement, le technicien coche les analyses ; les tubes à prélever s'affichent, avec leur couleur de bouchon (ISO 6710).
- Le médecin traitant, et le médecin avec qui le dossier est partagé, lisent les analyses demandées pour leur patient.
- Le rôle biologiste (`lab_biologist`), présent en base mais absent de l'application, ouvre désormais l'espace laboratoire.

### L3 — Protocoles automates (fait)

- `src/lib/lab/astm.ts` couvre CLSI LIS2-A2 (ex-ASTM E1394) :
  - délimiteurs lus dans l'en-tête H ;
  - échappements `&F&`, `&S&`, `&R&`, `&E&` ;
  - plusieurs patients, tubes et résultats par message ;
  - commentaires C rattachés au résultat ;
  - interrogation hôte Q ;
  - heure locale de l'Algérie (UTC+1) ;
  - construction de la liste de travail (H, P, O avec code d'action N, L ; « L|1|I » quand il n'y a rien à faire).
- L'ancien analyseur lisait l'identifiant de l'instrument (O.4) à la place du code du tube (O.3), et le code d'analyse à la place de la valeur. Il est supprimé.
- `src/lib/lab/hl7.ts` couvre HL7 v2.5.1 :
  - séparateurs lus dans MSH ;
  - échappements, y compris hexadécimaux ;
  - ORU^R01 à plusieurs OBR et SPM, notes NTE ;
  - fuseau horaire explicite respecté ;
  - accusé ACK (AA ou AE avec ERR) ;
  - interrogation QBP^Q11 et envoi OML^O33 (profil IHE LAW).
- `src/lib/lab/ingest.ts` fait le lien avec la base :
  - l'échantillon n'est cherché que dans le laboratoire de l'automate ;
  - correspondance des codes de l'automate, sinon code du catalogue ;
  - conversion d'unité par facteur ;
  - indicateur H ou L calculé quand l'automate n'en donne pas ;
  - une relance remplace le résultat précédent non signé, conservé comme « annulé » ;
  - analyses demandées passées à « rendu » et échantillon à « analysé » ;
  - un échantillon signé ou non conforme est refusé ;
  - pour la liste de travail, seule l'identité du patient est envoyée (nom, date de naissance, sexe).
- Points d'entrée `/api/public/lab/astm/message` et `/api/public/lab/hl7/message` ; les anciens `…/results` restent compatibles.
  - Le message reçu et la réponse envoyée sont journalisés.
  - La réponse JSON porte `reply`, le texte à renvoyer à l'automate : liste de travail ou accusé.
- Écran `/lab/analyzers` (menu « Automates ») :
  - déclaration, clé affichée une seule fois avec la configuration du connecteur prête à copier ;
  - adresse IP autorisée, nouvelle clé ;
  - correspondance des codes et facteur ;
  - journal des messages, actualisé toutes les 15 secondes.
- Tests : `tests/unit/lab.test.mjs` (56 vérifications sur des messages au format cobas, ORU, QBP) et `tests/rls/lab-catalog.sql`.

### L4 — Connecteur local (fait)

- `lab-connector/` est un programme Node (version 20 ou plus) sans dépendance, installé sur le poste relié aux automates. Mode d'emploi : `lab-connector/README.md`.
- **ASTM E1381 / CLSI LIS1-A** (`src/astm-link.js`) :
  - ENQ/ACK/NAK/EOT, trames numérotées de 1 à 7 puis 0, somme de contrôle ;
  - enregistrements de plus de 240 caractères découpés (ETB) ;
  - trame abîmée refusée puis renvoyée, trame répétée reconnue ;
  - priorité à l'automate en cas d'émission simultanée ;
  - délais de 15 secondes.
- **HL7 sur MLLP** (`src/mllp.js`) : messages découpés ou collés dans le flux TCP.
- **Transports** : serveur TCP (l'automate se connecte), client TCP avec reconnexion, port série RS-232 par le module facultatif `serialport`.
- **Relais** (`src/relay.js`) : envoi en HTTPS avec la clé de l'automate. Si MediLink est injoignable, les résultats sont gardés sur le disque (`spool/`) et renvoyés dans l'ordre, chaque minute. En HL7, le connecteur accuse réception lui-même, pour que l'automate ne renvoie pas les résultats en boucle.
- **Interrogation hôte** : la question de l'automate est relayée sans attente sur disque, et la liste de travail lui est renvoyée par la même liaison.
- **Configuration vérifiée au démarrage**, avec des messages clairs. Journal en lignes JSON. Service Windows (NSSM) ou systemd.
- **Simulateur d'automate** (`bin/simulate.mjs`) pour essayer sans instrument : résultats ASTM ou HL7, interrogation hôte.
- Tests : `npm run test:connector` (14 tests : sommes de contrôle, découpage, reprise de trame, MLLP, échange réel en TCP avec interrogation hôte, file hors ligne, impression réseau). Un essai de bout en bout entre le connecteur, le simulateur et un faux serveur a été fait en session.

### L5 — Imprimantes partagées (fait)

- Migration 35 :
  - `lab_print_agents` : postes d'impression, avec une clé `lpa_…` dont l'empreinte n'est jamais lisible ;
  - `lab_printers` : usage (étiquettes, tickets, cartes, documents), langage (ZPL, ESC/POS, pilote), raccordement (réseau, périphérique, imprimante du poste, navigateur), taille et résolution, imprimante par défaut ;
  - `lab_print_jobs` : file partagée, prise atomique par le poste (`claim_lab_print_jobs`, une seule fois même à deux postes), annulation et relance, remise en file après 5 minutes sans compte rendu, effacement après 7 jours (les travaux portent l'identité du patient) ;
  - numéros de tickets d'attente par laboratoire et par jour (`next_lab_ticket_number`).
- Étiquettes de tubes en ZPL (`src/lib/lab/zpl.ts`) :
  - code-barres Code 128 natif, avec la barre la plus large que l'étiquette permet ;
  - **alerte quand la barre est trop fine pour être lue de façon sûre** (sous 0,19 mm : 50 mm à 203 dpi, d'où le conseil d'une étiquette plus large ou de 300 dpi) ;
  - nom, date de naissance, sexe, analyses, tubes, urgence en inversé, heure du prélèvement ;
  - caractères `^` et `~` neutralisés.
- **Arabe** : les polices des imprimantes thermiques ne lient ni n'inversent l'arabe.
  - Le nom est donc dessiné par le navigateur puis envoyé en image (`^GFA`).
  - Les tickets ESC/POS sont entièrement dessinés puis envoyés en image raster (`GS v 0`) : arabe, français et anglais s'impriment à l'identique, quelle que soit la page de codes de l'imprimante (`src/lib/lab/raster.ts`, `render-text.ts`, `escpos.ts`).
- Tickets : ticket d'attente numéroté, reçu de prélèvement (analyses et QR du code). Coupe du papier.
- Postes d'impression :
  - le **connecteur** imprime sur les imprimantes réseau (port 9100) ou les périphériques locaux ;
  - **l'application de bureau** imprime en silence sur les imprimantes à pilote (cartes de groupage, A4) et sur les imprimantes réseau ;
  - sa clé est chiffrée par le système.
- Écran `/lab/printers` (menu « Imprimantes ») : imprimantes, postes, file en direct avec annulation et relance, page d'essai. Sur la page des prélèvements : boutons « Imprimer l'étiquette », « Imprimer le reçu », « Ticket d'attente ». Sans imprimante déclarée, l'impression passe par le navigateur, comme avant.
- Tests :
  - `tests/unit/lab.test.mjs` : images, ZPL, ESC/POS, injection ;
  - `tests/rls/lab-printing.sql` : 5 vérifications, passées sur la base jetable ;
  - `desktop/test/print-agent.test.js` ;
  - `lab-connector/test/`.
- La correction des statuts d'échantillon s'applique aussi à l'application de bureau, qui proposait encore « completed », refusé désormais par la base.

### L6 — Carte de groupage (fait)

- Migration 36.
  - `lab_blood_group_determinations` enregistre chaque détermination :
    - ABO, RH1 (D positif, négatif, faible ou partiel), phénotype RH-KEL1 (C, c, E, e, K) ;
    - RAI avec les anticorps identifiés ;
    - technique, lot de réactif, prélèvement du patient dans le laboratoire ;
    - **seconde lecture obligatoire en technique manuelle**.
  - Le technicien saisit, le biologiste valide ou annule avec un motif.
  - `issue_blood_group_card` est réservé au biologiste et exige des déterminations validées et concordantes (ABO, RH1, aucun antigène contradictoire). Toute discordance bloque l'émission.
    - Deux déterminations sur deux prélèvements distincts donnent une carte **définitive**.
    - Une seule donne une carte **provisoire**, signalée comme telle.
  - Une carte se révoque avec un motif. Annuler une détermination révoque les cartes qui en dépendent.
  - Lecture : le personnel du laboratoire, le patient, le médecin traitant et les médecins destinataires d'un partage. Jamais les administrateurs ni un autre laboratoire.
- Carte au format CR80 (85,6 × 54 mm), pour une imprimante de cartes par le poste d'impression de l'application de bureau, ou par le navigateur :
  - groupe en gros caractères ;
  - nom, date de naissance, phénotype, RAI et sa date ;
  - numéro, date, biologiste, QR du numéro ;
  - mention « Provisoire » en inversé ;
  - rappel du contrôle ultime au lit du malade.
- Version A4 avec l'en-tête du laboratoire et la liste des déterminations.
- Écran `/lab/blood-groups` (menu « Groupage sanguin »).
- **À valider par un biologiste.** Aucun texte algérien n'a été trouvé en ligne.
  - La règle par défaut suit l'usage transfusionnel le plus prudent.
  - Références consultées : arrêté français du 15 mai 2018 relatif à l'immuno-hématologie érythrocytaire ; communications de l'Ordre des pharmaciens et des agences régionales de santé. Elles sont citées à titre de référence ; selon elles, la double détermination reste exigée en contexte transfusionnel.
  - Le porteur doit fournir le texte de l'Agence nationale du sang ou du ministère pour confirmer la règle.
- Tests : `tests/unit/lab.test.mjs` (notation, concordance, carte échappée, QR filtré) et `tests/rls/lab-blood-groups.sql` (6 vérifications, passées sur la base jetable).

### L7 — Validation (fait)

- Migration 37 :
  - intervalles de référence et valeurs critiques **par sexe et tranche d'âge** (`lab_test_ranges`) ; la ligne la plus précise s'applique, sinon l'intervalle de l'analyse ;
  - réglages par analyse : delta check (écart maximal en % sur N jours) et auto-validation ;
  - colonnes de validation sur `lab_results` : indicateur de l'automate gardé à part, valeur critique, delta, motifs de mise en attente, auto-validation, validation technique (auteur, heure) ;
  - `technical_validate_results` (personnel du laboratoire) ; une correction annule la validation technique ;
  - `lab_critical_alerts` et `record_critical_call` : la personne jointe, l'heure et l'auteur de l'appel sont tracés.
- Évaluation commune aux automates et à la saisie manuelle (`src/lib/lab/validation.ts`, `evaluate.ts`) :
  - indicateurs L, H, LL, HH selon l'intervalle du patient ;
  - delta check sur le dernier résultat validé du même patient **dans le même laboratoire** ;
  - auto-validation inspirée de CLSI AUTO15. Un résultat est retenu pour un humain en cas de saisie manuelle, de résultat non numérique, d'alarme de l'automate, de valeur critique, d'écart, ou de contrôle qualité du jour rejeté (L8).
- **Valeurs critiques** :
  - le médecin traitant reçoit aussitôt une notification ; elle est de type `lab_critical`, catégorie « plateforme », qu'il ne peut pas couper ;
  - le laboratoire voit l'alerte et note son appel.
- Saisie manuelle des résultats, en tête les analyses demandées encore sans résultat.
- Antériorités (3 derniers résultats validés du patient) affichées à côté de chaque valeur.
- **La signature du biologiste exige que tous les résultats soient validés techniquement** : validation technique, puis biologique.
- **Correctif** : l'empreinte de signature (`canonicalHash`) passait la liste des clés de premier niveau comme filtre à `JSON.stringify`, ce qui retirait tous les champs imbriqués. **Les valeurs des résultats n'étaient pas dans l'empreinte.** Elle est désormais calculée sur un JSON canonique complet (`src/lib/lab/canonical.ts`).
- Tests : `tests/unit/lab.test.mjs` et `tests/rls/lab-validation.sql` (3 vérifications, passées sur la base jetable).

### L8 — Contrôle qualité (fait)

- Migration 38 :
  - `lab_qc_materials` : matériau de contrôle par analyse (et automate s'il y a lieu), niveau, lot, moyenne et écart type cibles, péremption, code sous lequel l'automate passe le contrôle ;
  - `lab_qc_results` : valeur, z-score, verdict et règles déclenchées. **Aucune écriture depuis le navigateur** : le verdict est calculé par le serveur (saisie par `recordQcResult`, ou automate), il ne peut donc pas être falsifié ;
  - `review_qc_result` : l'action corrective (recalibration, nouveau flacon…) est obligatoire et tracée avec son auteur.
- Règles de Westgard (`src/lib/lab/qc.ts`) : 1-2s alerte ; 1-3s, 2-2s, R-4s, 4-1s et 10x rejet.
- Contrôles envoyés par les automates : un identifiant d'échantillon égal au code d'un contrôle est enregistré comme contrôle, jamais comme patient (`ingest.ts`).
- **Un contrôle rejeté dans les dernières 24 h suspend l'auto-validation de l'analyse** ; les résultats patients restent en attente d’un humain jusqu’au contrôle suivant accepté.
- Page `/lab/qc` : matériaux, graphique de Levey-Jennings (30 derniers points), saisie, journal et actions correctives.
- Les cibles sont saisies par le laboratoire (fiche du fabricant ou 20 mesures) : à valider par le biologiste.
- Tests : `tests/unit/lab.test.mjs` (règles, enregistrement, contrôle venu d'un automate) et `tests/rls/lab-qc.sql` (3 vérifications, passées sur la base jetable).

### L9 — Microbiologie et sous-traitance (fait)

- Migration 39 :
  - `lab_micro_reports` (un par échantillon) : nature du prélèvement, examens macroscopique et microscopique (Gram), culture (en cours, stérile, positive, contaminée), conclusion ;
  - `lab_micro_isolates` (jusqu'à 9 germes, numération) et `lab_micro_susceptibilities` (antibiotique, CMI ou diamètre, S, I ou R). Le germe et l'antibiogramme prennent l'échantillon de leur parent, quoi qu'envoie le navigateur ;
  - `lab_micro_breakpoints` : seuils du laboratoire par germe (ou groupe) et antibiotique ;
  - **tout est verrouillé après la signature**, même pour le rôle de service ; lecture par le médecin traitant et les médecins avec qui le dossier est partagé, jamais par un autre médecin ;
  - `lab_referrals` : envoi d'analyses à un laboratoire partenaire (préparé, envoyé, résultats reçus, annulé ; dates posées par la base). Seules les analyses du catalogue du laboratoire peuvent être envoyées ;
  - `lab_results.referral_id` : un résultat saisi pour une analyse envoyée est rattaché à l'envoi.
- Interprétation (`src/lib/lab/micro.ts`) selon la lecture EUCAST : CMI S ≤ seuil S, R > seuil R ; diamètre S ≥ seuil S, R < seuil R ; I entre les deux. Le groupe de germe le plus précis l'emporte. **Aucun seuil n'est fourni** : ils changent chaque année et dépendent du germe. Le laboratoire les saisit depuis les tables EUCAST ou CA-SFM de l'année, en indiquant la source ; à valider par le biologiste. Sans seuil, S, I ou R se choisit à la main.
- Écrans :
  - bouton « Microbiologie » sur chaque échantillon : saisie complète et impression du compte rendu avec l'antibiogramme (une colonne par germe, résistances en gras) ;
  - page `/lab/microbiology` : paillasse des cultures en cours et seuils ;
  - page `/lab/referrals` : envoi, bordereau imprimé (sur l'imprimante partagée), réception avec la référence du partenaire.
- La signature inclut le compte rendu microbiologique dans l'empreinte, et la refuse tant que la culture est « en cours ». Un échantillon de microbiologie seule peut être signé.
- Le patient retrouve le compte rendu et l'antibiogramme sur son lien de résultats (`/r/<jeton>`). Les résultats d'un partenaire portent « Réalisé par : … », sur ce lien comme dans la fiche du laboratoire.
- Tests : `tests/unit/lab.test.mjs` (lecture S, I, R, choix du seuil, matrice, compte rendu, statuts des envois) et `tests/rls/lab-micro.sql` (5 vérifications, passées sur la base jetable).

### L10 — Gestion (fait)

- Migration 40 :
  - réactifs (`lab_reagents` : référence, fournisseur, unité, stock minimum, conservation), lots (`lab_reagent_lots` : numéro, péremption) et mouvements (`lab_reagent_movements` : entrée, sortie, ajustement d'inventaire, destruction) ;
  - **le stock d'un lot ne change que par un mouvement**, appliqué par la base : pas de stock négatif, ajustement et destruction motivés, mouvements ni modifiés ni supprimés (journal) ;
  - factures : payeur (patient, CNAS, CASNOS, mutuelle, autre organisme), n° d'assuré, taux de prise en charge ; **les parts du payeur et du patient sont recalculées par la base** ; un échantillon n'est facturé qu'une fois tant que sa facture n'est pas annulée.
- Page `/lab/reagents` : stock utilisable (lots non périmés), alertes de stock bas, de lots périmés à détruire et de lots qui périment sous 30 jours, lot à utiliser en premier (premier périmé, premier sorti), historique des mouvements.
- Page `/lab/indicators` (7, 30 ou 90 jours), calculée à partir des données déjà enregistrées (`src/lib/lab/indicators.ts`) :
  - délai de rendu médian et 90e centile, de la réception (ou du prélèvement) à la signature, et délai médian des urgences ;
  - part des échantillons rendus dans le délai promis au catalogue (le plus long des analyses demandées) ;
  - échantillons non conformes ; valeurs critiques, part appelée et délai médian d'appel ;
  - contrôles qualité rejetés ; résultats auto-validés.
- Facturation : bouton « Facturer un échantillon » (une ligne par analyse demandée au prix du catalogue), payeur et taux, parts imprimées sur la facture. **Aucun taux n'est supposé** : il dépend de la convention et de la situation de l'assuré (maladie chronique, etc.) ; le laboratoire le saisit pour chaque facture. Le paiement « tiers payant » solde la part de l'organisme ; la facture passe à « payée » quand la somme des paiements couvre le total.
- Tests : `tests/unit/lab.test.mjs` (stock, alertes, premier périmé premier sorti, indicateurs, parts) et `tests/rls/lab-management.sql` (2 vérifications regroupant 9 contrôles, passées sur la base jetable).

### L11 — Catalogue complet par familles (fait)

Demande du porteur : intégrer tous les paramètres d'analyse, rangés dans les bonnes familles, comme dans les logiciels de laboratoire concurrents.

- Migration 41 :
  - 20 familles, dans l'ordre du compte rendu : biochimie, hématologie, hémostase, immuno-hématologie, protéines, immunologie, auto-immunité, allergologie, sérologie, hormonologie, marqueurs tumoraux, toxicologie et médicaments, gaz du sang, urines, microbiologie, parasitologie, mycologie, biologie moléculaire, spermiologie, liquides biologiques (plus « autre ») ;
  - type de résultat par paramètre : numérique, liste de réponses (Négatif / Positif, Absence / Présence, A / B / AB / O, bandelette Négatif à ++++…) avec les réponses normales, ou texte libre (frottis, aspect, conclusion) ; une réponse anormale est signalée A ;
  - ordre du paramètre dans sa famille ; TP, INR et TCA passent dans l'hémostase ;
  - bilans (`lab_panels`, `lab_panel_tests`) : demandés en un acte, facturés à leur prix, paramètres dans l'ordre du compte rendu ; un bilan ne regroupe que des analyses de son laboratoire, et un échantillon ne peut être demandé qu'avec un bilan de son laboratoire.
- Catalogue de départ (`src/lib/lab/catalog-defaults.ts`) : **276 paramètres et 26 bilans**, en français, arabe et anglais :
  - bilans : NFS (20 paramètres), électrophorèse de l'hémoglobine, bilan d'hémostase, groupage ABO-RH1, ionogramme, bilans rénal, lipidique, hépatique, martial, phosphocalcique et cardiaque, HGPO, électrophorèse des protéines, bilan thyroïdien, bilan hormonal féminin, sérologies hépatite B, syphilis et TORCH, gaz du sang, chimie des urines, ECBU, EPS, examen mycologique, spermogramme, LCR, liquide de ponction ;
  - analyses fréquentes en Algérie : Widal et Félix, Wright et Rose Bengale (brucellose), hydatidose, leishmaniose, test d'Emmel, électrophorèse de l'hémoglobine, G6PD.
- **Aucun intervalle de référence ni prix n'est fourni** : ils dépendent de la méthode, du réactif et de l'automate. Le code LOINC n'est donné que lorsqu'il est certain ; les autres restent vides. Le catalogue est à valider par un biologiste.
- Import en un clic depuis `/lab/tests` : seuls les paramètres et bilans absents sont ajoutés ; ce que le laboratoire a déjà (noms, unités, intervalles, prix) n'est jamais modifié.
- Écrans :
  - catalogue rangé par famille, avec un filtre par famille ;
  - gestion des bilans (paramètres, ordre, prix) ;
  - nouvel échantillon : recherche, bilans en tête, puis paramètres par famille ;
  - **feuille de saisie** : toutes les analyses demandées sans résultat, dans l'ordre du compte rendu, avec la liste de réponses ou le texte libre selon le paramètre ;
  - résultats et compte rendu patient regroupés par famille ;
  - facture : un bilan est un acte à son prix, les analyses demandées seules à leur prix.
- Tests : `tests/unit/lab.test.mjs` (codes uniques, familles, LOINC, réponses, bilans, import, ordre, sélection, réponse anormale, facturation par acte) et `tests/rls/lab-panels.sql` (2 vérifications, passées sur la base jetable). L'insertion des 276 paramètres et 26 bilans a été rejouée sur la base jetable : toutes les contraintes passent.

### L12 — Catalogue enrichi au niveau des logiciels du marché (fait)

Demande du porteur : alimenter la base des paramètres d'une façon structurée, en s'appuyant sur les catalogues des meilleurs logiciels de laboratoire.

- Catalogue de départ porté à **533 paramètres et 68 bilans** (257 paramètres et 42 bilans ajoutés), dans les mêmes 20 familles, en français, arabe et anglais. Aucune migration : les colonnes existantes suffisent.
- Ajouts par famille :
  - biochimie : osmolalité, ammoniémie, calcémie corrigée, trou anionique, cystatine C, myoglobine, cholinestérase, ECA, aldolase, 5'-nucléotidase, acides biliaires, récepteur soluble de la transferrine, folates érythrocytaires, vitamines A, B1, B6, C, E, sélénium ;
  - hématologie : érythroblastes, granulocytes immatures, PDW, plaquettocrite, contenu en hémoglobine des réticulocytes, schizocytes, résistance globulaire, myélogramme ;
  - hémostase : temps de thrombine, facteurs II à XIII, Willebrand (antigène, activité), antithrombine, protéines C et S, RPCA, anticoagulant lupique, anti-PF4, PDF, complexes solubles ;
  - immuno-hématologie : Kell, identification des RAI, titrage anti-A/anti-B, épreuve de compatibilité ;
  - protéines : préalbumine, alpha-1-antitrypsine, bêta-2-microglobuline, céruloplasmine, orosomucoïde, immunofixation, chaînes légères libres et rapport, cryoglobulines, Bence Jones ;
  - immunologie : CH50, CD4/CD8, IGRA (QuantiFERON) ;
  - auto-immunité : ENA (SSA, SSB, Sm, RNP, Scl-70, Jo-1, centromère), antiphospholipides, anti-mitochondries, anti-muscle lisse, anti-LKM1, anti-endomysium, anti-gliadine déamidée, TRAK, ANCA MPO et PR3, anti-MBG, anti-facteur intrinsèque, anti-cellules pariétales, anti-GAD ;
  - allergologie : tryptase, fx5, IgE spécifiques courantes (acariens, chat, chien, graminées, olivier, armoise, Alternaria, œuf, lait, blé, arachide) ;
  - sérologie : anti-HBe, HBc IgM, delta, hépatites A IgG et E, HTLV, herpès, varicelle, rougeole, oreillons, MNI-test, Mycoplasma, Chlamydia, antigènes urinaires légionelle et pneumocoque, rickettsiose, leptospirose, Lyme, antistreptodornase, SARS-CoV-2 ;
  - hormonologie : 17-OH-progestérone, androstènedione, SHBG, testostérone libre, inhibine B, IGF-1, aldostérone, rénine et rapport, cortisol libre urinaire, métanéphrines, 5-HIAA, gastrine, 1,25-(OH)2 vitamine D, marqueurs osseux (ostéocalcine, CTX, P1NP), érythropoïétine ;
  - marqueurs tumoraux : CA 72-4, CYFRA 21-1, NSE, SCC, chromogranine A, HE4 et index ROMA, Pro-GRP, thyroglobuline, calcitonine, S100 ;
  - toxicologie : immunosuppresseurs, aminosides, vancomycine, théophylline, phénytoïne, méthotrexate, paracétamol, salicylés, plombémie, dépistage urinaire (cannabis, cocaïne, opiacés, amphétamines, MDMA, benzodiazépines, méthadone, buprénorphine, prégabaline) ;
  - gaz du sang : co-oxymétrie (hémoglobine, HbCO, MetHb), lactates, électrolytes, calcium ionisé, FiO2 ;
  - urines : diurèse, osmolalité, rapport protéines/créatinine, bilan de lithiase (urate, phosphate, magnésium, oxalate, citrate), chlorurie, amylasurie, iodurie, compte d'Addis, analyse de calcul ;
  - microbiologie : toxines de C. difficile, rotavirus, adénovirus, test rapide streptocoque A, streptocoque B, Trichomonas, mycoplasmes, cultures (LCR, cathéter, LBA, liquides) ;
  - parasitologie : avidité toxoplasmique, bilharziose (sérologie, urines), Giardia, Cryptosporidium, microfilaires ;
  - mycologie : galactomannane, bêta-D-glucane, antigène cryptococcique, sérologies aspergillaire et candidosique, Pneumocystis ;
  - biologie moléculaire : génotype VHC, charges virales CMV et EBV, HPV, Chlamydia/gonocoque, GeneXpert MTB/RIF, grippe, VRS, facteur V Leiden, facteur II G20210A, MTHFR, HFE, HLA-B27, JAK2, BCR-ABL1 ;
  - spermiologie : fructose, zinc, test MAR, migration-survie, fragmentation de l'ADN, test post-coïtal ;
  - liquides : lactates et antigènes solubles du LCR, bandes oligoclonales, pH pleural, ADA, albumine, triglycérides et amylase des liquides, liquide articulaire (aspect, cellules, formule, cristaux).
- Nouveaux bilans : préopératoire, anémie, thrombophilie, Willebrand, facteurs de coagulation, CIVD, inflammatoire, suivi du diabète, hypertension, nutritionnel, remodelage osseux, surrénalien, SOPK, fertilité féminine et masculine, phéochromocytome, connectivites, antiphospholipides, polyarthrite, hépatopathies auto-immunes, maladie cœliaque, vascularites, pneumallergènes, trophallergènes, prénuptial, prénatal, hépatites virales, IST, fièvres prolongées (zoonoses), myélome, CD4/CD8, marqueurs ovariens et pulmonaires, stupéfiants urinaires, immunosuppresseurs, gaz du sang avec co-oxymétrie, lithiase urinaire, compte d'Addis, liquides pleural, d'ascite et articulaire, mycoses invasives.
- Mêmes règles qu'en L11 : **aucun intervalle de référence ni prix**, code LOINC seulement lorsqu'il est certain, réponses normales indiquées pour chaque liste (les marqueurs d'immunité IgG, comme la rougeole ou l'hépatite A, ont « Négatif » et « Positif » comme réponses normales). Le catalogue reste **à valider par un biologiste**.
- Un laboratoire existant récupère les ajouts par le bouton d'import de `/lab/tests` : seuls les paramètres et bilans absents sont créés.
- Tests : `tests/unit/lab.test.mjs` (codes de bilans uniques, trois langues, bilans clés présents).

### Limites connues et suite possible

- Seuils d'antibiogramme, cibles des contrôles et taux de prise en charge : saisis par le laboratoire, aucun n'est fourni.
- Télétransmission aux caisses (CNAS, CASNOS) : non faite, elle exige une convention et un format officiel.
- Les liaisons avec de vrais automates restent à valider sur site, avec le simulateur puis l'appareil (`lab-connector/README.md`).

## 5. Vérifications locales

Voir `docs/MISE-EN-PRODUCTION.md` (migrations 33 et suivantes) et `npm run test:rls`. En session cloud, sans Docker, `npm run db:scratch -- test <fichiers>` rejoue toutes les migrations sur un PostgreSQL jetable et lance les tests RLS autonomes (`lab-security.sql`, `lab-catalog.sql`, `lab-printing.sql`, `lab-blood-groups.sql`, `lab-validation.sql`, `lab-qc.sql`, `lab-micro.sql`, `lab-management.sql`, `lab-panels.sql`). Le connecteur se teste sans automate grâce au simulateur intégré : `node lab-connector/bin/simulate.mjs`.
