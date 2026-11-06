# Étude — MediLink installable en local (« MediLink Desktop »)

> Version 1.0 — 13 octobre 2026. Une première version fonctionnelle est livrée dans [`desktop/`](../desktop/README.md).

## 1. Besoin

Permettre à chaque type d'utilisateur (médecin, admin de clinique, laboratoire, fournisseur, patient, admin plateforme) :

1. **d'installer** MediLink sur son poste avec un installeur classique (Windows `.exe`, puis macOS et Linux) ;
2. **d'utiliser son compte et ses options en local**, y compris sans Internet, grâce à une **base de données locale** créée par l'installation ;
3. **de s'authentifier à son compte en ligne depuis l'application locale**, après une **vérification**. Une fois l'appareil vérifié, la connexion hors ligne est possible.

## 2. Pourquoi c'est pertinent en Algérie

| Constat terrain                                                              | Apport du mode local                                                                          |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Connexion Internet instable selon les wilayas (zones rurales, Sud, coupures) | Le cabinet continue de consulter dossiers, agenda et ordonnances sans réseau                  |
| Cabinets et laboratoires habitués aux logiciels installés localement         | Adoption facilitée : on retrouve une « application sur le bureau »                            |
| Exigence de maîtrise des données de santé (loi 18-07)                        | Les données consultées restent chiffrées sur le poste ; transfert limité au strict nécessaire |
| Postes partagés (secrétariat, salle de soins)                                | Déverrouillage par mot de passe local, verrouillage automatique, effacement à distance        |

## 3. Options étudiées

| Critère                                                   | A. PWA (service worker)                          | **B. Electron + base locale (retenu)**                           | C. Tauri (Rust) + SQLite    |
| --------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- | --------------------------- |
| Installeur `.exe` / `.dmg`                                | ✗ (installation via le navigateur)               | ✅ electron-builder (NSIS, DMG, AppImage)                        | ✅                          |
| Base de données locale robuste                            | IndexedDB (limitée, purgeable par le navigateur) | ✅ PGlite (PostgreSQL embarqué, même dialecte que Supabase)      | ✅ SQLite                   |
| Chiffrement des données au repos                          | Difficile                                        | ✅ AES-256-GCM + coffre Windows DPAPI / Keychain (`safeStorage`) | ✅                          |
| Réutilisation de la stack (TypeScript, Node, supabase-js) | ✅                                               | ✅                                                               | Partielle (Rust côté natif) |
| Compilation native sur le poste de build                  | Non                                              | **Non** (PGlite est en WebAssembly)                              | Oui (toolchain Rust)        |
| Taille de l'installeur                                    | ~0                                               | ~90 Mo                                                           | ~10 Mo                      |

**Décision : option B.** C'est la plus rapide à industrialiser avec l'équipe et la stack actuelles, sans dépendance native à compiler. La PWA (phase 5 de la roadmap) reste complémentaire pour le mobile. Tauri pourra être réévalué si la taille de l'installeur devient un frein.

## 4. Architecture

```
┌──────────────────────────── MediLink Desktop (Electron) ─────────────────────────────┐
│  Fenêtre « Espace local » (HTML/JS, sans accès Node)  ◄─ IPC sécurisé (preload) ─►     │
│                                                                                       │
│  Processus principal (Node)                                                           │
│   ├─ auth.js   : connexion Supabase en ligne + double authentification (TOTP),         │
│   │              activation de l'appareil, déverrouillage hors ligne                   │
│   ├─ vault.js  : clé de données AES-256-GCM, protégée par scrypt(mot de passe)         │
│   │              et par safeStorage (DPAPI / Keychain)                                 │
│   ├─ store.js  : base locale PGlite (dossier utilisateur) — enregistrements chiffrés,  │
│   │              file d'envoi (outbox), état de synchronisation                        │
│   └─ sync.js   : téléchargement des données du rôle (respecte les règles d'accès en    │
│                  base de Supabase), envoi de l'outbox au retour du réseau             │
│                                                                                       │
│  Fenêtre « Plateforme en ligne » : la plateforme web complète, quand Internet est là   │
└───────────────────────────────────────────────────────────────────────────────────────┘
                    │ HTTPS (JWT de l'utilisateur, règles d'accès en base)
                    ▼
            Supabase (auth, base Postgres, table user_devices)
```

### 4.1 Base de données locale

- **Moteur** : PGlite (PostgreSQL compilé en WebAssembly), stocké dans `%APPDATA%/MediLink/medilink-db`. L'installation crée la base au premier lancement.
- **Tables** :
  - `device` : identité de l'appareil, utilisateur, rôles, clé de données chiffrée, empreinte du mot de passe hors ligne, date de la dernière vérification en ligne ;
  - `records(tbl, id, updated_at, payload)` : chaque ligne synchronisée, avec un `payload` **chiffré** AES-256-GCM ;
  - `outbox` : créations et modifications faites hors ligne, en attente d'envoi ;
  - `sync_state` : dernier horodatage synchronisé par table.
- **Pourquoi chiffrer le contenu** : PGlite ne chiffre pas ses fichiers. Les données médicales ne sont donc jamais écrites en clair sur le disque. Elles ne sont déchiffrées qu'en mémoire, une fois la session déverrouillée.

### 4.2 Données disponibles hors ligne, par rôle

