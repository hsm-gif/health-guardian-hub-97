
## Objectif

Chaque utilisateur, après login, atterrit sur un **tableau de bord rôle-spécifique** qui n'expose QUE les fonctionnalités liées à ses tâches quotidiennes, à la manière des applications de référence du marché. Les autres entrées sont reléguées dans le menu secondaire / "Plus".

## Routage actuel des landings

- `clinic_admin` + `doctor` → `/dashboard` (3 tuiles génériques)
- `doctor` seul → `/dashboard`
- `patient` → `/patient` (déjà bien orienté, à compacter)
- `lab_technician` → `/lab/samples` (page outil, pas un accueil)
- `supplier` → `/shop/manage` (page outil, pas un accueil)
- `clinic_admin` plateforme → `/admin` (existe, à enrichir)

Problème : tout le monde voit un peu de tout dans la `AppHeader`, et le `/dashboard` médecin est vide de contenu métier (RDV du jour, file d'attente, alertes stock…).

---

## Nouvelle structure d'accueil par rôle

### 1. Médecin (`/dashboard`) — inspiré de Doctolib Pro / Maiia
Refonte en cockpit clinique avec :
- **Bandeau du jour** : nb RDV aujourd'hui, prochain patient, file d'attente en cours, messages non lus
- **Section "Aujourd'hui"** : liste des RDV du jour (heure, patient, motif, statut) + bouton "Démarrer la consultation"
- **Accès rapides métier (6 tuiles)** : Patients, Rendez-vous, File d'attente, Ordonnances/Consultation, Analyses labo, Mini-site clinique
- **Widgets** : alertes stock faible, demandes de service en attente, dernières prescriptions
- Suppression de la tuile "Réseaux sociaux" et "Modifier profil" du haut → déplacées dans le menu utilisateur

### 2. Admin clinique (`/dashboard` enrichi quand rôle = clinic_admin+doctor)
Vue médecin + **section gestion clinique** :
- Tuiles : Équipe & rôles, Salles, Tâches/SMS, Inventaire, Facturation, Analytics, Mini-site
- KPIs : CA du jour, RDV semaine, patients actifs

### 3. Patient (`/patient`) — inspiré de Doctolib / MyChart / Practo
Garder la structure à onglets mais **réorganiser l'ordre** selon les actions prioritaires :
1. **Accueil patient** (nouvel onglet par défaut) : prochain RDV, dernière ordonnance, rappels, raccourcis "Prendre RDV" / "Demander un service"
2. Mes RDV
3. Prendre RDV
4. Services (ambulance, prélèvement à domicile)
5. Mes consultations
6. Mes ordonnances
7. Mes analyses
8. Mes documents
9. Mes infos
- Retirer les onglets boutique du tab bar mobile (les garder dans "Plus")

### 4. Laborantin (`/lab` nouveau hub) — inspiré de Labcorp Link / LabConnect
Créer `src/routes/_authenticated/lab.index.tsx` :
- KPIs : échantillons aujourd'hui, en attente, urgents, factures impayées
- Tuiles : Saisir échantillon, Liste échantillons, Imprimer étiquettes, Factures, Fournisseurs/Stock
- Liste rapide : 5 derniers échantillons + statut
- Redirection login lab → `/lab` (au lieu de `/lab/samples`)

### 5. Fournisseur (`/shop` nouveau hub) — inspiré de Shopify Admin
Créer `src/routes/_authenticated/shop.index.tsx` :
- KPIs : commandes aujourd'hui, CA mois, produits actifs, stock faible
- Tuiles : Nouvelles commandes, Gérer produits, Ma boutique (lien public), Mon profil
- Liste : 5 dernières commandes
- Redirection login fournisseur → `/shop` (au lieu de `/shop/manage`)

### 6. Admin plateforme (`/admin`) — déjà existant
Petits ajustements : ajouter KPIs réels (nb cliniques, nb médecins en attente de validation, nb signalements) en haut.

---

## Refonte de `AppHeader` (navigation rôle-aware)

Réduire la nav principale à **3-5 entrées max par rôle**, le reste va dans le drawer "Plus" :

| Rôle | Tab bar mobile (4 max) | Nav desktop |
|---|---|---|
| Médecin | Accueil, RDV, Patients, File d'attente | + Clinique, Analyses, Social |
| Admin clinique | Accueil, RDV, Patients, Clinique | + Inventaire, Facturation, Analytics, Admin |
| Patient | Accueil, RDV, Ordonnances, Social | + Services, Documents |
| Laborantin | Accueil, Échantillons, Factures, Fournisseurs | + Social |
| Fournisseur | Accueil, Commandes, Produits, Boutique | + Social |
| Admin plateforme | Admin, Médecins, Fournisseurs, Pubs | + tout |

Réseaux sociaux, profil, notifications, mot de passe, déconnexion → menu utilisateur (déjà OK).

---

## Détails techniques

- **Routage** : ajouter `lab.index.tsx`, `shop.index.tsx` ; mettre à jour les redirections dans `src/routes/_authenticated.tsx` (`navigate({ to: "/lab" })` / `/shop`) et dans `src/routes/login.tsx` après login selon rôle.
- **Dashboard médecin** : refonte de `src/routes/_authenticated/dashboard.tsx` avec requêtes `useQuery` sur `appointments` (filtre date du jour, `doctor_id = user.id`), `queue`, `prescriptions`, `messages`, `inventory_alerts`.
- **AppHeader** : refacto des tableaux `navItems` et `primaryTabs` selon la matrice ci-dessus ; extraire dans une fonction `getNavForRole(roles)` pour clarté.
- **i18n** : ajouter clés FR/AR manquantes (`today`, `next_patient`, `queue_now`, `revenue_today`, `pending_orders`, etc.).
- **Aucune modification de schéma DB** ni de logique métier — uniquement UI/navigation/composition d'écrans.

## Hors scope

- Pas de changement d'authentification ni de RLS.
- Pas de redesign visuel (couleurs, typo) — on garde le design system actuel.
- Pas de nouvelles features fonctionnelles ; on réagence l'existant.
