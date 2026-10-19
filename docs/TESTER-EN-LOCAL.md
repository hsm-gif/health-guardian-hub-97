# Tester en local la dernière version développée en session cloud

Ce guide s'applique à votre poste (Windows, macOS ou Linux). Tout tourne sur votre machine : base Supabase locale dans Docker, application sur http://localhost:8080. **Rien ne touche la base hébergée ni la production.**

## 1. Prérequis (une seule fois)

- **Git**.
- **Node.js 22 LTS** (20 au minimum) : `node -v`.
- **Docker Desktop**, lancé (icône de la baleine active) avant toute commande `db:`.
- Une application d'authentification sur téléphone (Google Authenticator, Microsoft Authenticator…). Les comptes professionnels demandent la double authentification à la première connexion.

## 2. Récupérer la dernière version

```sh
cd health-guardian-hub-97
git status                      # s'il y a des modifications locales : git stash
git fetch origin
git checkout feat/roadmap-phases-0-2-desktop
git pull origin feat/roadmap-phases-0-2-desktop
npm install
```

`git log --oneline -3` doit montrer en tête les commits « Laboratoire L11 … » et suivants.

## 3. Base locale et comptes de test

```sh
npm run db:start     # 1re fois : téléchargement des images Docker (plusieurs minutes)
                     # applique toutes les migrations (jusqu'à la 41) et écrit .env.local
npm run db:seed      # comptes de test, mot de passe : Medilink-Test-2026!
```

Si la base locale existait déjà : `npm run db:migrate` suffit pour appliquer les nouvelles migrations, puis `npm run db:seed`.

Comptes utiles pour le laboratoire :

| Compte                     | Rôle                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| `labo@medilink.test`       | technicien du « Laboratoire Central d'Alger »                      |
| `biologiste@medilink.test` | biologiste du même laboratoire (validation, signature)             |
| `docteur@medilink.test`    | médecin traitant (reçoit les valeurs critiques, lit les résultats) |
| `patient@medilink.test`    | patient                                                            |

Autres outils locaux : e-mails envoyés par l'application sur http://127.0.0.1:54324 (Mailpit), base de données sur http://127.0.0.1:54323 (Supabase Studio).

## 4. Tests automatiques

Dans l'ordre, chacun doit finir sans `FAIL` :

```sh
npm run test:unit        # « All checks passed » pour chaque fichier
npm run test:rls         # sécurité de la base : « toutes les vérifications passent »
npm run test:connector   # connecteur des automates
```

Parcours par rôle dans un navigateur (deux terminaux) :

```sh
# terminal 1
npm run dev:local        # application sur http://localhost:8080
# terminal 2
npm run test:e2e         # ajouter A11Y=1 pour l'audit d'accessibilité
```

`test:e2e` réinitialise la double authentification des comptes de test : refaites l'enrôlement dans l'application si vous vous connectez ensuite à la main.

## 5. Recette manuelle du laboratoire

Application lancée par `npm run dev:local`, connexion avec `labo@medilink.test`.

1. **Catalogue** (`/lab/tests`) : cliquer « Importer le catalogue de départ » ; vérifier 276 paramètres en 20 familles et 26 bilans. Saisir quelques prix (bilans NFS, EPS, ionogramme) et l'intervalle de référence de la glycémie (et une valeur critique haute, ex. 3 g/L).
2. **Échantillon** (`/lab/samples`) : créer un patient, puis un échantillon avec les bilans NFS et EPS et la glycémie ; imprimer l'étiquette et le ticket (impression du navigateur si aucune imprimante n'est déclarée).
3. **Saisie** : bouton « Résultats & signature » de l'échantillon → « Feuille de saisie » ; remplir dans l'ordre du compte rendu (listes de réponses pour l'EPS) ; saisir une glycémie critique : le médecin traitant reçoit une notification ; noter l'appel. Valider techniquement.
4. **Signature** : se reconnecter avec `biologiste@medilink.test`, ouvrir le même échantillon, signer (mot de passe redemandé). Le lien patient et le code PIN s'affichent : ouvrir le lien dans une fenêtre privée, saisir le PIN, vérifier le compte rendu regroupé par famille.
5. **Microbiologie** : sur un nouvel échantillon, bouton « Microbiologie » : ECBU positif à _E. coli_ avec un antibiogramme ; imprimer le compte rendu ; `/lab/microbiology` : saisir un seuil et vérifier la proposition S / I / R.
6. **Contrôle qualité** (`/lab/qc`) : créer un contrôle de glucose (moyenne 1,00, écart type 0,05), saisir 1,20 → rejet 1-3s ; pendant 24 h, une glycémie envoyée par un automate n'est plus validée automatiquement (voir section 6).
7. **Sous-traitance** (`/lab/referrals`) : envoyer une analyse à un partenaire, imprimer le bordereau, marquer reçu, saisir le résultat : il porte « Réalisé par ».
8. **Réactifs** (`/lab/reagents`), **indicateurs** (`/lab/indicators`), **factures** (`/lab/invoices` → « Facturer un échantillon », CNAS 80 %) : NFS et EPS apparaissent comme deux actes, les deux parts sont imprimées ; une seconde facture du même échantillon est refusée.
9. **Carte de groupage** (`/lab/blood-groups`) et **imprimantes** (`/lab/printers`).

Refaire un passage en arabe et en mode sombre sur 2 ou 3 pages.

## 6. Automate simulé (sans appareil)

1. `/lab/analyzers` : déclarer un automate (protocole ASTM, adresse autorisée `127.0.0.1`), copier la clé affichée une seule fois ; dans « Codes d'analyses », associer le code `GLU` à la glycémie.
2. Dans `lab-connector/`, créer `config.json` (jamais versé dans le dépôt) :

   ```json
   {
     "server": "http://localhost:8080",
     "analyzers": [
       {
         "name": "Simulateur",
         "protocol": "astm",
         "key": "lab_…",
         "transport": { "type": "tcp-server", "port": 5001 }
       }
     ]
   }
   ```

3. Terminal : `node lab-connector/bin/medilink-lab-connector.mjs lab-connector/config.json`
4. Autre terminal : `node lab-connector/bin/simulate.mjs --port 5001 --specimen <code de l'échantillon>` ; le résultat apparaît dans la fiche de l'échantillon. Avec `--query`, l'automate demande sa liste de travail.

## 7. En cas de problème

| Symptôme                               | Que faire                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:start` : Docker introuvable        | lancer Docker Desktop, attendre qu'il soit prêt, ouvrir un nouveau terminal                                                                 |
| Port 54321 à 54324 déjà utilisé        | `npm run db:stop`, ou arrêter l'autre projet Supabase (`npx supabase stop --project-id …`)                                                  |
| Une migration échoue                   | copier le message complet ; repartir d'une base vide : `npx supabase stop --no-backup` puis `npm run db:start` (efface les données locales) |
| Page labo « aucun laboratoire »        | relancer `npm run db:seed`, puis se reconnecter                                                                                             |
| Code de double authentification refusé | vérifier l'heure du téléphone ; après `test:e2e`, refaire l'enrôlement                                                                      |

Pour toute erreur, notez la commande, le message complet et la page concernée : ils suffisent pour corriger dans une prochaine session.
