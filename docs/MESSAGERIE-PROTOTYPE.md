# Messagerie professionnelle — prototype local (É9)

Prototype du lot B (`docs/PLAN-V2.md`, B.3 et B.4) : une boîte `prénom.nom@<domaine>` par professionnel vérifié, avec un webmail dans le portail. Il tourne **uniquement en local**, sur un serveur Stalwart sous Docker. La mise en service réelle attend le domaine `.dz`, l'hébergeur algérien et la déclaration ANPDP (annexe du plan, démarches 5 et 8).

## Architecture

| Élément             | Fichier                                                      | Rôle                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registre de modules | `src/modules/registry.ts`                                    | Entrée de menu, routes, rôles et interrupteur de chaque module. La navigation et le garde d'accès lisent le registre ; le cœur n'importe jamais le module (vérifié par `tests/unit/mail-gateway.test.mjs`).          |
| Contrat `mail/v1`   | `src/modules/mail/contract/mail-v1.openapi.json`, `types.ts` | 12 opérations : compte, signature, dossiers, conversations et recherche, messages, envoi et brouillons, pièces jointes. Aucune opération ne prend un identifiant de boîte : c'est toujours celle du compte connecté. |
| Passerelle          | `src/modules/mail/gateway/`                                  | Implémente le contrat sur JMAP (RFC 8620/8621). Elle est montée dans le portail sur `/api/mail/v1` pour le prototype ; en production, elle sera un service séparé, et le portail ne changera pas.                    |
| Webmail             | `src/modules/mail/ui/`, page `/mail`                         | Chargé à la demande.                                                                                                                                                                                                 |
| Annuaire des boîtes | migration `20261016150000_mail_accounts.sql`                 | Associe un compte MediLink à son adresse et à son quota. Chaque compte ne lit que sa ligne ; la passerelle seule écrit.                                                                                              |
| Serveur mail        | `docker/mail/`                                               | Stalwart (SMTP, IMAP, JMAP), données dans un volume Docker.                                                                                                                                                          |

## Sécurité

- **Accès** :
  - session MediLink avec double authentification (`aal2`) ;
  - rôles professionnels du registre (médecin, administrateur de clinique, secrétaire, infirmière, laboratoire, pharmacien) ;
  - médecins et pharmaciens vérifiés par l'administrateur.
