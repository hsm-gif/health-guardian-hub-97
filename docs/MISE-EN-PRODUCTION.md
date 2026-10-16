# MediLink — Mise en production des livrables du 13 octobre 2026

> Branche `feat/roadmap-phases-0-2-desktop`. La liste des migrations est tenue à jour à chaque étape du plan de finalisation. Ce document décrit, dans l'ordre, ce qu'il faut faire pour que le code livré fonctionne réellement en production. Suite du travail : [PLAN-FINALISATION.md](PLAN-FINALISATION.md).

## 1. Fusion

1. Créer la pull request `feat/roadmap-phases-0-2-desktop` → `main` et la relire.
2. Avant la fusion, lancer :
   ```sh
   npm run test:unit
   NODE_OPTIONS=--max-old-space-size=8192 npx vite build
   cd desktop && npm test
   ```
3. Fusionner. Avec Lovable, la synchronisation GitHub reprend `main`.

## 2. Migrations de base de données

À appliquer **dans cet ordre**, par la synchronisation Lovable ou par `supabase db push`. Chaque migration est idempotente : on peut la rejouer sans risque.

| # | Fichier | Effet | Point de contrôle après application |
|---|---|---|---|
| 1 | `20261013120000_phase0_security_hardening.sql` | Plus d'écriture client dans les statistiques pub ; trigger de notification d'assignation de tâche ; gel des essais expirés chaque heure (pg_cron) | `select jobname from cron.job;` contient `freeze-expired-trials` |
| 2 | `20261013130000_wilayas_referential.sql` | Table `wilayas` (69), colonne `wilaya_code` sur profils, cliniques et patients | `select count(*) from wilayas;` = 69 |
| 3 | `20261013140000_chargily_payments.sql` | Fournisseur `chargily` (désactivé, mode test) | Ligne `chargily` dans `payment_providers` |
| 4 | `20261013150000_user_devices.sql` | Table `user_devices` (ordinateurs activés du desktop) | Page *Sécurité › Ordinateurs* sans erreur |
| 5 | `20261013160000_public_plans_read.sql` | Lecture des plans par les visiteurs (page `/pricing`) | `/pricing` affiche les plans sans être connecté |
| 6 | `20261013170000_desktop_releases.sql` | Table `desktop_releases`, bucket privé `desktop-releases` | Page `/admin/desktop-releases` sans erreur |
| 7 | `20261014100000_help_center.sql` | Centre d'aide : tables `help_articles` (11 guides en français et en arabe) et `help_tour_progress` | `/aide` liste les guides ; `/admin/aide` sans erreur |
| 8 | `20261014180000_subscription_card_payments.sql` | Colonne `subscription_payment_id` sur `payment_transactions` (abonnement payé par carte) | Paiement d'un plan par carte depuis `/billing` en mode test |
| 9 | `20261014190000_cron_hook_secret.sql` | Fonction `cron_hook_headers()` ; les deux tâches HTTP de pg_cron envoient le secret de Vault | `select command from cron.job;` contient `cron_hook_headers()` |
| 10 | `20261014200000_clinic_ai_switch_scribe_consent.sql` | Interrupteur IA par clinique (`clinics.ai_enabled`, fonction `clinical_ai_allowed`) ; horodatage du consentement au scribe (`scribe_sessions.consent_obtained_at`) | Onglet *IA* dans la gestion de la clinique ; le scribe exige la case de consentement |
| 11 | `20261014210000_law_18_07_my_data.sql` | Loi 18-07 : consentements (`user_consents`, journal `consent_events`), fonctions `consent_withdrawn` et `patient_ai_allowed`, registre des traitements (`processing_register`, 8 entrées à faire valider) | Page `/settings/data` ; `/admin/privacy-register` liste 8 traitements |
| 12 | `20261014220000_communes.sql` | Table `communes` (1 541, générée par `npm run import:communes` depuis `data/communes/`) et colonne `commune_id` sur profils, cliniques et patients | `select count(*) from communes;` = 1541 ; le profil propose les communes de la wilaya choisie |
| 13 | `20261015090000_doctor_slots.sql` | Horaires, absences et motifs des médecins ; table publique `booked_slots` (Realtime) tenue par triggers ; refus des doubles réservations (`SLOT_TAKEN`) ; créneaux retenus pour la liste d'attente | `/medecins` affiche la prochaine disponibilité ; deux réservations du même créneau : la seconde est refusée |
| 14 | `20261015100000_secretary_role.sql` | Rôle secrétaire (`assistant`) : délégation `doctor_assistants`, accès à l'agenda, aux horaires et à la file d'attente, jamais au dossier médical ; fonctions `add_assistant_by_email`, `remove_assistant`, `my_secretariat_links` | Un compte ajouté depuis *Mon secrétariat* voit `/secretariat` et est redirigé hors de `/patients` |
| 15 | `20261015110000_lab_patient_scoping.sql` | Périmètre des laboratoires et administrateurs de clinique : ils ne voient plus que les patients, prélèvements, résultats, factures, paiements et automates de leur labo ou clinique ; fonctions `lab_sample_in_scope`, `oversees_doctor`, `is_lab_or_clinic_staff` | `npm run test:rls` en local ; un compte labo sans prélèvement ne voit aucun patient |
| 16 | `20261015120000_doctor_lab_results.sql` | Le médecin traitant lit les prélèvements et résultats de ses patients (fonction `is_treating_doctor`) ; « Marquer guéri » passe par la fonction `mark_social_post_treated` : un médecin ne peut plus modifier la publication d'un autre | Un médecin voit les résultats de labo de son patient ; « Marquer guéri » fonctionne sur `/social` |
| 17 | `20261015130000_medical_secrecy.sql` | Secret médical : l'administrateur plateforme et l'administrateur de clinique n'ont plus accès aux dossiers ni aux analyses ; le labo ne voit que l'identité des patients de ses prélèvements (vue `lab_patients`) | `npm run test:rls` en local ; un compte admin ne voit aucun dossier |
| 18 | `20261015140000_record_sharing.sql` | Partage de dossier par le médecin traitant (table `patient_record_shares`, fonctions `share_patient_record`, `revoke_patient_record_share`) : lecture seule, révocable, date de fin facultative, tracé dans le journal d'audit ; lecture des fichiers et de l'imagerie partagés | Partager un dossier depuis la fiche patient ; le confrère le voit dans *Dossiers partagés avec moi* ; **fichier réparé le 16 oct. 2026** (un bloc dupliqué rendait la migration inapplicable : `syntax error at or near "not_treating_doctor"`) |
| 19 | `20261015150000_roles_nurse_pharmacist.sql` | Rôles `nurse` et `pharmacist` (seuls dans leur migration) | `select enum_range(null::app_role);` les contient |
| 20 | `20261015150100_prescription_access.sql` | Ordonnance seule pour la réceptionniste et l'infirmière (vue `staff_prescriptions`) ; pharmacien vérifié : ouverture par code, délivrance, historique (`prescription_dispensations`, `my_dispensations`), tout est tracé | Scanner une ordonnance signée depuis `/pharmacy` avec un compte pharmacien vérifié |
| 21 | `20261015150200_prescription_print_header.sql` | L'ordonnance imprimée par l'accueil porte l'en-tête du médecin (`prescription_print_header`) | Imprimer depuis `/ordonnances` |
| 22 | `20261015150300_messaging_start_conversation.sql` | Correctif : démarrer une conversation échouait pour tous (`start_direct_conversation`, `start_clinic_conversation`) ; le refus des messages est respecté | Écrire à un médecin depuis une ordonnance ou depuis la messagerie |
| 23 | `20261015160000_invitations.sql` | Invitations par e-mail : historique (`invitations`), recherche de compte réservée au serveur (`user_id_by_email`). Prévoir `PUBLIC_SITE_URL` et l'URL `/reset-password` dans les redirections autorisées de Supabase Auth | Inviter un pharmacien depuis `/admin/invitations`, puis une infirmière depuis la gestion de la clinique |
| 24 | `20261015170000_templates_vaccination.sql` | Modèles de consultation personnels (`consultation_templates`) ; carnet de vaccination selon le calendrier national (`vaccine_calendar`, `vaccinations`) ; rappels quotidiens à 7 h (`send_vaccination_reminders`, pg_cron). **Le calendrier doit être relu et validé par un médecin avant la mise en ligne** | Ouvrir l'onglet Vaccination d'un dossier et enregistrer une dose ; vérifier la tâche `vaccination-reminders` dans `cron.job` |
| 25 | `20261015180000_notification_preferences.sql` | Préférences de notification par catégorie (`notification_preferences`), filtrées en base par un déclencheur ; les avis de sécurité restent toujours actifs | Couper « Santé » dans `/settings/notifications`, vérifier qu'un résultat n'est plus notifié |
| 26 | `20261016090000_notification_keys.sql` | Notifications dans la langue du lecteur : colonnes `title_key`, `body_key`, `params` sur `notifications` (le texte français reste en repli), index par utilisateur et date | En arabe, demander le paiement d'une téléconsultation : le patient voit la notification en arabe sur `/notifications`, et la cloche affiche le compteur |
| 27 | `20261016100000_notification_keys_sql.sql` | Les notifications créées en SQL (groupes, tâches, secrétariat, partage de dossier, délivrance d'ordonnance, rappels de vaccination) portent leur clé de traduction ; le nom du vaccin est transmis dans les trois langues. **Sécurité** : `notify_user` n'est plus exécutable par les comptes connectés, qui pouvaient jusque-là notifier n'importe qui | En arabe, partager un dossier avec un confrère : sa notification s'affiche en arabe ; `select has_function_privilege('authenticated', 'public.notify_user(uuid,text,text,text,text)', 'execute');` renvoie `false` |
| 28 | `20261016110000_profile_ui_language.sql` | Langue de l'interface enregistrée par l'application (`profiles.ui_language`), utilisée pour les SMS ; sans valeur, les SMS restent en français | Afficher l'application en arabe avec un compte patient, puis signer un résultat de laboratoire pour lui : le SMS est en arabe |
| 29 | `20261016120000_document_letterheads.sql` | En-têtes des documents imprimés : table `document_letterheads` (logo, nom, sous-titre, coordonnées, agrément, textes d'en-tête et de pied de page, couleur parmi quatre) pour l'ordonnance et les documents de laboratoire d'une clinique, et pour le bon de délivrance d'une pharmacie. Écriture réservée au propriétaire ou à l'administrateur de la clinique, ou au pharmacien pour sa pharmacie ; lecture par tout compte connecté (rien de médical) ; fonction `doctor_letterhead` | En tant qu'administrateur de clinique, concevoir l'ordonnance sur `/clinic/documents`, puis imprimer une ordonnance d'un médecin de la clinique : elle porte l'en-tête. La secrétaire ne peut pas modifier l'en-tête. `npm run test:rls` (`documents-and-record-links.sql`) |
| 30 | `20261016130000_patient_record_links.sql` | Partage du dossier par le patient : table `patient_record_links` (empreintes du lien et du code, parties partagées, 90 jours au plus, retrait, blocage après 5 codes erronés). Le patient lit ses liens ; personne d'autre, administrateurs compris ; écritures par le serveur uniquement | En tant que patient, créer un lien sur `/patient/record`, l'ouvrir dans une fenêtre privée avec le code : le dossier s'affiche et le patient reçoit une notification ; après retrait, le lien est refusé |
| 31 | `20261016140000_visit_private_notes.sql` | **Secret médical** : la note confidentielle d'une consultation quitte `visits` pour `visit_private_notes`, lisible et modifiable par son seul auteur. Jusque-là, le patient et les médecins destinataires d'un partage pouvaient la lire par l'API, et l'export « Mes données » la contenait. Les notes existantes sont déplacées ; un déclencheur déplace les nouvelles (web, desktop, scribe inchangés) et une contrainte garde la colonne vide | `select count(*) from visits where confidential_note is not null;` renvoie 0 ; le médecin voit toujours sa note dans l'onglet Consultations ; `npm run test:rls` (`visit-private-notes.sql`) |
| 32 | `20261016150000_mail_accounts.sql` | Messagerie (É9, prototype) : annuaire des boîtes `mail_accounts` (adresse, quota de 1 Go, statut). Chaque compte lit sa ligne ; personne d'autre, administrateurs compris ; écriture par la passerelle seule. **Module désactivé tant que `VITE_MODULE_MAIL` ≠ `on`** : la migration peut passer sans rien activer | `npm run test:rls` (`mail-accounts.sql`) ; avec le serveur local (`npm run mail:start`, `npm run mail:setup`), créer sa boîte depuis `/mail` |
| 33 | `20261016160000_lab_security.sql` | Laboratoire L1 (`docs/LABORATOIRE-PLAN.md`). **Sécurité** : un automate n'est créé ou modifié que par le personnel de son laboratoire (`is_lab_staff_of`), et l'empreinte de sa clé n'est plus lisible par l'API. Un prélèvement ne peut être rattaché qu'au laboratoire de son technicien. Un résultat signé ne peut plus être modifié, supprimé ni complété. Chaque correction exige un motif et garde l'ancienne valeur (`lab_result_history`). Statuts harmonisés : `collected`, `received`, `in_progress`, `analyzed`, `validated`, `rejected` (les anciens sont convertis) | `npm run test:rls` (`lab-security.sql`, 7 vérifications ; déjà passé sur la base jetable `npm run db:scratch -- test lab-security.sql`) ; signer un prélèvement, puis tenter de corriger un résultat : refus « Résultats signés » |
| 34 | `20261016170000_lab_catalog.sql` | Laboratoire L2 et L3. Catalogue d'analyses par laboratoire (`lab_tests` : LOINC, tube, unité, références, valeurs critiques, prix, délai), analyses demandées par échantillon (`lab_sample_tests`, prises dans le catalogue du laboratoire de l'échantillon), codes des automates (`lab_analyzer_tests`, avec facteur de conversion), sens et nature des messages d'automates, `lab_results.test_id`, `lab_samples.received_at`. Le médecin traitant lit les analyses demandées pour son patient | `npm run test:rls` (`lab-catalog.sql`, 5 vérifications ; passées sur la base jetable) ; sur `/lab/tests`, importer le catalogue de base, puis créer un prélèvement avec deux analyses ; sur `/lab/analyzers`, déclarer un automate et envoyer le message d'exemple de `lab-connector/README.md` |
| 35 | `20261016180000_lab_printing.sql` | Laboratoire L5 : imprimantes partagées. Postes d'impression (`lab_print_agents`, clé jamais lisible), imprimantes (`lab_printers`), file des travaux (`lab_print_jobs`, prise atomique `claim_lab_print_jobs` réservée au serveur, annulation et relance par `set_lab_print_job_status`), numéros de tickets d'attente (`next_lab_ticket_number`). Tâche pg_cron `lab-print-jobs` toutes les 5 minutes : remise en file des travaux bloqués, effacement après 7 jours | `npm run test:rls` (`lab-printing.sql`, 5 vérifications ; passées sur la base jetable) ; créer un poste sur `/lab/printers`, mettre sa clé dans `lab-connector/config.json` (`printAgent`), déclarer une imprimante réseau ZPL, cliquer sur « Essai » : l'étiquette sort et le travail passe à « Imprimé » ; vérifier `lab-print-jobs` dans `cron.job` |
| 36 | `20261016190000_lab_blood_groups.sql` | Laboratoire L6 : groupage sanguin. Déterminations (`lab_blood_group_determinations` : ABO, RH1, phénotype RH-KEL1, RAI, technique, seconde lecture en manuel), validation et annulation par le biologiste, cartes (`lab_blood_group_cards`) émises par `issue_blood_group_card` : définitive avec deux déterminations concordantes sur deux prélèvements, provisoire avec une ; discordance bloquante ; révocation tracée. **Règle à confirmer par un biologiste et par le texte algérien** | `npm run test:rls` (`lab-blood-groups.sql`, 6 vérifications ; passées sur la base jetable) ; sur `/lab/blood-groups`, deux déterminations sur deux prélèvements, validation par un compte biologiste, émission, impression de la carte |
| 37 | `20261016200000_lab_validation.sql` | Laboratoire L7 : intervalles par sexe et âge (`lab_test_ranges`), delta check et auto-validation par analyse, validation technique (`technical_validate_results`, annulée par une correction), alertes de valeurs critiques (`lab_critical_alerts`, `record_critical_call`). La signature exige désormais la validation technique de tous les résultats | `npm run test:rls` (`lab-validation.sql`, 3 vérifications ; passées sur la base jetable) ; saisir à la main un potassium au-delà de la valeur critique : le médecin traitant reçoit la notification, le laboratoire note son appel, puis valide techniquement et signe |

`pg_cron` doit être disponible sur le projet Supabase : c'est le cas par défaut sur Supabase hébergé.

## 3. Variables d'environnement serveur

| Variable | Obligatoire | Usage |
|---|---|---|
| `PUBLIC_SITE_URL` | **Oui** | URL publique du site, sans `/` final. Elle sert aux retours de paiement Chargily, aux URL de téléchargement des mises à jour du desktop et aux liens SMS des résultats labo. |
| `PAYMENT_ENCRYPTION_KEY` | **Oui** | Chiffrement des secrets des passerelles de paiement et des agendas. Sans elle, l'enregistrement d'une clé Chargily échoue. Ne jamais la changer sans migrer les secrets. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Oui | Déjà en place (Lovable Cloud) |
| `LOVABLE_API_KEY` | Oui (IA) | Fonctions IA |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Oui (téléconsultation) | Déjà en place |
| `PUBLIC_APP_URL` | Non | Ancienne variable, remplacée par `PUBLIC_SITE_URL` |
| `GOOGLE_CALENDAR_CLIENT_ID`, `MS_GRAPH_CLIENT_ID` | Non | Synchronisation des agendas |
| `CRON_SECRET` | **Oui** | Secret partagé des endpoints cron (`/api/public/hooks/*`). Créer la même valeur dans Supabase Vault : `select vault.create_secret('<valeur>', 'cron_secret');`. Tant que la variable est absente, ces endpoints restent ouverts à tous (un avertissement est journalisé). Ordre conseillé : secret dans Vault, puis variable sur le serveur. Toute autre tâche pg_cron qui appelle ces endpoints (rappels de téléconsultation, expirations, inventaire), si elle a été créée dans le tableau de bord, doit passer `headers := public.cron_hook_headers()`. |
| `SMS_PROVIDER` | Non | Passerelle SMS. Par défaut `log` : les SMS (rappels, PIN des résultats labo, campagnes des cliniques) sont seulement journalisés dans `sms_messages`, avec le statut `simulated`. Une passerelle réelle sera ajoutée dans `src/lib/sms/provider.ts` une fois le contrat signé. |

## 4. Réglages Supabase

- **Storage** : relever la taille maximale des fichiers à au moins **200 Mo** (*Settings › Storage*), sinon l'envoi d'un installeur desktop échoue.
- **Authentification** : vérifier que l'URL du site et les URL de redirection contiennent `PUBLIC_SITE_URL`.

## 5. Configuration dans l'application

1. **Chargily** : *Administration › Paiements › Chargily*.
   - Saisir les clés **de test**, puis activer.
   - Déclarer dans le tableau de bord Chargily le webhook `{PUBLIC_SITE_URL}/api/public/payments/chargily/webhook`.
   - Passer en mode production seulement après un paiement réel réussi.
2. **Plans** : *Administration › Plans & abonnements*. Vérifier les prix en DA et l'ordre d'affichage sur `/pricing`.
   - Avec Chargily activé, l'utilisateur paie son plan par carte depuis `/billing` : le webhook valide le paiement et prolonge l'abonnement, sans action de l'équipe. Le virement et le paiement sur place restent validés à la main.

## 6. Recette par rôle

Créer un compte de test par rôle : `patient`, `doctor`, `clinic_admin`, `assistant`, `lab_technician`, `lab_biologist`, `supplier`, `platform_admin`. Pour chacun, vérifier :

| Contrôle | Attendu |
|---|---|
| Connexion puis page d'accueil | L'espace correspond au rôle et le menu latéral n'affiche que les entrées autorisées |
| Chaque entrée du menu | Aucune page blanche, aucune impasse, retour possible |
| Mode sombre | Lisible partout : pas de texte clair sur fond clair |
| Arabe (RTL) | Mise en page inversée, icônes de direction correctes |
| Profil | Sélecteur des 69 wilayas, enregistrement correct |
| Sécurité | Activation de la double authentification ; liste des ordinateurs |

Parcours spécifiques :
- **Patient** : prendre un RDV de téléconsultation, puis payer par Chargily en mode test. La transaction et la téléconsultation passent à « payé ».
- **Médecin** : dossier patient, ordonnance, file d'attente.
- **Admin** : `/admin/kpi` en DA, `/admin/desktop-releases`.
- **Visiteur** : `/pricing` sans être connecté.
- **Identité visuelle (É8)** : ouvrir `/design` et valider la piste « Andalousie moderne » à l'œil (clair et sombre, arabe et français) ; vérifier le nouveau logo et l'icône de l'application installée (PWA), ainsi que les pages connectées, qui héritent des nouvelles couleurs sans avoir été vues en session cloud.
- **E-mails (É8)** : en local, `npm run db:start` applique `supabase/templates/` (voir Mailpit, http://127.0.0.1:54324). Sur le projet hébergé, coller chaque fichier et son objet (`supabase/config.toml`) dans Authentication → Email Templates.
- **Parcours par rôle (É7)** : `npm run db:start`, `npm run db:seed`, `npm run dev:local`, puis `npm run test:e2e` (ajouter `A11Y=1` pour l'audit d'accessibilité des pages connectées). Le script supprime et recrée le facteur TOTP des comptes de test : refaire ensuite l'enrôlement dans l'application si l'on se connecte à la main avec ces comptes.
- **Accessibilité (É7)** : `npm i --no-save axe-core`, serveur lancé, puis `npm run test:a11y` doit afficher « Aucune violation ». Vérifier à l'œil que le bleu principal, plus foncé depuis l'audit, convient à la marque.
- **PWA hors ligne (É7)**, sur le build de production (`npx vite build` puis `npx vite preview`), le service worker n'étant pas actif en développement : en médecin, ouvrir deux dossiers, couper le réseau (DevTools → Network → Offline), recharger. Les dossiers restent lisibles et une page jamais visitée affiche `/offline.html`. Dans DevTools → Application → IndexedDB `medilink-vault`, le cache doit être illisible (chiffré). Se déconnecter : la base `medilink-vault` est vide, la clé `medilink-query-cache` n'existe plus dans le localStorage, et le cache `medilink-pages-v1` a disparu.

## 7. MediLink Desktop

Voir [desktop/README.md](../desktop/README.md) :
1. acheter le certificat de signature de code ;
2. `npm run release` génère l'installeur et le publie en bêta ;
3. installer sur un poste de test, puis activer et déverrouiller hors ligne ;
4. publier une version supérieure et vérifier la mise à jour au démarrage ;
5. passer en stable depuis `/admin/desktop-releases`.

## 8. Retour arrière

- **Code** : revenir au commit précédent de `main`. Les migrations ne font qu'ajouter, donc l'ancien code reste compatible.
- **Paiements** : désactiver Chargily dans l'admin. Les nouveaux paiements sont alors refusés avec le message « Cette méthode de paiement n'est pas encore activée ». Les boutons restent affichés.
- **Desktop** : suspendre la version dans `/admin/desktop-releases`.