| Rôle                    | Tables synchronisées (lecture)                                                                                                                         | Écriture hors ligne                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Médecin, admin clinique | `patients`, `appointments`, `visits`, `prescriptions`, `medical_history`, `teleconsultations`, `invoices` (+ `clinic_inventory` pour l'admin clinique) | Nouveau patient, nouveau rendez-vous |
| Laboratoire             | `lab_samples`, `lab_results`                                                                                                                           | — (v2 : saisie de résultats)         |
| Fournisseur             | `supplier_products`, `supplier_orders`                                                                                                                 | —                                    |
| Patient                 | `appointments`, `prescriptions`, `lab_results`, `notifications`                                                                                        | —                                    |
| Admin plateforme        | Pas de données hors ligne : l'administration reste en ligne                                                                                            | —                                    |

Le périmètre de chaque table est celui que les **règles d'accès Supabase (RLS)** accordent déjà à l'utilisateur. Le poste ne reçoit jamais plus que ce que le web afficherait.

### 4.3 Authentification et vérification

1. **Activation de l'appareil** (en ligne, une seule fois) :
   - e-mail et mot de passe vérifiés par Supabase ;
   - double authentification TOTP pour les pros (déjà obligatoire sur la plateforme) ;
   - l'appareil est enregistré dans `user_devices`, visible et révocable par l'utilisateur.
2. **Création du coffre local** :
   - une clé de données aléatoire est générée ;
   - elle est protégée par une dérivation scrypt du mot de passe, et en plus par `safeStorage` (DPAPI Windows) ;
   - le jeton de rafraîchissement Supabase est stocké chiffré.
3. **Connexion hors ligne** : le mot de passe déverrouille le coffre local sans réseau.
4. **Reconnexion au compte en ligne** :
   - au lancement avec réseau, la session est rafraîchie ;
   - l'appareil est revérifié (un appareil révoqué est **effacé**) ;
   - les données sont synchronisées.
5. **Durée de validité hors ligne** : 30 jours par défaut. Au-delà, une vérification en ligne est exigée.
6. **Verrouillage** : manuel ou après inactivité (15 min). Le coffre est alors effacé de la mémoire.

### 4.4 Synchronisation

- **Téléchargement** :
  - incrémental via `updated_at` quand la colonne existe ;
  - sinon, rafraîchissement complet de la table (limité à 5 000 lignes par table).
- **Envoi** :
  - l'outbox est rejouée dans l'ordre ;
  - les identifiants sont générés côté poste (UUID), ce qui rend un nouvel envoi sans effet (idempotent) ;
  - en cas de refus (règle d'accès, validation), l'élément est marqué en erreur et affiché à l'utilisateur.
- **Conflits** : « le dernier écrit gagne » pour la v1. La v2 détectera les conflits via `updated_at` et proposera une fusion.

## 5. Sécurité et conformité

- Données au repos chiffrées (AES-256-GCM). Clé protégée par scrypt (N = 2^15) et par le coffre du système d'exploitation.
- Interface isolée : `contextIsolation`, `sandbox`, aucun accès Node dans le rendu, liste blanche de canaux IPC, politique CSP stricte.
- Navigation externe bloquée ; seule l'URL de la plateforme est ouverte dans la fenêtre en ligne.
- Effacement à distance via `user_devices.revoked_at`.
- **Loi 18-07** : à mentionner dans le registre des traitements comme un nouveau support de traitement (poste local). Information des utilisateurs dans les CGU.
- **À prévoir avant diffusion** :
  - signature de code de l'installeur (certificat Authenticode), pour éviter l'alerte SmartScreen ;
  - audit de sécurité.

## 6. Installeur

| Plateforme    | Format                                                                                                      | Commande                                 |
| ------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Windows 10/11 | `MediLink-Setup-<version>.exe` (NSIS : choix du dossier, raccourcis bureau et menu Démarrer, désinstalleur) | `npm run dist:win`                       |
| macOS         | `.dmg`                                                                                                      | `npm run dist:mac` (à lancer sur un Mac) |
| Linux         | `.AppImage`                                                                                                 | `npm run dist:linux`                     |

La désinstallation conserve la base locale par défaut. Elle peut être effacée depuis l'application (« Effacer les données locales »).

## 7. Plan de réalisation

| Étape | Contenu                                                                                                                                    | État                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| D1    | Squelette Electron, coffre chiffré, base PGlite, activation et déverrouillage hors ligne, synchronisation en lecture par rôle, écran local | ✅ Livré (`desktop/`)  |
| D2    | Outbox : création de patients et de rendez-vous hors ligne, envoi au retour du réseau                                                      | ✅ Livré               |
| D3    | Table `user_devices` (enregistrement, révocation, effacement à distance)                                                                   | ✅ Migration livrée    |
| D4    | Installeur Windows NSIS                                                                                                                    | ✅ Configuré et généré |
| D5    | Saisie de résultats labo hors ligne, ordonnances hors ligne (avec QR de vérification généré au retour en ligne)                            | 🔲                     |
| D6    | Mises à jour automatiques (electron-updater), signature de code                                                                            | 🔲                     |
| D7    | Détection et résolution de conflits, journal d'audit local                                                                                 | 🔲                     |
| D8    | Page « Mes appareils » dans la plateforme web                                                                                              | 🔲                     |
