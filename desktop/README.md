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

   | Rôle | Données hors ligne |
   |---|---|
   | Médecin / clinique | Patients, rendez-vous, consultations, ordonnances, antécédents, téléconsultations, factures, stock |
   | Laboratoire | Échantillons, résultats |
   | Fournisseur | Produits, commandes |
   | Patient | Rendez-vous, ordonnances, résultats, notifications |

   Les médecins peuvent créer des patients et des rendez-vous hors ligne. Ces créations sont envoyées au retour du réseau.
4. **Sécurité** :
   - données chiffrées en AES-256-GCM sur le disque ;
   - verrouillage automatique après 15 minutes d'inactivité ;
   - révocation à distance depuis la plateforme web (*Sécurité › Ordinateurs*), qui efface la base locale à la reconnexion suivante.

## Développement

```sh
cd desktop
npm install          # télécharge aussi Electron (~100 Mo)
npm start            # génère config.json depuis ../.env puis lance l'application
npm test             # tests du cœur (coffre, base locale, session, synchronisation)
```

`config.json` est généré depuis `../.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). On peut aussi utiliser `MEDILINK_SUPABASE_URL`, `MEDILINK_SUPABASE_ANON_KEY` et `MEDILINK_WEB_URL` (URL de la plateforme en ligne). Seules des valeurs publiques sont embarquées.

> Derrière un proxy d'entreprise inaccessible, lancer npm avec un fichier de configuration sans proxy : `npm install --userconfig chemin/vers/npmrc-sans-proxy`.

## Générer l'installeur

```sh
npm run dist:win     # dist/MediLink-Setup-1.0.0.exe (NSIS : choix du dossier, raccourcis, désinstalleur)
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
renderer/            interface locale (FR / AR, clair / sombre)
test/                tests Node (faux Supabase en mémoire + vraie base PGlite)
```