- **Ouverture de la boîte** : la passerelle ouvre la boîte du seul compte connecté, en se connectant comme utilisateur maître de Stalwart (`<adresse>%master`). Le mot de passe propre de chaque boîte est aléatoire et n'est conservé nulle part.
- **Envoi** : le prototype n'envoie qu'aux adresses du domaine local, sauf si `MAIL_ALLOW_EXTERNAL=on` (il n'y a ni DKIM, ni SPF, ni DNS inverse en local). Pour un destinataire extérieur, le webmail avertit de ne pas envoyer de données de santé en clair et renvoie vers le lien sécurisé du dossier patient.
- **Lecture** :
  - le HTML reçu est nettoyé (ni scripts, ni formulaires, ni cadres, ni feuilles de style, ni `url()` CSS) ;
  - il s'affiche dans un cadre sans scripts ;
  - les images distantes sont bloquées tant que le lecteur ne les autorise pas ;
  - les pièces jointes sont toujours téléchargées, jamais affichées par le portail ;
  - un bandeau signale un expéditeur extérieur.
- **Limites** :
  - 25 Mo par pièce jointe ;
  - 1 Go par boîte ;
  - une boîte pleine bloque l'envoi (erreur 507) sans perte de données ;
  - un compte en lecture seule lit mais n'envoie pas.

## Lancer le prototype

Il faut Docker sur le poste.

1. `npm run mail:start` démarre Stalwart sur `127.0.0.1` (JMAP et administration sur le port 8088, SMTP sur 2525, IMAP sur 1143).
2. `npm run mail:setup` crée le domaine de messagerie. Le script refuse tout serveur qui n'est pas local.
3. Ajouter dans `.env.local` (non suivi) :

   ```
   VITE_MODULE_MAIL=on
   MAIL_JMAP_URL=http://127.0.0.1:8088
   MAIL_DOMAIN=medilink.local
   MAIL_ADMIN_USER=admin
   MAIL_ADMIN_SECRET=medilink-dev-admin
   MAIL_MASTER_USER=master
   MAIL_MASTER_SECRET=medilink-dev-master
   ```

   Ces secrets de développement sont aussi écrits dans `docker/mail/config.toml`. Ne jamais les réutiliser sur un serveur joignable.

4. Lancer `npm run dev` et se connecter avec `docteur@medilink.test`. L'entrée « Messagerie pro » apparaît dans « Modules ». Cliquer sur « Créer ma boîte », puis faire de même avec `labo@medilink.test` et s'écrire de l'un à l'autre.
5. `npm run mail:stop` arrête le serveur. Les messages restent dans le volume `medilink-mail-data`.

**À vérifier au premier lancement**, ces points n'ayant pas pu être exécutés en session cloud :

- le tag de l'image `stalwartlabs/stalwart:v0.11.8` ;
- les clés de `config.toml` pour cette version ;
- la réponse de l'API d'administration (`POST /api/principal`).

En cas d'écart, corriger `docker/mail/config.toml` ou `src/modules/mail/gateway/accounts.ts`. La passerelle elle-même est testée contre un serveur JMAP en mémoire (`tests/unit/fake-jmap.mjs`).

## Fonctions du webmail

- **Dossiers** : réception, envoyés, brouillons, corbeille, spam, archives et dossiers personnels, avec compteurs de non-lus.
- **Conversations** : messages groupés, plus récents en premier, avec pagination.
- **Recherche** : texte libre et opérateurs en français, anglais ou arabe.
  - Expéditeur et destinataire : `de:`, `à:`, `from:`, `to:`, `من:`, `إلى:`.
  - Objet : `objet:`, `subject:`, `موضوع:`.
  - Pièce jointe : `pj:oui` ou `has:attachment`.
  - Dates : `avant:`, `après:`, `before:`, `after:`, `قبل:`, `بعد:`.
  - État : `non-lu:oui`, `is:unread`, `suivi:oui`, `is:starred`.
- **Lecture** :
  - une conversation ouverte est marquée lue ;
  - actions : répondre, répondre à tous, transférer (avec les pièces jointes), suivre, marquer non lu, archiver, spam, corbeille, puis suppression définitive depuis la corbeille.
- **Écriture** :
  - À, Cc, Cci, objet, texte, pièces jointes et brouillon ;
  - signature professionnelle ajoutée à l'envoi ;
  - envoi annulable pendant 5 secondes.
- **Espace** : jauge du quota, avec alerte à 80 %.
- **Langues** : arabe (de droite à gauche), français, anglais ; thèmes clair et sombre. Audit d'accessibilité : 0 violation.

## Reste pour la production (lot B, PLAN-V2 B.6 et B.7)

- Passerelle déployée à part, en Algérie, avec sa propre base. Jeton OIDC court à la place du jeton de session.
- Domaine `.dz` :
  - MX, SPF, DKIM, DMARC, MTA-STS ;
  - délivrabilité vers l'extérieur ;
  - antivirus des pièces jointes.
- Achat d'espace : packs payés par Chargily (table `mail_storage_plans`), alertes à 80 et 95 %, période de grâce.
- Chiffrement de bout en bout entre médecins MediLink, et lien sécurisé avec code SMS pour les destinataires extérieurs.
- Intégration au dossier :
  - joindre une ordonnance ou un dossier ;
  - ouvrir l'e-mail d'un patient dans sa fiche ;
  - transformer un e-mail en rendez-vous.
- Boîtes partagées (`accueil@…`) et délégation, gérées par l'administrateur de clinique.
- Images intégrées (`cid:`) des messages reçus : listées en pièces jointes, pas encore affichées dans le texte.
