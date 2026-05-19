## Objectif

Générer un **document Word (.docx) exhaustif en français (50+ pages)** présentant l'état de l'art de la plateforme Lovable Santé : cartographie complète des fonctionnalités existantes, benchmarks avec les leaders mondiaux (téléconsultation, PMS/EMR, e-commerce médical, IA santé), et pistes d'amélioration concrètes.

Le livrable est généré directement via script (skill `docx` + `docx-js`) et déposé dans `/mnt/documents/etat-de-l-art-plateforme.docx`. Aucun code de l'application n'est modifié.

## Structure du document

### Partie I — Présentation générale (≈ 6 pages)
1. Page de garde + sommaire
2. Vision & positionnement (plateforme santé multi-acteurs : médecins, cliniques, laboratoires, fournisseurs, patients)
3. Architecture technique (TanStack Start, Lovable Cloud/Supabase, IA Gateway, i18n FR/AR)
4. Modèle d'acteurs et matrice des rôles

### Partie II — Cartographie fonctionnelle (≈ 18 pages)
Une section par module avec : description, routes/fichiers concernés, données, état actuel.

1. **Authentification & profils** (signup, login, OAuth Google, reset password, vérification médecins/cliniques)
2. **Annuaire & profils publics** (`/u/:id`, `/clinic/:slug`, partage, badge vérifié)
3. **Rendez-vous & réservation** (`book.$doctorId`, appointments, queue)
4. **Dossier patient & EMR** (patients, visits, prescriptions, files, history, AI analysis)
5. **Gestion de clinique** (rooms, tasks, SMS, inventory, analytics, affiliations médecins)
6. **Laboratoire** (samples, invoices, PDF lab)
7. **Pharmacie / Fournisseurs** (suppliers, orders, supplier signup)
8. **E-commerce & boutiques** (shop, cart, storefronts publics `/p/:slug` + `/u/:id/:slug`, my-orders, storefront orders)
9. **Publicités & sponsoring** (ads carousel, sponsor post, ads.mine, admin.ads)
10. **Messagerie & notifications** (messages, notifications, message user button)
11. **Social feed** (`/social`)
12. **IA intégrée** (ai-prescription, storefronts AI copy/image, ai-quota, ai-gateway)
13. **Abonnements & quotas** (Free/Pro/Max, billing, subscription_payments)
14. **Administration** (doctors, suppliers, verifications, pricing, billing-codes, diseases, label-templates, SMS, plans, ai-settings, ads)
15. **Pages légales & marketing** (about, contact, pricing, legal.privacy, legal.terms, index)
16. **Internationalisation** (FR/AR, RTL)

### Partie III — Benchmarks concurrentiels (≈ 16 pages)

Pour chaque catégorie : 3-5 acteurs de référence + tableau comparatif + forces/faiblesses de notre plateforme.

1. **Téléconsultation & dossier patient** : Doctolib, Maiia, Qare, Doctena, Practo
   - Fonctionnalités phares (visio HD, ordonnance e-signée, agenda intelligent, rappels SMS, paiement intégré, intégration Carte Vitale/CPS, partage radiologie DICOM)
2. **PMS / EMR cliniques** : Epic, Cerner, Athenahealth, DrChrono, Medesk
   - (HL7/FHIR, claims management, RCM, e-prescribing DEA, télémétrie patient, portail patient)
3. **Laboratoires & e-commerce médical** : LabCorp Patient, Zoetic, Henry Schein, McKesson, Medline
   - (catalogue B2B, devis multi-fournisseurs, traçabilité lots, conformité ISO 15189, intégration LIS)
4. **IA santé & quotas SaaS** : OpenEvidence, Hippocratic AI, Glass Health, Nabla, modèles tarifaires ChatGPT/Midjourney/Runway/Claude/Leonardo
   - (raisonnement clinique, scribe ambient, codage ICD-10, garde-fous, fair-use)

### Partie IV — Analyse SWOT & écarts (≈ 5 pages)
- Forces différenciantes (multi-acteurs intégré, IA dès la base, bilingue FR/AR, e-commerce santé)
- Faiblesses vs leaders (pas de FHIR, pas de Carte CPS/Vitale, pas de visio native, pas de e-signature qualifiée)
- Opportunités (marché DZ/MENA peu mature, IA générative)
- Menaces (réglementaire HDS, RGPD, ANSM, concurrence régionale)

### Partie V — Roadmap d'amélioration (≈ 8 pages)

Priorisée P0/P1/P2 avec effort estimé.

1. **Téléconsultation native** (WebRTC/Daily.co, salle d'attente virtuelle, partage écran d'imagerie)
2. **Interopérabilité** (export FHIR R4, HL7, intégration LIS labos, DICOM viewer)
3. **E-prescription sécurisée** (signature électronique, QR code anti-fraude, envoi pharmacie)
4. **IA clinique avancée** (scribe ambient consultation, codage CIM-10/CCAM auto, alertes interactions médicamenteuses)
5. **Paiement** (Stripe/CIB/Edahabia, abonnements récurrents, split fournisseurs)
6. **Mobile** (PWA installable, push notifications, offline-first)
7. **Conformité & sécurité** (audit log, MFA obligatoire pro, chiffrement at-rest renforcé, certification HDS-équivalent)
8. **Marketplace** (devis multi-fournisseurs, RFQ, traçabilité lots/péremption)
9. **Analytics avancés** (cohortes patients, no-show prediction, MRR plans, churn)
10. **API publique** (OAuth pour partenaires, webhooks)

### Partie VI — Annexes (≈ 3 pages)
- Tableau récapitulatif des 50+ routes
- Schéma de données (tables principales)
- Glossaire (FHIR, HL7, DICOM, HDS, EMR, PMS, LIS, RCM, MRR)

## Détails techniques de génération

- Script Node.js avec `docx` (déjà documenté dans skill docx)
- Page US Letter, marges 1", police Calibri 11pt body / Arial Black titres
- Couleurs : palette médicale (bleu confiance `#0c2340`, sarcelle `#2d8a9e`, accent `#5cbdb9`)
- Titres H1/H2/H3 avec `outlineLevel` pour TOC navigable
- Tableaux DXA avec bordures `#CCCCCC`, header bleu clair `#D5E8F0`
- Listes à puces via `LevelFormat.BULLET` (jamais de `•` Unicode)
- Smart quotes (`&#x2019;`, `&#x201C;`) pour typographie pro
- Footer avec numéros de page
- Validation `validate_document.py` + conversion PDF + inspection visuelle (QA mandatoire) avant livraison
- Sortie : `/mnt/documents/etat-de-l-art-plateforme.docx` + balise `<presentation-artifact>`

## Points à confirmer

Aucun — toutes les questions de cadrage (format, langue, profondeur, catégories de benchmark) ont déjà été répondues. Prêt à générer dès approbation.
