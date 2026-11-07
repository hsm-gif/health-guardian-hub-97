// Reading of spreadsheet exports (CSV with ; or , and tab-separated text) for
// the reference imports of P4 (medications, interactions, ICD-10, laboratory
// reference intervals). Pure, unit-tested (tests/unit/import-table.test.mjs).
//
// Each import declares its columns with the header spellings it accepts
// (accents, case, spaces and punctuation are ignored), then validates the
// rows; problems are reported by line number, nothing is written silently.

export type ColumnSpec<K extends string> = Record<K, { aliases: string[]; required?: boolean }>;

/** A problem on a line: a message key (src/i18n/import.ts) and its values. */
export type RowIssue = { line: number; key: string; params?: Record<string, string | number> };

/** "N° d'enregistrement" and "n_enregistrement" compare equal. */
export function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function detectDelimiter(firstLine: string): string {
  const counts = [";", "\t", ","].map((d) => [d, firstLine.split(d).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

const BOM = String.fromCharCode(0xfeff);

/**
 * Rows of a delimited text with the file line where each starts; quotes
 * ("a;b", doubled "") and line breaks inside quotes handled, blank rows skipped.
 */
function parseRows(text: string): { cells: string[]; line: number }[] {
  const src = (text.startsWith(BOM) ? text.slice(1) : text).replace(/\r\n?/g, "\n");
  const delimiter = detectDelimiter(src.split("\n", 1)[0] ?? "");
  const rows: { cells: string[]; line: number }[] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => {
    row.push(cell);
    if (row.some((v) => v.trim() !== "")) rows.push({ cells: row, line: start });
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      end();
      start = line;
    } else cell += c;
  }
  if (cell !== "" || row.length) end();
  return rows;
}

/** Rows of a delimited text (cells only). */
export function parseDelimited(text: string): string[][] {
  return parseRows(text).map((r) => r.cells);
}

export type ReadTable<K extends string> = {
  /** Records keyed by column, with the line number of the file (header = line 1). */
  records: { line: number; values: Record<K, string> }[];
  /** Required columns not found in the header. */
  missing: K[];
  /** Header cells that matched no column (ignored). */
  ignored: string[];
};

export function readTable<K extends string>(text: string, spec: ColumnSpec<K>): ReadTable<K> {
  const parsed = parseRows(text);
  const rows = parsed.map((r) => r.cells);
  const header = (rows[0] ?? []).map(normalizeHeader);
  const index = {} as Record<K, number>;
  const used = new Set<number>();
  for (const key of Object.keys(spec) as K[]) {
    const names = [key, ...spec[key].aliases].map(normalizeHeader);
    const at = header.findIndex((h, i) => !used.has(i) && names.includes(h));
    index[key] = at;
    if (at >= 0) used.add(at);
  }
  const missing = (Object.keys(spec) as K[]).filter((k) => spec[k].required && index[k] < 0);
  const ignored = (rows[0] ?? []).filter((_, i) => !used.has(i)).map((h) => h.trim());
  const records = rows.slice(1).map((r, i) => {
    const values = {} as Record<K, string>;
    for (const key of Object.keys(spec) as K[])
      values[key] = index[key] >= 0 ? (r[index[key]] ?? "").trim() : "";
    return { line: parsed[i + 1].line, values };
  });
  return { records, missing, ignored };
}

/** "12,5", "12.5", " 12 " → 12.5; empty → null; anything else → NaN. */
export function parseNumber(v: string): number | null {
  const s = v.replace(/\s/g, "").replace(",", ".");
  if (s === "") return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** oui/non, yes/no, 1/0, true/false, x; empty → null. */
export function parseBoolean(v: string): boolean | null {
  const s = normalizeHeader(v);
  if (s === "") return null;
  if (["oui", "o", "yes", "y", "1", "true", "vrai", "x"].includes(s)) return true;
  if (["non", "n", "no", "0", "false", "faux"].includes(s)) return false;
  return null;
}
