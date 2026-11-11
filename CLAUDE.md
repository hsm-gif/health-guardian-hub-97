# MediLink — instructions pour Claude (poste local et sessions cloud)

Plateforme de santé algérienne (TanStack Start, React, Vite, Supabase). Le porteur du projet écrit en français ; répondre en français.

## Où en est le travail

- Branche de travail : `feat/roadmap-phases-0-2-desktop`. Ne pas travailler sur `main`, ne pas ouvrir de PR sans demande. `main` a été mis au niveau de la branche le 7 nov. 2026 (20fc87c), puis le 11 nov. (2358f10, renforcement), à chaque fois sur demande du porteur (base hébergée de test seulement) ; Lovable reprend `main` et peut appliquer les migrations sur la base hébergée : ne fusionner à nouveau dans `main` que sur demande explicite.
- Dernière passe : `docs/PLAN-RENFORCEMENT.md` (11 nov. 2026, R1 à R13 faits : vues en lecture seule pour l'API, en-têtes de sécurité `src/lib/security-headers.ts`, limites des points d'entrée publics et de la prise de rendez-vous, desktop `desktop/src/core/guard.js`, coffre, session, synchronisation par pages ; migrations 59 à 61 ; suite N1 à N8, dont la double authentification appliquée par la base). Application mobile : `docs/PLAN-MOBILE.md` (M0 à M5, rien de commencé). Toute nouvelle vue : `REVOKE INSERT, UPDATE, DELETE` pour `anon` et `authenticated` dans sa migration (`tests/rls/views-read-only.sql` le vérifie). Le navigateur lit le nom d'un autre compte dans la vue `public_profiles`, jamais dans `profiles` (un test l'interdit).
- Plan précédent : `docs/PLAN-PERFECTIONNEMENT.md` (analyse du 6 nov. 2026, phases P1 à P6, ligne « Avancement » en tête). **P1 sécurité faite** (migrations 42 à 45, `test:rls` 110/110) ; **P2 faite** : étapes 0 (écrans en erreur, `test:e2e` passe pour six comptes), 1 (`throw new Response`) 2 (fins de ligne LF, `.gitattributes`) et 3 (intégration continue `.github/workflows/ci.yml` : Prettier sur tout le dépôt, `tsc`, ESLint, tests, build, 12 tests RLS autonomes sur PostgreSQL jetable) faites ; étape 4 faite (job `e2e` : Supabase local dans Docker, tous les tests RLS, `test:e2e`, `db:types`/`db:schema --check`) ; P3 à P5 faites ; P6 : modules non médicaux désactivables (`VITE_FEATURE_<DOMAINE>=off`, `FEATURES` de `src/modules/registry.ts`), questions au juriste (`docs/REVUE-JURIDIQUE.md`), accessibilité (tout bouton-icône et toute liste déroulante a un nom : `tests/unit/a11y-names.test.mjs`). Résultat de l'intégration continue : `git fetch origin ci-logs/<job> && git show FETCH_HEAD:run.txt`. Tout le dépôt est formaté : `npx prettier --check .` doit passer. Fonctions serveur : lever des `Error("err_…")` à clé traduite (afficher avec `errorText(e, t)`), jamais une `Response` (elle arrive au navigateur comme un succès ; un test l’interdit). Ne pas ranger de `Map` ni de `Set` dans le cache de React Query (enregistré en JSON). Tests navigateur sur ce poste : Edge (`CHROMIUM_PATH`) et `E2E_ACCOUNTS=docteur,secretaire,patient,biologiste,infirmiere,pharmacien` pour ne pas réinitialiser la double authentification de admin@ et labo@.
- Plan et avancement : `docs/PLAN-FINALISATION.md` (ligne « Avancement » en tête, section « Décisions du porteur du projet »). Mettre la ligne à jour à chaque étape terminée.
- Migrations et vérifications de mise en production : `docs/MISE-EN-PRODUCTION.md` (une ligne par migration).
- Ordre restant : É7 terminé côté code (`npm run test:e2e` **à lancer une première fois en local**). É8 terminé : piste « Andalousie moderne » appliquée par les tokens (`src/styles.css`, `src/lib/design-tracks.ts`, page `/design`, motifs `src/components/brand/andalus/`), badge doré, ordonnance, e-mails, frise du patient (`src/components/patients/PatientTimeline.tsx`). É10 terminé : carte de l'Algérie sur l'accueil faite (`src/components/landing/AlgeriaCareMap.tsx`) ; traduction de l'interface faite (`npm run test:unit` refuse tout texte en dur : `node scripts/find-hardcoded-text.mjs` le localise) ; notifications traduites (`sendNotification` de `src/lib/notify.server.ts`, jamais d'insertion directe ; notifications SQL et SMS traduits : SMS dans `src/i18n/sms.ts`, langue `profiles.ui_language`) ; titres d'onglet traduits (`src/lib/page-titles.ts`) ; contenu par public fait (`/comment-ca-marche`, FAQ en trois langues, `src/i18n/guide.ts`) ; langue active seule chargée, faite (paquets `virtual:i18n-pack/<langue>`, entrée commune 283 ko au 7 nov. 2026, budget 300 ko vérifié par l'intégration continue ; ne pas mettre de `zod` dans les options de route (`validateSearch`) ni de schéma `zod` au niveau du module dans un fichier importé par une route : il partirait dans l'entrée commune) ; documents imprimables en HTML (`src/lib/print-document.ts`, plus de jsPDF : pas de glyphes arabes)) ; dossier du patient (`/patient/record`, partage `/dossier/<lien>`, `src/lib/patient-record.ts`) et en-têtes des documents imprimés (`document_letterheads`, `/clinic/documents`, `/lab/documents`, `/pharmacy/documents`) faits. É9 fait (prototype) : registre `src/modules/registry.ts` (le cœur n'importe jamais un module), contrat `src/modules/mail/contract/mail-v1.openapi.json`, passerelle `src/modules/mail/gateway/`, webmail `/mail` ; module désactivé tant que `VITE_MODULE_MAIL` ≠ `on` ; serveur local `npm run mail:start` puis `npm run mail:setup` (`docs/MESSAGERIE-PROTOTYPE.md`). Laboratoire : plan `docs/LABORATOIRE-PLAN.md` (L1 à L6 faits : sécurité, catalogue `/lab/tests`, protocoles `src/lib/lab/`, automates `/lab/analyzers`, connecteur `lab-connector/` testé par `npm run test:connector`, imprimantes partagées `/lab/printers`, carte de groupage `/lab/blood-groups`, validation L7 (`src/lib/lab/validation.ts`, `evaluate.ts`), contrôle qualité L8 `/lab/qc` (`src/lib/lab/qc.ts`), microbiologie et sous-traitance L9 (`/lab/microbiology`, `/lab/referrals`, `src/lib/lab/micro.ts`), gestion L10 (`/lab/reagents`, `/lab/indicators`, facturation d'un échantillon), catalogue complet L11 (276 paramètres en 20 familles, 26 bilans : `src/lib/lab/catalog-defaults.ts`, `catalog-import.ts`) ; plan labo terminé côté code ; migrations 33 à 41 et tests RLS `lab-*.sql` à rejouer en local). Plan terminé côté code : restent les vérifications locales (`docs/MISE-EN-PRODUCTION.md`, migrations 26 à 32, `npm run test:rls`, `npm run test:e2e`, premier lancement de Stalwart).
- Design : ornement en couche légère, uniquement dans les zones de marque, jamais derrière des données médicales ou des formulaires ; toute nouvelle couleur passe par un token et par `tests/unit/design-tokens.test.mjs` (4,5:1). Tests navigateur : attendre `document.documentElement.dataset.i18nReady` (le rendu serveur est en arabe).

## Règles à ne jamais enfreindre

- **Secret médical** : l'administrateur n'a aucun accès aux dossiers ; seuls le médecin traitant et les médecins avec qui il partage le dossier le voient. Pharmacien, infirmière et accueil ne voient que l'ordonnance. Le labo ne voit que ses analyses et l'identité du patient. Toute nouvelle table médicale : RLS + test dans `tests/rls/`.
- **Pas de production** : ne jamais déployer, ne jamais toucher la base Supabase hébergée, ne jamais lancer de migration ailleurs qu'en local.
- **Pas de secrets** dans le dépôt : la clé de service va uniquement dans `.env.local` (non suivi), jamais dans `.env`.
- Contenu médical (calendrier vaccinal, modèles) : sourcé, cité, signalé « à valider par un médecin ».

## Conventions

- Traductions : modules `src/i18n/*.ts` (fr, ar, en) enregistrés dans `src/i18n/index.ts` ; aucune chaîne en dur ; une clé n'est définie que dans un module. `npm run test:unit` vérifie les clés. Le navigateur reçoit un paquet par langue (`scripts/vite-i18n-packs.mjs`) : ne pas importer `src/i18n` depuis le code de l'application, passer par `useI18n()`.
- Types Supabase : `src/integrations/supabase/types.ts` est **généré** depuis la base locale : `npm run db:migrate` puis `npm run db:types` et `npm run db:schema` (instantané `supabase/schema.sql` ; `-- --check` pour vérifier l'un ou l'autre). Ne plus l'éditer à la main ; en session cloud (sans base), l'éditer exceptionnellement et le signaler « à régénérer en local » dans le commit.
- Nouvelle valeur d'enum : migration séparée. `is_clinic_member` : passer le 3e argument `'staff'`.
- Commits en français, se terminant par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, puis `git push`.
- Fichiers contenant des antislashs : les écrire avec l'outil Write, pas avec un heredoc shell.

## Vérifications avant chaque commit

```
npx prettier --write <fichiers modifiés>
npx vite build
NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .
npx eslint --rule 'prettier/prettier: off' <fichiers modifiés>
npm run test:unit
cd desktop && npm test              # si desktop/ a changé
npm run test:connector              # si lab-connector/ a changé
```

Données de démonstration (base locale seulement) : `npm run db:seed:demo` après `db:seed` (10 comptes par type `demo-<type>-NN@medilink.test`, réseau social, conversations, articles ; compte administrateur du porteur `porteur@medilink.test`) ; relançable sans doublon.

`npm run test:rls` (sécurité de la base) et `npm run test:e2e` (parcours par rôle) exigent Docker et la base locale (`npm run db:start`, `db:migrate`, `db:seed`) : ils ne tournent que sur le poste du porteur. **En session cloud**, écrire les tests RLS mais les signaler « à exécuter en local » dans le message de commit et dans le résumé. Les tests RLS autonomes (qui créent leurs comptes, comme `lab-security.sql`) passent aussi sans Docker : `npm run db:scratch -- test <fichiers>` rejoue toutes les migrations sur un PostgreSQL jetable du conteneur.

## Session cloud

- Le hook `.claude/settings.json` installe les dépendances au démarrage d'une session distante.
- Pas de Docker ni de base locale : se limiter au code, aux tests unitaires, au build et au typage.
- Terminer chaque session par un commit poussé sur la branche, pour reprise sur l'un ou l'autre poste.
