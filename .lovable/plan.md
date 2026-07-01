
## Objectif

Produire un rapport Word (.docx) en français, orienté **direction / investisseurs**, décrivant en détail les modules fonctionnels de la plateforme santé. Le document sera livré dans `/mnt/documents/` et téléchargeable directement.

## Livrable

Un fichier `rapport-fonctionnalites-plateforme.docx` d'environ 15–20 pages structuré comme un rapport professionnel :
- Page de garde (titre, sous-titre, date, mention "Confidentiel — Direction")
- Sommaire
- Résumé exécutif (1 page : positionnement, chiffres-clés modules, différenciation)
- Corps du rapport par modules fonctionnels
- Annexe : matrice fonctionnalités × rôles utilisateurs

## Structure du corps du rapport

Chaque module = section H1 avec : *pitch business*, *fonctionnalités clés* (puces), *utilisateurs concernés*, *valeur apportée*.

1. **Vue d'ensemble de la plateforme** — écosystème santé multi-acteurs (patients, médecins, cliniques, fournisseurs, laboratoires, administrateurs).
2. **Espace Patient** — dossier médical, rendez-vous, résultats, ordonnances, téléconsultation, transactions, demandes.
3. **Espace Médecin & Cabinet** — agenda, patients, téléconsultation, ordonnances, scribe IA, prescriptions vérifiables, comptabilité, inventaire, staff, salle d'attente publique.
4. **Espace Clinique** — gestion multi-praticiens, files d'attente, ressources, RFQ, audit médical, sauvegarde, export comptable, analytics.
5. **Laboratoire** — échantillons, factures, workflows.
6. **Boutique & Marketplace santé** — storefronts, panier, wishlist, commandes, marketing, expériences A/B, événements, templates, analytics.
7. **Fournisseurs (Suppliers)** — inscription, catalogue, RFQ, commandes.
8. **Téléconsultation** — vidéo, snapshots, scribe.
9. **Réseau social médical** — feed, profils publics, groupes façon Facebook (public/privé/secret, invitations, modération, photos), sondages façon X, partages type LinkedIn.
10. **Blog médical éditorial** — style MSN/Yahoo, éditeur Tiptap, IA génération article+couverture, catégories, tendances, commentaires imbriqués avec réactions, partage social, publicités.
11. **Messagerie & Notifications** — temps réel, canaux sécurisés.
12. **Salle d'attente publique** — écran display + affichage publicités.
13. **Publicité (Ads)** — carrousels, ciblage, analytics impressions/clics, "mes annonces".
14. **Paiements** — Stripe, SATIM, Edahabia, transactions, remboursements, codes promo.
15. **IA & IA Gateway** — génération d'articles, images, scribe médical, RAG, paramètres, quotas jetons par abonnement.
16. **Administration plateforme** — utilisateurs, médecins, fournisseurs, vérifications, KPI, modération, permissions, plans, tarifs, SSO, SMS, webhooks, épidémiologie, codes de facturation, partenaires FHIR, CPS.
17. **Conformité & Sécurité** — RLS Supabase, MFA, audit-log, vérification prescriptions, chiffrement, RGPD/HDS-friendly, hardening récent (chat-attachments, realtime, PII salle d'attente).
18. **Interopérabilité** — FHIR, API keys, SSO/SAML, webhooks, RSS/Sitemap.
19. **Multilingue & Accessibilité** — français par défaut, navigation "Retour" universelle.
20. **Roadmap & annexes** — matrice rôles/fonctions.

## Approche technique de génération

- Utiliser la skill DOCX (docx-js) : `bun add -g docx` déjà supporté.
- Charte visuelle : palette santé/tech sobre (bleu profond `#0F3D5C` pour titres, accent turquoise `#14B8A6`, gris texte `#1F2937`). Police Arial (universelle, requise par la skill).
- Styles overridés : Heading1 32pt bleu, Heading2 24pt bleu, Heading3 18pt turquoise, corps 11pt.
- Page de garde avec bandeau coloré (paragraphe avec shading) + titre XL.
- Sommaire auto (`TableOfContents`).
- Puces via `LevelFormat.BULLET` (jamais de •  unicode).
- Une **matrice fonctionnalités × rôles** en annexe sous forme de tableau (colonnes DXA correctement sommées, `ShadingType.CLEAR`).
- Encadrés "Valeur business" avec paragraphes ombragés turquoise pâle.
- Pied de page avec numéro de page et mention confidentielle.

## Étapes d'exécution

1. Recenser précisément les modules en scannant `src/routes/` (déjà fait) + un rapide passage sur `src/components/` et `src/lib/*.functions.ts` pour compléter la liste des fonctionnalités backend.
2. Écrire le script Node `/tmp/build-report.js` qui compose le document via `docx-js`.
3. Générer `/mnt/documents/rapport-fonctionnalites-plateforme.docx`.
4. **QA visuel obligatoire** : convertir en PDF via LibreOffice, puis en JPEG par page (`pdftoppm`), inspecter chaque page pour débordements, ruptures de mise en page, tableaux tronqués, coquilles. Corriger et régénérer jusqu'à obtenir un rendu propre.
5. Livrer via une balise `<presentation-artifact>`.

## Ce que le rapport ne contiendra pas

- Aucun secret, ID Supabase, ni URL de dashboard.
- Aucune capture d'écran de l'app (rapport texte structuré ; les visuels pourront être ajoutés à la demande dans une v2).
- Pas de code source ni détails d'implémentation techniques bas-niveau (public : direction).
