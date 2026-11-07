# Revue juridique — questions pour le juriste

> Plan de perfectionnement, P6.2 (risques R1 et E3). Document de travail préparé le 7 nov. 2026 à partir du code. **Ce n'est pas un avis juridique** : il recense ce que fait la plateforme et les questions à trancher. Les textes cités le sont pour orienter la lecture ; leurs références exactes (numéros, articles, textes d'application) sont **à confirmer par le juriste**.
>
> Après chaque réponse : reporter la décision dans « Décisions du porteur du projet » (`docs/PLAN-FINALISATION.md`) et dans le tableau D1 à D7 du plan de perfectionnement ; le code applique ensuite la décision.

## Textes à examiner (à confirmer)

- Loi n° 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement des données à caractère personnel ; Autorité nationale de protection des données (ANPDP).
- Loi n° 18-11 du 2 juillet 2018 relative à la santé (dont la télémédecine) et ses textes d'application.
- Code de déontologie médicale (décret exécutif n° 92-276 du 6 juillet 1992) : publicité, secret médical, exercice.
- Loi n° 18-05 du 10 mai 2018 relative au commerce électronique (boutiques, commandes, paiements).
- Loi n° 15-04 du 1er février 2015 sur la signature et la certification électroniques (ordonnances et documents signés).

## 1. Hébergement et transfert des données de santé (E3, décision D4)

**Aujourd'hui** : base Supabase et hébergement applicatif hors d'Algérie ; aucune donnée réelle n'y est encore chargée. Le registre des traitements (`/admin/privacy-register`, table `processing_register`) a une colonne « transferts à l'étranger ».

Questions :

1. Un hébergement à l'étranger de données de santé est-il possible, et à quelles conditions (autorisation de l'ANPDP, pays, clauses avec l'hébergeur) ?
2. Faut-il un hébergeur en Algérie, et existe-t-il une exigence d'agrément pour héberger des données de santé ?
3. Les copies de sauvegarde (`docs/MISE-EN-PRODUCTION.md` § 9) et les journaux d'erreurs (scrubbés, sans donnée personnelle) suivent-ils la même règle ?
4. Fournisseur d'IA (décision D2) : l'envoi d'extraits de consultation à un fournisseur étranger (scribe, analyse d'ordonnance) est-il un transfert soumis à autorisation, même avec consentement du patient ?

Conséquences dans le code : choix d'hébergeur (P3.6), `AI_PROVIDER=disabled` possible sans changement de code, consentement IA déjà retirable (`patient_ai_allowed`).

## 2. Déclarations à l'ANPDP et registre des traitements

**Aujourd'hui** : huit traitements décrits dans `processing_register` (comptes, dossiers médicaux, rendez-vous et téléconsultations, paiements, SMS, IA, vérification des professionnels, statistiques de santé publique), avec base légale, durée de conservation et mesures de sécurité proposées.

Questions :

1. Quels traitements demandent une déclaration, lesquels une autorisation préalable ?
2. Les bases légales et durées de conservation proposées sont-elles justes (en particulier la durée de conservation du dossier médical) ?
3. Qui est responsable du traitement : MediLink, la clinique, le médecin ? Faut-il un contrat de sous-traitance entre MediLink et chaque clinique ?
4. Faut-il désigner un délégué à la protection des données ?

## 3. Consentements et information des personnes

**Aujourd'hui** : consentements par finalité (`user_consents` : assistance IA, rappels SMS, marketing, recherche), journal append-only (`consent_events`), retrait et export depuis « Mes données » (`/settings/data`). Pages `/legal/privacy` et `/legal/terms`. Bandeau de consentement sur les vitrines publiques qui chargent des pixels de mesure.

Questions :

1. Ces finalités et la forme du consentement (case à cocher, journal horodaté) suffisent-elles comme preuve ?
2. Le dossier médical : consentement explicite du patient ou mission du médecin traitant ? Quelle forme pour le partage entre médecins ?
3. Patients mineurs et majeurs protégés : qui consent, qui accède au dossier ?
4. Textes de `/legal/privacy` et `/legal/terms` à rédiger ou valider (trois langues).

## 4. Téléconsultation

**Aujourd'hui** : visioconsultation (LiveKit), salle d'attente, paiement en ligne optionnel, invités (proche, interprète) par lien, ordonnance émise après la séance. Pas d'enregistrement vidéo ; le scribe IA peut transcrire l'audio de la consultation, avec le consentement du patient.

Questions :

1. Conditions d'exercice de la télémédecine (loi 18-11 et textes d'application) : qui peut téléconsulter, première consultation à distance permise ou non, dossier à tenir ?
2. Ordonnance émise à distance : valeur, signature électronique exigée (loi 15-04), acceptation par les pharmacies ?
3. Invités en séance : consentement du patient, mention dans le dossier ?

## 5. Publicité, réseau social et boutiques (R1, décision D6)

**Aujourd'hui** : réseau social et groupes, vidéos courtes, direct avec cadeaux payants, régie publicitaire (annonces de médecins et de fournisseurs), vitrines de médecins avec expériences A/B et pixels de mesure. Chaque domaine se coupe désormais par un drapeau (`VITE_FEATURE_<DOMAINE>=off`, voir `docs/MISE-EN-PRODUCTION.md` § 3).

Questions :

1. Le code de déontologie médicale interdit-il au médecin la publicité, les vitrines et les annonces payantes ? Quelles informations peut-il publier (annuaire, spécialité, horaires, tarifs) ?
2. Les cadeaux payants lors d'un direct animé par un médecin sont-ils compatibles avec la déontologie ?
3. Vente en ligne par les fournisseurs (loi 18-05) : enregistrement des vendeurs, mentions obligatoires, droit de rétractation, facturation ?
4. Médicaments et dispositifs médicaux : quels produits sont interdits à la vente ou à la publicité en ligne ?
5. Modération des contenus de santé publiés par les utilisateurs : responsabilité de la plateforme ?

Selon les réponses : garder, désactiver par défaut (inverser la valeur par défaut d'`isFeatureOn`) ou retirer chaque domaine.

## 6. Vérification des professionnels

**Aujourd'hui** : dépôt d'une pièce d'identité et du justificatif d'exercice, lecture automatique (OCR), validation par un administrateur distinct du demandeur ; carte professionnelle (CPS).

Questions :

1. Durée de conservation des pièces d'identité après validation ?
2. Peut-on (ou doit-on) vérifier auprès de l'Ordre des médecins ou du ministère ?

## 7. Laboratoires, pharmacies, SMS

Questions :

1. Résultats d'analyses envoyés par SMS avec code PIN : acceptable, et quelles mentions dans le SMS ?
2. Campagnes SMS des cliniques : consentement préalable du patient exigé (aujourd'hui : consentement `sms_reminders` retirable) ?
3. Pharmacien, infirmière et accueil ne voient que l'ordonnance : ce périmètre correspond-il au secret médical partagé tel que l'entend la loi ?
