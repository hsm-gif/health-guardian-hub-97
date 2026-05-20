# Audit "État de l'art" — Vérification et synthèse des écarts résiduels

## Contexte

Le document `etat-de-l-art-plateforme.docx` (mai 2026, v1.0, 41 pages) liste ~50 écarts répartis sur 16 modules fonctionnels et une feuille de route P0/P1/P2 en 10 chantiers. Après audit du codebase actuel, **la grande majorité des écarts est désormais couverte**, mais une quinzaine de chantiers subsistent.

## ✅ Écarts déjà traités dans le projet

| Module | Écart d'origine | Implémentation détectée |
|---|---|---|
| Auth | MFA pros | `mfa-challenge.tsx`, `security.tsx` |
| Auth | Connecteur CPS | `admin.cps.tsx`, `CpsCardSection.tsx` |
| Profils | Avis patients | `DoctorReviews.tsx` |
| RDV | Rappels SMS J-1/H-2 | `appointment_reminders` + pg_cron |
| RDV | Téléconsultation | `teleconsultation.$id.tsx`, `teleconsultations.functions.ts` |
| EMR | Interactions médicamenteuses | `interactions.functions.ts` |
| EMR | Export FHIR R4 | `fhir.functions.ts`, `/api/public/fhir/*` |
| EMR | Viewer DICOM | `dicom.functions.ts` |
| EMR | Audit log médical | `clinic.medical-audit.tsx`, `audit-log.tsx` |
| Clinique | Planning multi-ressources | `clinic.resources.tsx` |
| Clinique | Pointage / staff | `clinic.staff.tsx` |
| Clinique | Comptabilité | `clinic.accounting.tsx` |
| Labo | HL7/ASTM | `/api/public/hl7/*` |
| Labo | Portail résultats sécurisé | `r.$token.tsx`, `/api/public/results` |
| Labo | Signature biologiste | `lab-signature.functions.ts` |
| Fournisseurs | RFQ multi-fournisseurs | `clinic.rfq.tsx`, `rfq.$token.tsx` |
| Fournisseurs | Lots / péremption | `clinic.inventory-lots.tsx` |
| Shop | Wishlist / compare / promo | `wishlist.tsx`, `compare.tsx`, `admin.promo-codes.tsx` |
| Storefronts | Templates / A/B / analytics / pixels Meta+GA | `storefronts_.$id.templates|experiments|analytics|marketing|events.tsx` |
| IA | Scribe ambient | `ScribeTab.tsx`, `scribe.functions.ts` |
| Rx | E-prescription signée + QR | `verify-prescription.$token.tsx` |
| PWA | Manifest installable | `public/manifest.json` |
| i18n | Langues additionnelles | FR / AR / EN / ES |

## ❌ Écarts résiduels (non couverts par le code actuel)

**P0 critiques restants**
1. **Paiement carte CIB / Edahabia / Stripe réel** — seul un enum placeholder `"stripe"` existe ; aucun SDK, webhook `/api/public/satim/*` ni `/stripe/webhook` n'est implémenté.
2. **PWA Service Worker + Web Push** — `manifest.json` présent mais aucun `sw.ts`, aucune table `push_subscriptions`, pas de VAPID, pas de cache offline-first.
3. **Facturation abonnement** — pas de génération PDF facture auto, pas de reconduction tacite, pas de proration upgrade mid-cycle.

**P1 importants restants**
4. **API publique générale + webhooks sortants** — FHIR et HL7 sont exposés mais il manque une API REST partenaires (clés API, OAuth2, Swagger) et des webhooks sortants événementiels.
5. **Sync calendriers** — Google Calendar / Outlook non branchés.
6. **Listes d'attente intelligentes** — pas de re-proposition automatique de créneaux libérés.
7. **Vérification pro automatisée** — pas d'OCR des justificatifs, pas d'API Ordre des Médecins, pas de re-vérif annuelle.

**P2 confort / différenciation restants**
8. **Auth entreprise** — SSO SAML absent.
9. **Profils** — QR code profil, JSON-LD `schema.org Physician/MedicalOrganization` (présent uniquement sur `u.$id.tsx`, à généraliser à `clinic.$slug`, `shop.$slug`, etc.).
10. **Publicité** — ciblage audience/géo, enchères, rapport ROI annonceur.
11. **Messagerie** — pièces jointes, groupes/canaux, chiffrement bout-en-bout.
12. **Feed social** — hashtags, modération IA automatique, signalements.
13. **IA** — RAG sur littérature médicale, vérification factuelle des suggestions, génération vidéo (storyboard seul aujourd'hui).
14. **Admin** — système de tickets support, dashboard KPI global (MRR, DAU, churn).
15. **Pages marketing** — blog SEO, FAQ structuré (FAQPage JSON-LD), page presse.
16. **i18n** — traduction auto des contenus utilisateurs, support darija/tamazight, variantes régionales DZ/MA/TN.
17. **Intégration comptable externe** — connecteur Sage/CIEL (le module interne `clinic.accounting` existe, mais pas d'export comptable normalisé).

## Livrable proposé

Génération d'un document Word **`ecarts-residuels-mai-2026.docx`** dans `/mnt/documents/` contenant :

- **Section 1** : Résumé exécutif (≈ 35 écarts initiaux → 17 résiduels, 3 P0, 4 P1, 10 P2).
- **Section 2** : Tableau récapitulatif "Écarts traités" (le tableau ✅ ci-dessus, avec preuve de fichier).
- **Section 3** : Fiche détaillée par écart résiduel (objectif, périmètre, fichiers à créer, effort estimé, priorité, KPI), reprenant la structure de la Partie V bis du document source.
- **Section 4** : Roadmap priorisée révisée (3 sprints P0 → puis P1 → puis P2) avec effort cumulé estimé.
- **Annexe** : liste exhaustive des routes / `*.functions.ts` ajoutés depuis la v1.0 du document, pour mise à jour future de l'état de l'art.

## Détails techniques

- Génération via `docx` npm (script Node), pas de UI ajoutée — c'est un livrable one-shot artefact.
- Police Arial, US Letter, en-tête "Plateforme Santé — Écarts résiduels Mai 2026", pied de page numéroté.
- QA visuelle obligatoire : conversion `pdftoppm` → inspection de chaque page avant remise.
- Aucune modification du code applicatif. Aucune migration DB.
- Le document final apparaîtra en `<presentation-artifact>` téléchargeable.

## Question éventuelle

Si tu veux qu'on enchaîne ensuite avec **l'implémentation d'un des P0 restants** (paiement CIB/Stripe, ou Service Worker + Push), dis-le après validation du plan — je le ferai dans un second tour, séparé de la génération du document.
