# MediLink Desktop

Application de bureau MediLink : base de données locale **chiffrée**, utilisation **hors ligne** et connexion au compte en ligne après **vérification de l'appareil**. Étude et choix d'architecture : [docs/ETUDE-APPLICATION-LOCALE.md](../docs/ETUDE-APPLICATION-LOCALE.md).

## Fonctionnement

1. **Premier lancement (Internet requis)** : l'utilisateur se connecte avec son compte MediLink.
   - La double authentification TOTP est exigée pour les professionnels.
   - L'ordinateur est enregistré dans `user_devices`.
   - Une base PGlite chiffrée est créée dans `%APPDATA%/MediLink/medilink-db`.
2. **Lancements suivants** : le mot de passe déverrouille le coffre local, même sans réseau.
   - Si le réseau est disponible, la session en ligne est rafraîchie, l'appareil est revérifié et les données sont synchronisées.
   - Sans aucune connexion pendant plus de 30 jours, une vérification en ligne est exigée.
3. **Données hors ligne selon le rôle** :

   | Rôle               | Données hors ligne                                                                                 |
   | ------------------ | -------------------------------------------------------------------------------------------------- |
   | Médecin / clinique | Patients, rendez-vous, consultations, ordonnances, antécédents, téléconsultations, factures, stock |
   | Laboratoire        | Échantillons, résultats                                                                            |
   | Fournisseur        | Produits, commandes                                                                                |
   | Patient            | Rendez-vous, ordonnances, résultats, notifications                                                 |

   Saisie hors ligne, envoyée au retour du réseau :
   - **médecin** : nouveaux patients, rendez-vous, consultations et ordonnances (non signées : la signature et le QR code se font en ligne) ; modification des patients et des rendez-vous ;
   - **laboratoire** : saisie des résultats, mise à jour du statut des échantillons.

   **Conflits** : une modification hors ligne garde la version du serveur sur laquelle elle a été faite (`updated_at`). Si la fiche a été modifiée en ligne entre-temps, rien n'est écrasé : un bandeau « conflit(s) à résoudre » montre les deux versions côte à côte, et l'utilisateur garde la sienne ou celle du serveur. Plusieurs modifications d'une même fiche hors ligne sont regroupées en un seul envoi.

4. **Sécurité** :
   - données chiffrées en AES-256-GCM sur le disque ;
   - verrouillage automatique après 15 minutes d'inactivité ;
   - révocation à distance depuis la plateforme web (_Sécurité › Ordinateurs_), qui efface la base locale à la reconnexion suivante ;
   - mot de passe local : délai croissant après 5 erreurs, vérification en ligne obligatoire après 10 (les données restent chiffrées) ;
   - session fermée en ligne (mot de passe modifié, compte désactivé) ou horloge reculée : l'usage hors ligne s'arrête jusqu'à une nouvelle identification en ligne, sans rien effacer ;
   - caméra, micro et notifications réservés aux pages de la plateforme ; seuls les liens `https:`, `mailto:` et `tel:` sortent vers le système (`src/core/guard.js`).
5. **Synchronisation** : les tables sont lues par pages de 1 000 lignes ; une fois par jour, chaque table est relue en entier et ce que le serveur ne montre plus (fiche supprimée, partage retiré) quitte le poste.

## Aide

- Le bouton **Aide** (écran de connexion et barre latérale) affiche l'essentiel hors ligne : activation, déverrouillage, synchronisation, sécurité, mises à jour.
- Il ouvre aussi le centre d'aide en ligne : `/aide?source=desktop&version=x.y.z`, avec les guides du poste de travail en premier.
- Le bandeau de mise à jour propose **Nouveautés** : `/aide/nouveautes?version=x.y.z`.

## Mises à jour automatiques

L'application installée interroge le serveur de mises à jour de la plateforme **à chaque démarrage, puis toutes les 6 heures** :
`{MEDILINK_WEB_URL}/api/public/desktop/update/{canal}/{plateforme}/latest.yml`.

- La nouvelle version est téléchargée en arrière-plan, de façon différentielle quand le block map est publié.
- Un bandeau propose de redémarrer. Sinon, la mise à jour s'installe à la fermeture suivante.
- Une version **obligatoire** (version installée inférieure à la « version minimale » de la release) ne peut pas être repoussée.
- electron-updater vérifie l'empreinte SHA-512 du fichier téléchargé. Sur un build signé, il vérifie aussi que la signature Authenticode correspond à l'éditeur de l'application installée.
- La base locale chiffrée n'est jamais touchée : elle est fermée proprement avant l'installation.
- Le canal est fixé à la génération de l'installeur : `MEDILINK_UPDATE_CHANNEL=beta npm run dist:win` produit un poste bêta. Par défaut, le canal est `stable`.

