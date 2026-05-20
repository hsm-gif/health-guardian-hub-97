# Plan — Combler les écarts opérationnels

Trois chantiers indépendants pour traiter les écarts identifiés : **planning multi-ressources**, **pointage du personnel**, **intégration comptable**.

## Chantier A — Planning multi-ressources (salles × médecins × équipements)

**Objectif** : permettre de réserver simultanément un médecin, une salle et un (ou plusieurs) équipement(s) sur un créneau, avec détection de conflit.

### Modèle de données
- `clinic_resources` — ressources réservables d'une clinique
  - `clinic_id`, `kind` (`room` | `equipment`), `name`, `code`, `capacity`, `color`, `active`, `metadata jsonb`
- `resource_bookings` — réservations atomiques
  - `clinic_id`, `resource_id`, `appointment_id` (nullable), `doctor_id` (nullable), `starts_at`, `ends_at`, `purpose`, `notes`
  - Contrainte d'exclusion `GIST` sur `(resource_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` → pas de double booking
- `appointment_resources` — pivot entre `appointments` et `clinic_resources` (un RDV peut consommer N ressources)
- Extension d'`appointments` : pas de changement de schéma — on lie via `resource_bookings.appointment_id`
- Trigger : à la création/MAJ d'un `appointment` qui exige une salle (selon `service_type`), créer/MAJ les `resource_bookings` correspondants

### RLS
- Lecture/écriture réservées aux membres de la clinique (`is_clinic_member`) avec niveau `staff+` pour réserver, `manager+` pour gérer le catalogue de ressources

### Server functions (`src/lib/resources.functions.ts`)
- `listResources(clinicId)`, `upsertResource`, `archiveResource`
- `findAvailableSlots({ clinicId, doctorId, roomKind, equipmentIds, duration, window })` — calcul d'intersection des disponibilités
- `bookResources({ appointmentId, resourceIds, starts_at, ends_at })` — atomique, attrape l'erreur d'exclusion → renvoie conflit

