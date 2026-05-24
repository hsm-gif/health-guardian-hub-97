
## Objectif

Partout où un médecin/clinique saisit un **nom de patient** à la main, remplacer le champ texte libre par un **sélecteur intelligent** :
- Liste déroulante avec recherche des patients existants du médecin (auto-complétion sur nom + téléphone).
- Bouton "Nouveau patient" qui ouvre le formulaire patient existant et, à la création, sélectionne automatiquement le nouveau patient.
- Le champ reste compatible avec la saisie libre (fallback) pour ne pas casser les flux quand un patient n'existe pas encore en base.

## Composant à créer

`src/components/patients/PatientPicker.tsx`

Props :
```
{
  doctorId: string;
  value: { id?: string | null; name: string; phone?: string | null; email?: string | null };
  onChange: (v) => void;
  allowFreeText?: boolean;   // défaut true
  allowCreate?: boolean;     // défaut true
  placeholder?: string;
}
```

Comportement :
- Utilise `Command` (`src/components/ui/command.tsx`) + `Popover` pour l'auto-complétion.
- Charge les patients via `supabase.from("patients").select("id, full_name, phone, email").eq("doctor_id", doctorId).order("full_name").limit(500)` (mis en cache via `useQuery` clé `["patients", doctorId]`).
- Filtre client-side sur nom + téléphone.
- Sélection d'un item → remplit id/name/phone/email.
- Saisie libre autorisée (mode `allowFreeText`) → renvoie `{ id: null, name: <texte> }`.
- Bouton "+ Nouveau patient" en bas du popover → ouvre `PatientFormDialog` (déjà existant). Au `onSaved`, on invalide la query et on sélectionne le patient nouvellement créé (récupéré par dernière insertion / refetch puis match sur le nom).

## Emplacements à mettre à jour

1. **`src/routes/_authenticated/teleconsultations.tsx`** (dialogue Créer téléconsultation)
   - Remplacer le champ `patientName` libre par `<PatientPicker>` ; pré-remplir `patientEmail` si le patient choisi a un email.

2. **`src/routes/_authenticated/lab.invoices.tsx`** (création de facture labo)
   - Remplacer l'`Input patient_name` par `<PatientPicker>` ; auto-remplir `patient_phone`.

3. **`src/routes/_authenticated/clinic.analytics.tsx`** (formulaire revenu `revForm.patient_name`)
   - Remplacer l'`Input patient_name` par `<PatientPicker allowFreeText>` (les revenus historiques peuvent ne pas avoir de patient en base).

4. **`src/components/clinic/RoomsManager.tsx`** (réservation de salle)
   - Remplacer l'`Input bookingForm.patient_name` par `<PatientPicker>`.

5. **`src/routes/_authenticated/appointments.tsx`**
   - Le flux actuel n'a pas de formulaire de création de RDV par le médecin avec saisie libre du nom (les RDV viennent du booking public). Pas de changement nécessaire ici — la liaison patient↔RDV se fait déjà via `link_to_patient`.

6. **`src/routes/_authenticated/lab.samples.tsx`** — déjà un `Select` de patients, **rien à changer**.

## Détails techniques

- Le `doctorId` requis vient déjà des contextes existants (`useAuth().user.id` pour le médecin ; pour clinic admin, on utilise le doctorId déjà résolu dans chaque page concernée).
- Ne pas dupliquer le fetch : `useQuery(["patients", doctorId])` partagé via clé stable → toutes les instances du picker se partagent le cache.
- Le `PatientFormDialog` est réutilisé tel quel (pas de modification de son API).
- Aucun changement de schéma DB ni de server function.
- Aucun changement de design tokens : on réutilise `Command`, `Popover`, `Button`, `Input` existants.

## Hors scope

- Création de patient à la volée sans le dialogue complet (les patients ont des champs requis comme `full_name` ; on garde le formulaire complet).
- Refonte des flux d'ordonnance/prescription (déjà liés à un patient via la page patient).
- Modifications backend / RLS.
