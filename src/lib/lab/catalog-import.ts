// Import of the starting catalogue into a lab (docs/LABORATOIRE-PLAN.md, L11):
// the parameters the lab does not have yet (matched by code), then the
// panels and their parameters in report order. What the lab already has is
// never changed: its own names, units, intervals and prices stay.

import {
  CATALOG_DEFAULTS,
  PANEL_DEFAULTS,
  type CatalogDefault,
  type PanelDefault,
} from "./catalog-defaults";
import type { LabPanel } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any -- minimal client shape shared with the unit tests' fake */
type Db = { from: (table: string) => any };

export type ImportOutcome = { tests: number; panels: number; error: string | null };

const key = (code: string) => code.trim().toUpperCase();

export async function importCatalog(
  db: Db,
  clinicId: string,
  defaults: CatalogDefault[] = CATALOG_DEFAULTS,
  panels: PanelDefault[] = PANEL_DEFAULTS,
): Promise<ImportOutcome> {
  const { data: existing, error: e0 } = await db
    .from("lab_tests")
    .select("id,code")
    .eq("clinic_id", clinicId);
  if (e0) return { tests: 0, panels: 0, error: e0.message };
  const have = new Set(((existing ?? []) as { code: string }[]).map((x) => key(x.code)));
  const missing = defaults.filter((d) => !have.has(key(d.code)));
  if (missing.length) {
    const { error } = await db
      .from("lab_tests")
      .insert(missing.map((d) => ({ ...d, clinic_id: clinicId })));
    if (error) return { tests: 0, panels: 0, error: error.message };
  }

  const { data: all } = await db.from("lab_tests").select("id,code").eq("clinic_id", clinicId);
  const idOf = new Map(
    ((all ?? []) as { id: string; code: string }[]).map((x) => [key(x.code), x.id]),
  );
  const { data: havePanels } = await db
    .from("lab_panels")
    .select("id,code")
    .eq("clinic_id", clinicId);
  const panelCodes = new Set(((havePanels ?? []) as { code: string }[]).map((p) => key(p.code)));
  let created = 0;
  for (const p of panels) {
    if (panelCodes.has(key(p.code))) continue;
    const ids = p.tests.map((c) => idOf.get(key(c))).filter((v): v is string => !!v);
    if (!ids.length) continue;
    const { tests: _codes, ...fields } = p;
    const { data: row, error } = await db
      .from("lab_panels")
      .insert({ ...fields, clinic_id: clinicId })
      .select("id")
      .single();
    if (error || !row)
      return {
        tests: missing.length,
        panels: created,
        error: error?.message ?? "lab_err_not_allowed",
      };
    const { error: e2 } = await db
      .from("lab_panel_tests")
      .insert(ids.map((test_id, i) => ({ panel_id: row.id, test_id, position: (i + 1) * 10 })));
    if (e2) return { tests: missing.length, panels: created, error: e2.message };
    created++;
  }
  return { tests: missing.length, panels: created, error: null };
}

/** Number of parameters and panels of the starting catalogue the lab does not have. */
export function missingCount(
  testCodes: string[],
  panelCodes: string[],
  defaults: CatalogDefault[] = CATALOG_DEFAULTS,
  panels: PanelDefault[] = PANEL_DEFAULTS,
): { tests: number; panels: number } {
  const t = new Set(testCodes.map(key));
  const p = new Set(panelCodes.map(key));
  return {
    tests: defaults.filter((d) => !t.has(key(d.code))).length,
    panels: panels.filter((x) => !p.has(key(x.code))).length,
  };
}

/** Catalogue order: family as on the report, then position, then code. */
export function catalogOrder<T extends { section: string; position?: number | null; code: string }>(
  sections: readonly string[],
): (a: T, b: T) => number {
  const rank = (s: string) => {
    const i = sections.indexOf(s);
    return i < 0 ? sections.length : i;
  };
  return (a, b) =>
    rank(a.section) - rank(b.section) ||
    (a.position ?? 0) - (b.position ?? 0) ||
    a.code.localeCompare(b.code);
}

export type PanelWithTests = LabPanel & { tests: string[] };
export type TestSelection = { tests: string[]; panels: string[] };

/** Tests a selection requests: those of the chosen panels, then the single ones. */
export function requestedRows(
  sel: TestSelection,
  panels: PanelWithTests[],
): { test_id: string; panel_id: string | null }[] {
  const out = new Map<string, string | null>();
  for (const p of panels.filter((x) => sel.panels.includes(x.id)))
    for (const id of p.tests) if (!out.has(id)) out.set(id, p.id);
  for (const id of sel.tests) if (!out.has(id)) out.set(id, null);
  return [...out].map(([test_id, panel_id]) => ({ test_id, panel_id }));
}
