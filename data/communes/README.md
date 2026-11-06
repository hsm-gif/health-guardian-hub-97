# Communes d'Algérie

Source data for the `communes` table (step É4 of `docs/PLAN-FINALISATION.md`).
The list is never typed by hand: `scripts/import-communes.mjs` reads these files,
applies `corrections.json`, checks the result, and writes the SQL migration.

| File                            | Content                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `geoalgeria-1.3.0-communes.csv` | 1,541 communes: French and Arabic names, wilaya code, daïra, postal code, coordinates, official commune code |
| `geoalgeria-1.3.0-wilayas.csv`  | The 69 wilayas and their commune counts, used to check the communes file                                     |
| `corrections.json`              | Documented fixes applied on import, each with its reason and source                                          |
| `LICENSE-geoalgeria`            | MIT licence of the source                                                                                    |

**Source**: [GeoAlgeria](https://github.com/yasserstudio/geoalgeria) 1.3.0 (npm `geoalgeria`, MIT).
It follows law 19-12 (2019, wilayas 49 to 58) and law 26-06 (2026, wilayas 59 to 69),
with the same numbering as `public.wilayas`. It is a community compilation, not an
official registry.

**Replacing it with the official list**: when the CSV from the Journal officiel or the
Ministry of the Interior is available, put it here and run

```sh
node scripts/import-communes.mjs data/communes/<official>.csv
```

The script maps the columns, refuses a file whose wilayas or counts do not match,
and rewrites `supabase/migrations/20261014220000_communes.sql`. Rows are upserted
on `(wilaya_code, name)`, so records already linked to a commune keep their link.

**Known limits of the source**

- French names are written without accents (`Beni-Abbes`); the Arabic names are complete.
- `code_commune` (official code) is missing for 15 communes and repeated for 36 rows:
  communes moved to the 2026 wilayas kept their former code. It is stored for
  reference only (`official_code`), never used as a key.
