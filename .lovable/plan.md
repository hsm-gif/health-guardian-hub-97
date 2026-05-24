
## Objectif

Reproduire le modèle déjà appliqué pour les patients (`PatientPicker`) sur **toutes les autres saisies répétitives** du site : au lieu d'un `Input` texte libre, afficher une **liste déroulante chercheuse** alimentée par les valeurs déjà présentes en base, avec en bas de la liste un bouton **"+ Ajouter …"** qui enregistre la nouvelle valeur immédiatement et la sélectionne.

Aucun changement de schéma DB n'est nécessaire : on agrège les valeurs distinctes existantes dans les tables déjà présentes ; pour les entités déjà persistées (fournisseurs, codes d'actes), on lit directement la table.

## Composant générique à créer

`src/components/common/SmartCombobox.tsx`

Auto-complétion `Command` + `Popover` (même base que `PatientPicker`), avec props :

```
{
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label?: string; hint?: string }[];
  placeholder?: string;
  allowFreeText?: boolean;   // défaut true
  onCreate?: (v: string) => Promise<void> | void;  // si fourni, affiche "+ Ajouter «X»"
  loading?: boolean;
}
```

Comportement :
- Filtre client-side sur `value` + `label` + `hint`.
- Sélection → `onChange(value)`.
- Si la requête de recherche ne correspond à aucune option et `onCreate` est défini → ligne "+ Ajouter «texte saisi»" en bas. Au clic : `onCreate(texte)`, puis `onChange(texte)`, puis fermeture.
- Compatible saisie libre (mode `allowFreeText`) pour ne casser aucun flux.

## Hooks de données partagés

`src/hooks/use-distinct-values.ts` — `useQuery` réutilisable qui charge les valeurs distinctes d'une colonne, avec clé stable `["distinct", table, column, scopeId]` pour cache partagé entre tous les pickers.

Sources par champ :

| Champ | Source |
|---|---|
| `unit` (unité de mesure) | distinct sur `inventory_items.unit` + valeurs par défaut (`unité, boîte, blister, flacon, mg, ml, g`) |
| `category` produit | distinct sur `inventory_items.category` |
| `currency` (devise) | liste figée DZD/EUR/USD/MAD/TND + distinct existants ; **pas de bouton "ajouter"** (devise = code ISO) |
| `sku` | distinct sur `inventory_items.sku` (lecture seule pour suggestion ; reste éditable libre) |
| `shop_category` | distinct sur `shop_products.shop_category` |
| `supplier_name` (texte libre dans dépense) | distinct sur `suppliers.name` + dépenses passées ; bouton "+ Ajouter" crée une ligne dans `suppliers` |
| Fournisseur (id) | table `suppliers` |
| Acte / code de facturation | table `medical_billing_codes` |

Le scope (`clinic_id` ou `doctor_id`) vient du contexte de la page comme pour `PatientPicker`.

## Emplacements à mettre à jour

1. **`src/routes/_authenticated/clinic.inventory.tsx`** (dialog édition d'article)
   - `category` → `SmartCombobox` (catégories existantes + ajout immédiat).
   - `unit` → `SmartCombobox` (unités existantes + ajout).
   - `currency` → `SmartCombobox` figé (pas d'ajout).
   - `supplier_name` → `SmartCombobox` alimenté par `suppliers.name`, ajout = insert dans `suppliers`.
   - `sku` : suggestions seulement, reste éditable libre.

2. **`src/routes/_authenticated/shop.manage.tsx`** (formulaire produit)
   - `shop_category` → `SmartCombobox` (catégories distinctes des produits boutique + ajout).
   - `sku` → suggestions distinctes.
   - `currency` → `SmartCombobox` figé.

3. **`src/routes/_authenticated/clinic.rfq.tsx`** (création RFQ)
   - `unit` (par ligne d'article) → `SmartCombobox` unités.
   - `sku` (par ligne) → suggestions.
   - `currency` → `SmartCombobox` figé.

4. **`src/routes/_authenticated/clinic.analytics.tsx`** (formulaire dépense)
   - `expForm.supplier_name` → `SmartCombobox` fournisseurs + bouton "+ Ajouter fournisseur" (insert direct dans `suppliers`).

5. **`src/routes/_authenticated/clinic.inventory-lots.tsx`**
   - Si un champ unité/fournisseur est saisi libre dans le dialog : même remplacement.

6. **`src/routes/_authenticated/lab.invoices.tsx`** (ajout de ligne)
   - Le `Select` "acte" existant : pas de changement de comportement, mais ajout du bouton **"+ Nouveau code/acte"** en bas de la liste, qui ouvre un mini-dialog (`code`, `label_fr`, `unit_price`, `currency`) → insert dans `medical_billing_codes` puis sélection.

7. **`src/routes/_authenticated/admin.billing-codes.tsx`** (admin)
   - `category` → `SmartCombobox` catégories d'actes existantes + ajout libre.

8. **`src/routes/rfq.$token.tsx` / `src/routes/_authenticated/admin.ads.tsx`** : `currency` → `SmartCombobox` figé.

## Détails techniques

- Réutilisation des primitives existantes (`Command`, `Popover`, `Button`) — aucun nouveau composant UI bas niveau.
- Insertions directes côté client via `supabase.from(...).insert(...)` quand RLS l'autorise déjà (fournisseur appartenant à `auth.uid()` / clinic). Sinon : nouvelle server function `createSupplierQuick` dans `src/lib/suppliers.functions.ts` (cas fournisseur "rapide" depuis le formulaire dépense).
- Pour les colonnes "valeur libre agrégée" (unit, category, shop_category), aucune table de référence n'est créée : la "création" est implicite — taper la nouvelle valeur la rend disponible aux pickers suivants (cache `useQuery` invalidé après save de l'item parent).
- Devises : liste figée ISO ; pas de saisie libre acceptée (validation longueur = 3).
- Aucun changement de design tokens.

## Hors scope

- Refonte des écrans admin de gestion de référentiels (catégories, unités) — déjà gérés implicitement.
- Internationalisation de nouvelles chaînes (réutilise les clés `t()` existantes ; les libellés purs "+ Ajouter" sont en français comme le reste du site).
- Changements RLS : on n'utilise que des inserts déjà couverts par les politiques actuelles, sinon on passe par une server function dédiée.