Le bloc `build.publish` de `package.json` sert uniquement à faire écrire `app-update.yml` par electron-builder (vérification de l'éditeur, cache des téléchargements). L'URL réelle est fixée au démarrage depuis `config.json`.

### Publier une version

1. Incrémenter `version` dans `desktop/package.json`.
2. Au choix :
   - **Script** (poste de build ou CI) :
     ```sh
     SUPABASE_SERVICE_ROLE_KEY=... CSC_LINK=cert.pfx CSC_KEY_PASSWORD=...        npm run release -- --notes-fr "Corrections" --notes-ar "إصلاحات"
     ```
     Le script génère l'installeur, l'envoie dans le bucket privé `desktop-releases` et crée la release en **bêta**. Il refuse un build Windows non signé, sauf avec `--allow-unsigned` (bêta interne).
   - **Interface** : _Administration › MediLink Desktop › Publier une version_, puis envoi de l'installeur et de son `.blockmap`. L'empreinte SHA-512 est calculée dans le navigateur.
3. Tester sur les postes bêta, puis cliquer sur **Passer en stable** dans `/admin/desktop-releases`. Le **déploiement progressif** (pourcentage de postes) se règle sur la même page.
4. En cas de problème, cliquer sur **Suspendre**. La version n'est plus proposée au bout d'une minute environ.
   - Les postes qui ne l'ont pas encore installée ne la reçoivent plus.
   - Ceux qui l'ont déjà installée la gardent : il n'y a pas de retour en arrière automatique. Il faut publier une version corrective plus récente, en la marquant obligatoire si besoin.

Prérequis côté plateforme :

- appliquer la migration `supabase/migrations/20261013170000_desktop_releases.sql` ;
- autoriser des fichiers d'au moins 200 Mo dans les réglages Storage du projet Supabase ;
- définir `PUBLIC_SITE_URL`, qui sert à construire les URL de téléchargement.

## Développement

```sh
cd desktop
npm install          # télécharge aussi Electron (~100 Mo)
npm start            # génère config.json depuis ../.env puis lance l'application
npm test             # tests du cœur (coffre, base locale, session, synchronisation, mises à jour)
```

`config.json` est généré depuis `../.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). On peut aussi utiliser `MEDILINK_SUPABASE_URL`, `MEDILINK_SUPABASE_ANON_KEY` et `MEDILINK_WEB_URL` (URL de la plateforme en ligne). Seules des valeurs publiques sont embarquées.

> Derrière un proxy d'entreprise inaccessible, lancer npm avec un fichier de configuration sans proxy : `npm install --userconfig chemin/vers/npmrc-sans-proxy`.

## Générer l'installeur

```sh
npm run dist:win     # dist/MediLink-Setup-1.0.0.exe + .blockmap (NSIS : choix du dossier, raccourcis, désinstalleur)
npm run dist:mac     # à lancer sur macOS
npm run dist:linux   # AppImage
```

Avant toute diffusion publique :

- signer l'installeur (certificat Authenticode), sinon Windows SmartScreen affiche un avertissement ;
- appliquer la migration `supabase/migrations/20261013150000_user_devices.sql`.

## Structure

```
src/main.js          processus principal (fenêtres, IPC, synchronisation périodique)
src/preload.js       API exposée à l'interface (liste blanche)
src/core/vault.js    coffre chiffré (scrypt + AES-256-GCM)
src/core/store.js    base locale PGlite (records chiffrés, outbox, état de sync)
src/core/session.js  activation vérifiée, déverrouillage hors ligne, révocation
src/core/sync.js     jeux de données par rôle, téléchargement / envoi
src/core/updater.js  mises à jour automatiques (electron-updater, canal, version obligatoire)
src/core/guard.js    règles de la coque : liens externes, permissions, appels à l'interface
scripts/release.mjs  génération + publication d'une release sur le serveur de mises à jour
renderer/            interface locale (FR / AR, clair / sombre)
test/                tests Node (faux Supabase en mémoire + vraie base PGlite)
```

## Poste d'impression du laboratoire

L'application peut imprimer pour tout le laboratoire sur les imprimantes installées sur cet ordinateur : imprimante de cartes pour les cartes de groupage, imprimante A4 ou A5, imprimante d'étiquettes par son pilote. Elle peut aussi atteindre les imprimantes réseau ZPL ou ESC/POS.

1. Dans MediLink, menu **Laboratoire › Imprimantes**, onglet « Postes d'impression », créez le poste et copiez sa clé (`lpa_…`).
2. Déclarez les imprimantes avec le raccordement « Imprimante installée sur le poste ». Le nom est celui de l'imprimante dans Windows ; il est affiché dans la fenêtre du poste.
3. Dans l'application, ouvrez **Poste d'impression**, puis collez la clé.

La clé est chiffrée par le système d'exploitation (`safeStorage`). Les travaux sont imprimés sans boîte de dialogue, et chaque résultat (imprimé ou échec) est renvoyé à MediLink.