### UI
- Page `/clinic/resources` — CRUD du catalogue (salles, équipements) avec couleur et capacité
- Page `/clinic/planning` — vue calendrier hebdomadaire **multi-ligne** (FullCalendar style "resourceTimeGrid", déjà disponible via `@fullcalendar/resource-timegrid` que l'on ajoutera) : une ligne par ressource, glisser-déposer pour réaffecter, badge de conflit en rouge
- Dans le formulaire de prise de RDV : sélecteur de salle (filtré par `service_type`) + équipements optionnels, avec preview de disponibilité

---

## Chantier B — Pointage du personnel (time tracking)

**Objectif** : permettre aux membres d'une clinique (médecin, secrétaire, infirmier) de pointer entrée/sortie + pauses, exporter les heures pour la paie.

### Modèle de données
- `staff_shifts` — plages planifiées
  - `clinic_id`, `user_id`, `starts_at`, `ends_at`, `role`, `notes`
- `staff_time_entries` — pointages réels
  - `clinic_id`, `user_id`, `shift_id` (nullable), `clock_in`, `clock_out` (nullable), `break_minutes`, `source` (`web` | `kiosk` | `manual`), `ip`, `geo jsonb` (optionnel), `note`
- `staff_leave_requests` — congés/absences (vacances, maladie, RTT)
  - `clinic_id`, `user_id`, `kind`, `starts_at`, `ends_at`, `status` (`pending`|`approved`|`rejected`), `decided_by`, `decided_at`, `reason`
- Vue `v_staff_hours_monthly` — agrégat heures travaillées / pause / heures sup par mois et par utilisateur (utilisée pour l'export comptable)

### RLS
- Chaque membre voit/édite **ses propres** pointages et demandes de congés
- Les `manager+` voient tous les pointages de leur clinique et approuvent les congés
- Insertion `clock_in`/`clock_out` interdite sans `is_clinic_member`

### Server functions (`src/lib/timetracking.functions.ts`)
- `clockIn({ clinicId })` / `clockOut()` — empêche les pointages en double (un seul `time_entry` ouvert par user)
- `listMyEntries({ from, to })`, `listClinicEntries({ clinicId, from, to })`
- `submitLeave`, `decideLeave({ id, status, reason })`
- `monthlyHoursReport({ clinicId, year, month })` — pour export

### UI
- Composant `<ClockInOutButton />` dans le header de l'app pour les membres → un seul clic
- Page `/clinic/staff/timesheet` — liste perso + bouton historique
- Page `/clinic/staff/management` (manager+) — tableau hebdo de tous les membres, validation des congés, alertes (oubli de pointage > 12h)
- Page `/clinic/staff/leaves` — gestion des congés

---

## Chantier C — Intégration comptable (Sage, CIEL, générique)

**Objectif** : exporter les écritures comptables (recettes consultations, paiements reçus, TVA si applicable) vers un logiciel comptable. Sage et CIEL ont des formats de fichiers d'import bien définis (CSV/TXT positionnel).

### Approche
Pas d'API live (Sage/CIEL n'exposent pas d'API publique grand public côté Maroc). On produit des **fichiers d'export téléchargeables** dans le format attendu par chaque logiciel. Bonus : webhook générique JSON pour ERP custom.

### Modèle de données
- `accounting_settings` — paramètres par clinique
  - `clinic_id`, `journal_code_sales`, `journal_code_cash`, `account_sales`, `account_vat`, `account_cash`, `account_bank`, `vat_rate_default`, `currency`, `fiscal_year_start`
- `accounting_exports` — historique des exports (audit)
  - `clinic_id`, `period_start`, `period_end`, `format` (`sage_pnm` | `ciel` | `csv_generic` | `fec` | `json`), `file_path` (Storage), `rows_count`, `total_amount`, `exported_by`, `exported_at`, `status`
- Pas de nouvelle table d'écritures : on dérive les écritures à la volée depuis `invoices` (déjà existant) + `payments`

### Server functions (`src/lib/accounting.functions.ts`)
- `previewExport({ clinicId, from, to })` — renvoie les lignes calculées pour validation avant export
- `exportSage({ clinicId, from, to })` — génère TXT positionnel Sage PNM (PieceNumeroMouvement)
- `exportCiel({ clinicId, from, to })` — génère XIMPORT CIEL (CSV délimité tab)
- `exportFEC({ clinicId, year })` — Fichier des Écritures Comptables (norme française, utile pour expert-comptable)
- `exportCsvGeneric({ clinicId, from, to })` — CSV standard avec colonnes Date/Journal/Compte/Libellé/Débit/Crédit/Référence
- Bonus : route `/api/public/hooks/accounting-push` (signature HMAC) pour envoyer en push vers un ERP externe sur déclenchement manuel

### Formats supportés
| Format | Extension | Public |
|---|---|---|
| Sage PNM | `.txt` | Sage 50/100 |
| CIEL XIMPORT | `.txt` | CIEL Compta |
| FEC | `.txt` | Expert-comptable (norme) |
| CSV générique | `.csv` | Excel, ERP custom |
| JSON | webhook | ERP custom |

### UI
- Page `/clinic/accounting` — paramètres (codes journaux/comptes, TVA)
- Page `/clinic/accounting/export` — sélection période + format, preview tableau, bouton "Exporter" → téléchargement + entrée d'historique
- Page `/clinic/accounting/history` — liste des exports passés, re-téléchargement

---

## Ordre de livraison proposé

1. **Chantier B** (pointage) — plus simple, autonome, valeur immédiate pour les cliniques multi-employés
2. **Chantier A** (multi-ressources) — gros impact UX sur le planning, demande la lib FullCalendar resource
3. **Chantier C** (compta) — itératif format par format, on peut livrer CSV générique + FEC d'abord puis Sage/CIEL

## Questions à vous poser avant d'implémenter

1. **Multi-ressources — granularité** : un RDV peut-il consommer plusieurs équipements simultanément (échographe + ECG) ou juste 1 salle + 1 équipement max ?
2. **Pointage — méthode** : pointage **web** uniquement (un clic dans l'app) ou aussi un mode **kiosque tablette** partagé à l'accueil (sélection nom + PIN) ?
3. **Pointage — géolocalisation** : capturer la position GPS au clock-in (pour vérifier présence sur site) ou non (vie privée) ?
4. **Compta — formats prioritaires** : Sage + CIEL en priorité, ou commencer par **CSV générique + FEC** (plus universel et plus rapide à livrer) et ajouter Sage/CIEL ensuite ?
