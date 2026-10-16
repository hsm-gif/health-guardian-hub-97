# Connecteur de laboratoire MediLink

Petit programme installé sur **un poste du laboratoire relié aux automates**. Il :

- dialogue avec chaque automate dans son protocole :
  - **ASTM** (CLSI LIS1-A et LIS2-A2, ex-E1381 et E1394) sur port série ou réseau ;
  - **HL7 v2.5.1** sur MLLP ;
- transmet les résultats à MediLink, protégés par la clé de l'automate ;
- répond aux **interrogations de l'automate** (mode bidirectionnel ou « host query ») : quand l'automate lit le code-barres d'un tube, il demande les analyses à faire, et le connecteur lui renvoie la liste de travail calculée par MediLink ;
- garde les résultats sur le disque quand Internet est coupé (`spool/`), puis les envoie dès que le serveur répond. Aucun résultat n'est perdu ;
- facultatif : sert d'**agent d'impression** pour les imprimantes partagées du laboratoire (étiquettes ZPL, tickets ESC/POS).

Aucune dépendance n'est nécessaire, sauf pour le port série (module `serialport`, voir plus bas).

## 1. Installation

1. Installer **Node.js 20 LTS** ou plus récent (https://nodejs.org).
2. Copier le dossier `lab-connector/` sur le poste, par exemple dans `C:\MediLink\lab-connector`.
3. Dans MediLink, menu **Laboratoire › Automates** :
   - déclarer l'automate ;
   - copier la configuration affichée, qui contient la clé. **La clé n'est montrée qu'une fois.**
4. Créer `config.json` dans le dossier du connecteur (modèle ci-dessous).
5. Lancer `npm start`, ou `node bin/medilink-lab-connector.mjs config.json`.

`config.json` contient des clés : il ne doit **jamais** être envoyé par e-mail ni versé dans un dépôt de code. Il est déjà exclu par `.gitignore`.

## 2. Configuration

```json
{
  "server": "https://medilink.example.dz",
  "analyzers": [
    {
      "name": "cobas c311",
      "protocol": "astm",
      "key": "lab_…",
      "transport": { "type": "tcp-server", "port": 5001 }
    },
    {
      "name": "Sysmex XN",
      "protocol": "hl7",
      "key": "lab_…",
      "transport": { "type": "tcp-client", "host": "192.168.1.40", "port": 2575 }
    },
    {
      "name": "Mindray BS-240",
      "protocol": "astm",
      "key": "lab_…",
      "transport": { "type": "serial", "path": "COM3", "baudRate": 9600 }
    }
  ],
  "printAgent": { "key": "lpa_…" }
}
```

| Transport    | Quand l'utiliser                                                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tcp-server` | L'automate se connecte au poste. Dans les réglages de l'automate, indiquez comme hôte l'adresse IP du poste, et le port choisi ici. Option `allow` : liste des adresses autorisées.    |
| `tcp-client` | Le connecteur se connecte à l'automate ou à son middleware. Il se reconnecte automatiquement toutes les 5 secondes.                                                                    |
| `serial`     | Câble RS-232 ou USB-série. Lancer `npm install serialport` une fois dans le dossier. Paramètres : `baudRate`, `dataBits`, `parity`, `stopBits`, identiques aux réglages de l'automate. |

HL7 ne passe que par le réseau (MLLP). Sur un port série, l'automate parle ASTM.

## 3. Correspondance des codes

Chaque automate a ses propres codes d'analyses (`GLU`, `GLUC2`…). Dans **Laboratoire › Automates › Codes d'analyses**, associez chaque code à une analyse de votre catalogue.

- Le **facteur** convertit l'unité de l'automate en celle du catalogue. Exemple : 0,18 pour une glycémie rendue en mmol/L et affichée en g/L.
- « Envoyer à l'automate » détermine quelles analyses figurent dans la liste de travail de cet automate.
- Un code inconnu n'est pas perdu : le résultat est enregistré sous le code de l'automate et signalé dans le journal.

## 4. Lancer au démarrage du poste

- **Windows** : avec NSSM (https://nssm.cc), lancez `nssm install MediLinkLab "C:\Program Files\nodejs\node.exe" "C:\MediLink\lab-connector\bin\medilink-lab-connector.mjs" "C:\MediLink\lab-connector\config.json"`, puis redirigez la sortie vers `C:\MediLink\lab-connector\connecteur.log` dans l'onglet _I/O_.
- **Linux** : utilisez une unité systemd avec `ExecStart=/usr/bin/node /opt/medilink/lab-connector/bin/medilink-lab-connector.mjs /opt/medilink/lab-connector/config.json` et `Restart=always`.

Le journal est écrit sur la sortie standard, avec une ligne JSON par événement :

- `analyzer_connected` : l'automate est connecté ;
- `results_received` puis `delivered` : des résultats sont arrivés et ont été transmis ;
- `spooled` : MediLink n'était pas joignable, les résultats sont gardés pour plus tard ;
- `key_refused` : la clé est invalide ou l'adresse IP n'est pas autorisée ;
- `worklist_sent` : la liste de travail a été envoyée à l'automate.

## 5. Essayer sans automate

```
node bin/simulate.mjs --port 5001 --specimen SMP-261016-AB12          # résultats ASTM
node bin/simulate.mjs --port 5001 --specimen SMP-261016-AB12 --query  # interrogation hôte
node bin/simulate.mjs --port 2575 --protocol hl7 --specimen SMP-…    # résultats HL7
```

Créez d'abord le prélèvement dans MediLink, avec ses analyses, puis utilisez son code. Le résultat apparaît dans la fenêtre « Résultats et signature », et le message dans **Automates › Journal**.

## 6. Imprimantes partagées

Avec `printAgent`, le connecteur imprime les travaux envoyés par n'importe quel poste du laboratoire sur les imprimantes qu'il dessert (déclarées dans **Laboratoire › Imprimantes**) :

- imprimante réseau : port brut 9100 ;
- imprimante locale : chemin du périphérique, par exemple `\\POSTE\Zebra` ou `/dev/usb/lp0`.

## 7. Sécurité

- La clé d'un automate ne donne accès qu'aux échantillons de son laboratoire. Elle ne peut ni lire un dossier ni voir un autre laboratoire.
- Renseignez l'**adresse IP autorisée** de l'automate dans MediLink : c'est l'adresse publique de la connexion du laboratoire. Une clé volée devient alors inutilisable ailleurs.
- En cas de doute, cliquez sur **Nouvelle clé** : l'ancienne cesse aussitôt de fonctionner.
- Pour la liste de travail, seule l'identité du patient est envoyée à l'automate : nom, date de naissance, sexe.

## 8. Tests

`npm test` dans ce dossier, ou `npm run test:connector` à la racine du projet. Les tests couvrent :

- les sommes de contrôle et le découpage des trames ;
- la reprise d'une trame abîmée ;
- MLLP ;
- un échange de bout en bout en TCP, avec interrogation hôte ;
- la file d'attente hors ligne ;
- l'impression réseau.
