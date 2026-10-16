// Microbiology (docs/LABORATOIRE-PLAN.md, L9): culture report, isolated
// organisms and antibiogram. The S / I / R interpretation follows the
// breakpoints the lab enters from the EUCAST or CA-SFM tables of the year
// (none are shipped: they change every year and depend on the organism),
// « à valider par le biologiste ». Without a breakpoint the technician
// chooses S, I or R by hand.

import { buildDocument, escapeHtml, type DocLang } from "../print-document";
import { letterheadCss, letterheadFooter, letterheadHeader, type Letterhead } from "../letterhead";

/* eslint-disable @typescript-eslint/no-explicit-any -- minimal client shape shared with the unit tests' fake */
type Db = { from: (table: string) => any };

export type Interpretation = "S" | "I" | "R";
export type AstMethod = "mic" | "disk";

export type Breakpoint = {
  organism_group: string;
  antibiotic: string;
  method: AstMethod;
  s_breakpoint: number;
  r_breakpoint: number;
};

/**
 * EUCAST reading: MIC (mg/L) S if <= S breakpoint, R if > R breakpoint;
 * zone diameter (mm) S if >= S breakpoint, R if < R breakpoint; I in between
 * (« sensible à forte posologie »).
 */
export function interpret(
  method: AstMethod,
  measure: number,
  bp: { s_breakpoint: number; r_breakpoint: number },
): Interpretation {
  const s = Number(bp.s_breakpoint);
  const r = Number(bp.r_breakpoint);
  if (method === "mic") {
    if (measure <= s) return "S";
    if (measure > r) return "R";
    return "I";
  }
  if (measure >= s) return "S";
  if (measure < r) return "R";
  return "I";
}

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/**
 * Breakpoint of an antibiotic for an organism: the group whose name starts
 * the organism name (« Enterobacterales » is matched by the lab's own group
 * names, e.g. « Escherichia » or « Staphylococcus »), the longest match first.
 */
export function findBreakpoint(
  breakpoints: Breakpoint[],
  organism: string,
  antibiotic: string,
  method: AstMethod,
): Breakpoint | null {
  const o = norm(organism);
  const a = norm(antibiotic);
  const found = breakpoints
    .filter(
      (b) =>
        b.method === method && norm(b.antibiotic) === a && o.startsWith(norm(b.organism_group)),
    )
    .sort((x, y) => y.organism_group.length - x.organism_group.length);
  return found[0] ?? null;
}

/** Common antibiotics offered as suggestions (the lab types any other one). */
export const ANTIBIOTIC_SUGGESTIONS = [
  "Amoxicilline",
  "Amoxicilline + acide clavulanique",
  "Ticarcilline",
  "Pipéracilline + tazobactam",
  "Céfoxitine",
  "Céfotaxime",
  "Ceftriaxone",
  "Ceftazidime",
  "Céfépime",
  "Imipénème",
  "Ertapénème",
  "Méropénème",
  "Aztréonam",
  "Gentamicine",
  "Amikacine",
  "Ciprofloxacine",
  "Lévofloxacine",
  "Ofloxacine",
  "Triméthoprime + sulfaméthoxazole",
  "Fosfomycine",
  "Nitrofurantoïne",
  "Colistine",
  "Pénicilline G",
  "Oxacilline",
  "Érythromycine",
  "Clindamycine",
  "Vancomycine",
  "Teicoplanine",
  "Linézolide",
  "Rifampicine",
  "Acide fusidique",
  "Tétracycline",
];

export const ORGANISM_SUGGESTIONS = [
  "Escherichia coli",
  "Klebsiella pneumoniae",
  "Proteus mirabilis",
  "Enterobacter cloacae",
  "Pseudomonas aeruginosa",
  "Acinetobacter baumannii",
  "Staphylococcus aureus",
  "Staphylococcus epidermidis",
  "Streptococcus pneumoniae",
  "Streptococcus agalactiae",
  "Enterococcus faecalis",
  "Candida albicans",
];

export type MicroReport = {
  specimen: string | null;
  macroscopy: string | null;
  microscopy: string | null;
  culture_status: "pending" | "negative" | "positive" | "contaminated";
  culture: string | null;
  conclusion: string | null;
};

export type MicroIsolate = {
  id: string;
  position: number;
  organism: string;
  quantity: string | null;
  comment: string | null;
  susceptibilities: {
    antibiotic: string;
    method: AstMethod;
    measure: number | null;
    interpretation: Interpretation;
  }[];
};

/** The report of a sample with its isolates and antibiograms, in a stable order (signature hash). */
export async function loadMicroReport(
  db: Db,
  sampleId: string,
): Promise<{ id: string; report: MicroReport; isolates: MicroIsolate[] } | null> {
  const { data: report } = await db
    .from("lab_micro_reports")
    .select("id,specimen,macroscopy,microscopy,culture_status,culture,conclusion")
    .eq("sample_id", sampleId)
    .maybeSingle();
  if (!report) return null;
  const { data: isolates } = await db
    .from("lab_micro_isolates")
    .select("id,position,organism,quantity,comment")
    .eq("report_id", report.id)
    .order("position", { ascending: true });
  const ids = ((isolates ?? []) as { id: string }[]).map((i) => i.id);
  const { data: ast } = ids.length
    ? await db
        .from("lab_micro_susceptibilities")
        .select("isolate_id,antibiotic,method,measure,interpretation")
        .in("isolate_id", ids)
    : { data: [] };
  const { id, ...fields } = report as MicroReport & { id: string };
  return {
    id,
    report: fields,
    isolates: ((isolates ?? []) as Omit<MicroIsolate, "susceptibilities">[])
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        ...i,
        susceptibilities: (
          (ast ?? []) as (MicroIsolate["susceptibilities"][number] & { isolate_id: string })[]
        )
          .filter((s) => s.isolate_id === i.id)
          .map(({ isolate_id: _i, ...s }) => ({
            ...s,
            measure: s.measure === null ? null : Number(s.measure),
          }))
          .sort((a, b) => a.antibiotic.localeCompare(b.antibiotic, "fr")),
      })),
  };
}

/**
 * Antibiogram table: one row per antibiotic, one column per isolate (a
 * report usually has one or two organisms).
 */
export function antibiogramMatrix(
  isolates: MicroIsolate[],
): { antibiotic: string; cells: (Interpretation | null)[] }[] {
  const names = [
    ...new Set(isolates.flatMap((i) => i.susceptibilities.map((s) => s.antibiotic))),
  ].sort((a, b) => a.localeCompare(b, "fr"));
  return names.map((antibiotic) => ({
    antibiotic,
    cells: isolates.map(
      (i) => i.susceptibilities.find((s) => s.antibiotic === antibiotic)?.interpretation ?? null,
    ),
  }));
}

export type MicroLabels = {
  title: string;
  patient: string;
  sample: string;
  date: string;
  specimen: string;
  macroscopy: string;
  microscopy: string;
  culture: string;
  culture_status: string;
  conclusion: string;
  isolate: string;
  quantity: string;
  antibiotic: string;
  legend: string;
  validate_note: string;
};

/** Printable microbiology report with the antibiogram (A4, HTML). */
export function microReportHtml(
  doc: {
    patient: string;
    sampleCode: string;
    date: string;
    report: MicroReport;
    isolates: MicroIsolate[];
    statusLabel: string;
  },
  L: MicroLabels,
  lang: DocLang,
  letterhead?: Letterhead | null,
): string {
  const r = doc.report;
  const block = (label: string, text: string | null) =>
    text ? `<h3>${escapeHtml(label)}</h3><p class="pre">${escapeHtml(text)}</p>` : "";
  const matrix = antibiogramMatrix(doc.isolates);
  const isolates = doc.isolates
    .map(
      (i) =>
        `<p><strong>${escapeHtml(L.isolate)} ${i.position}</strong> : <em class="ltr">${escapeHtml(i.organism)}</em>${
          i.quantity ? ` — ${escapeHtml(L.quantity)} <bdi>${escapeHtml(i.quantity)}</bdi>` : ""
        }${i.comment ? `<br />${escapeHtml(i.comment)}` : ""}</p>`,
    )
    .join("");
  const table = matrix.length
    ? `<table><thead><tr><th>${escapeHtml(L.antibiotic)}</th>${doc.isolates
        .map((i) => `<th class="c">${escapeHtml(L.isolate)} ${i.position}</th>`)
        .join("")}</tr></thead><tbody>${matrix
        .map(
          (m) =>
            `<tr><td>${escapeHtml(m.antibiotic)}</td>${m.cells
              .map((c) => `<td class="c${c === "R" ? " r" : ""}">${c ?? "—"}</td>`)
              .join("")}</tr>`,
        )
        .join("")}</tbody></table><p class="small">${escapeHtml(L.legend)}</p>`
    : "";
  return buildDocument({
    title: L.title,
    lang,
    css: `${letterhead ? letterheadCss(letterhead) : ""}
h3 { font-size: 11pt; margin: 5mm 0 1mm; }
.pre { white-space: pre-wrap; margin: 0; }
.c { text-align: center; width: 22mm; }
.r { font-weight: 700; }
.small { font-size: 8.5pt; color: #444; }
dl { display: grid; grid-template-columns: 40mm 1fr; gap: 1mm 4mm; }
dt { font-weight: 700; } dd { margin: 0; }`,
    body: `${letterhead ? letterheadHeader(letterhead) : ""}<h1>${escapeHtml(L.title)}</h1>
<dl><dt>${escapeHtml(L.patient)}</dt><dd><bdi>${escapeHtml(doc.patient)}</bdi></dd>
<dt>${escapeHtml(L.sample)}</dt><dd class="ltr">${escapeHtml(doc.sampleCode)}</dd>
<dt>${escapeHtml(L.date)}</dt><dd>${escapeHtml(doc.date)}</dd>
${r.specimen ? `<dt>${escapeHtml(L.specimen)}</dt><dd>${escapeHtml(r.specimen)}</dd>` : ""}</dl>
${block(L.macroscopy, r.macroscopy)}${block(L.microscopy, r.microscopy)}
<h3>${escapeHtml(L.culture)}</h3><p><strong>${escapeHtml(doc.statusLabel)}</strong></p>${r.culture ? `<p class="pre">${escapeHtml(r.culture)}</p>` : ""}
${isolates}${table}
${block(L.conclusion, r.conclusion)}
<p class="small">${escapeHtml(L.validate_note)}</p>
${letterhead ? letterheadFooter(letterhead) : ""}`,
  });
}
