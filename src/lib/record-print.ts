// Printed medical record of the patient (demande du porteur du projet, 16 oct.
// 2026): an A4 document organised like a medical summary — identity and
// allergies first, a table of contents, then one numbered section per part
// of the record, each as a table, most recent first. HTML printed by the
// browser (src/lib/print-document.ts), in the reader's language and direction.
import { buildDocument, escapeHtml, type DocLang } from "./print-document";
import { calcAge, formatDate } from "./format";
import { BRAND_MARK_SVG } from "./letterhead";
import type { PatientRecord, RecordSection } from "./patient-record";

type T = (key: string) => string;

const e = escapeHtml;
const dash = (v: string | null | undefined) => (v && v.trim() ? e(v) : "—");

/** Translation key of each section title (src/i18n/documents.ts). */
export const SECTION_TITLE: Record<RecordSection, string> = {
  history: "rec_sec_history",
  diagnoses: "rec_sec_diagnoses",
  visits: "rec_sec_visits",
  treatments: "rec_sec_treatments",
  vaccinations: "rec_sec_vaccinations",
  labs: "rec_sec_labs",
  imaging: "rec_sec_imaging",
  documents: "rec_sec_documents",
};

function table(head: string[], rows: string[][], numeric: number[] = []): string {
  const cls = (i: number) => (numeric.includes(i) ? ` class="num"` : "");
  return `<table><thead><tr>${head.map((h, i) => `<th${cls(i)}>${e(h)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${cls(i)}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function sectionBody(r: PatientRecord, s: RecordSection, t: T, lang: DocLang): string {
  const d = (v: string | null) => `<span class="nowrap">${e(formatDate(v, lang)) || "—"}</span>`;
  const empty = `<p class="empty">${e(t("rec_empty"))}</p>`;
  switch (s) {
    case "history":
      return r.history.length
        ? table(
            [t("rec_col_date"), t("rec_col_type"), t("rec_col_description"), t("rec_col_doctor")],
            r.history.map((h) => [
              d(h.date),
              e(t(h.type) || h.type),
              e(h.description),
              dash(h.doctor),
            ]),
          )
        : empty;
    case "diagnoses":
      return r.diagnoses.length
        ? table(
            [
              t("rec_col_date"),
              t("rec_col_diagnosis"),
              t("rec_col_certainty"),
              t("rec_col_doctor"),
            ],
            r.diagnoses.map((x) => [
              d(x.date),
              `${dash(lang === "ar" ? (x.name_ar ?? x.name_fr) : (x.name_fr ?? x.name_ar))}${x.is_primary ? ` <strong>(${e(t("rec_primary"))})</strong>` : ""}${x.notes ? `<div class="small">${e(x.notes)}</div>` : ""}`,
              e(t(`rec_cert_${x.certainty}`) || x.certainty),
              dash(x.doctor),
            ]),
          )
        : empty;
    case "visits":
      return r.visits.length
        ? r.visits
            .map(
              (v) => `<div class="card">
<div class="card-head">${d(v.date)}<span>${dash(v.doctor)}${v.specialty ? ` · ${e(v.specialty)}` : ""}</span></div>
<dl>${v.symptoms ? `<dt>${e(t("rec_symptoms"))}</dt><dd>${e(v.symptoms)}</dd>` : ""}${v.diagnosis ? `<dt>${e(t("rec_col_diagnosis"))}</dt><dd>${e(v.diagnosis)}</dd>` : ""}${v.notes ? `<dt>${e(t("rec_notes"))}</dt><dd>${e(v.notes)}</dd>` : ""}</dl>
</div>`,
            )
            .join("")
        : empty;
    case "treatments":
      return r.treatments.length
        ? table(
            [
              t("rec_col_date"),
              t("rec_col_medication"),
              t("rec_col_posology"),
              t("rec_col_doctor"),
            ],
            r.treatments.map((p) => [
              d(p.date),
              `<strong>${e(p.medication)}</strong>${p.revoked ? ` <span class="tag">${e(t("rec_revoked"))}</span>` : ""}${p.notes ? `<div class="small">${e(p.notes)}</div>` : ""}`,
              [p.dosage, p.frequency, p.duration]
                .filter(Boolean)
                .map((x) => `<bdi>${e(x)}</bdi>`)
                .join(" · ") || "—",
              dash(p.doctor),
            ]),
          )
        : empty;
    case "vaccinations":
      return r.vaccinations.length
        ? table(
            [t("rec_col_date"), t("rec_col_vaccine"), t("rec_col_lot"), t("rec_notes")],
            r.vaccinations.map((v) => [
              d(v.date),
              e(v.vaccine),
              v.lot_number ? `<span class="ltr">${e(v.lot_number)}</span>` : "—",
              dash(v.notes),
            ]),
          )
        : empty;
    case "labs":
      return r.labs.length
        ? r.labs
            .map(
              (l) => `<div class="card">
<div class="card-head"><strong>${e(l.test_type)}</strong><span>${d(l.collected_at)}${l.lab ? ` · ${e(l.lab)}` : ""}</span></div>
${
  l.results.length
    ? table(
        [t("rec_col_analyte"), t("rec_col_result"), t("rec_col_reference")],
        l.results.map((x) => {
          const abnormal = x.flag && x.flag !== "N";
          const ref =
            x.ref_text ??
            (x.ref_low != null || x.ref_high != null
              ? `${x.ref_low ?? ""} – ${x.ref_high ?? ""}`
              : "");
          return [
            e(x.analyte),
            `<span class="ltr${abnormal ? " abn" : ""}">${e(x.value)}${x.unit ? ` ${e(x.unit)}` : ""}${abnormal ? ` (${e(x.flag ?? "")})` : ""}</span>`,
            ref ? `<span class="ltr">${e(ref)}</span>` : "—",
          ];
        }),
      )
    : `<p class="empty">${e(t("rec_no_results"))}</p>`
}
</div>`,
            )
            .join("")
        : empty;
    case "imaging":
      return r.imaging.length
        ? table(
            [
              t("rec_col_date"),
              t("rec_col_modality"),
              t("rec_col_description"),
              t("rec_col_images"),
            ],
            r.imaging.map((i) => [
              d(i.date),
              i.modality ? `<span class="ltr">${e(i.modality)}</span>` : "—",
              dash(i.description),
              String(i.instances),
            ]),
            [3],
          )
        : empty;
    case "documents":
      return r.documents.length
        ? `${table(
            [t("rec_col_date"), t("rec_col_document"), t("rec_col_category")],
            r.documents.map((f) => [d(f.date), `<bdi>${e(f.file_name)}</bdi>`, dash(f.category)]),
          )}<p class="small">${e(t("rec_documents_note"))}</p>`
        : empty;
  }
}

export function recordHtml(
  r: PatientRecord,
  t: T,
  lang: DocLang,
  opts: { sharedBy?: string | null } = {},
): string {
  const p = r.patient;
  const age = p.date_of_birth ? calcAge(p.date_of_birth) : null;
  const generated = formatDate(r.generated_at, lang);
  const identity: [string, string][] = [
    [t("rec_name"), `<strong>${e(p.full_name)}</strong>`],
    [
      t("rec_birth"),
      p.date_of_birth
        ? `${e(formatDate(p.date_of_birth, lang))}${age != null ? ` (${e(t("rec_age").replace("{age}", String(age)))})` : ""}`
        : "—",
    ],
    [t("rec_sex"), p.gender ? e(t(p.gender) || p.gender) : "—"],
    [t("rec_blood"), p.blood_type ? `<span class="ltr">${e(p.blood_type)}</span>` : "—"],
    [t("rec_phone"), p.phone ? `<span class="ltr">${e(p.phone)}</span>` : "—"],
    [t("rec_address"), dash(p.address)],
  ];
  const toc = r.sections
    .map(
      (s, i) =>
        `<li><span>${i + 1}. ${e(t(SECTION_TITLE[s]))}</span><span class="dots"></span><span>${r[s].length}</span></li>`,
    )
    .join("");
  const sections = r.sections
    .map(
      (s, i) =>
        `<section><h2>${i + 1}. ${e(t(SECTION_TITLE[s]))}</h2>${sectionBody(r, s, t, lang)}</section>`,
    )
    .join("");
  return buildDocument({
    title: `${t("rec_title")} — ${p.full_name}`,
    lang,
    margin: "14mm 14mm 18mm",
    css: `:root { --accent: #1d4e89; }
@page { @bottom-center { content: counter(page) " / " counter(pages); font-size: 8pt; color: #666; } }
.top { display: flex; align-items: center; gap: 4mm; border-bottom: 0.6mm solid var(--accent); padding-bottom: 3mm; }
.top h1 { color: var(--accent); margin: 0; }
.top .meta { margin-inline-start: auto; text-align: end; font-size: 8.5pt; color: #444; }
.conf { margin: 3mm 0; padding: 2mm 3mm; background: #f4f6f9; font-size: 8.5pt; border-inline-start: 1mm solid var(--accent); }
.identity { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.5mm 6mm; margin: 4mm 0; }
.identity div { display: flex; gap: 2mm; } .identity dt { color: #555; min-width: 32mm; } .identity dd { margin: 0; }
.allergy { border: 0.5mm solid #9c3d1f; color: #7a2e16; padding: 2mm 3mm; margin: 3mm 0; }
.toc { list-style: none; padding: 0; margin: 2mm 0 4mm; columns: 2; font-size: 9.5pt; }
.toc li { display: flex; gap: 2mm; break-inside: avoid; } .toc .dots { flex: 1; border-bottom: 0.2mm dotted #999; margin-bottom: 1mm; }
section { margin-top: 6mm; }
h2 { color: var(--accent); font-size: 12.5pt; border-bottom: 0.3mm solid #ccc; padding-bottom: 1mm; margin: 0 0 2.5mm; break-after: avoid; }
tr, .card { break-inside: avoid; }
thead { display: table-header-group; }
.card { border: 0.3mm solid #ddd; border-radius: 1.5mm; padding: 2mm 3mm; margin-bottom: 2.5mm; }
.card-head { display: flex; justify-content: space-between; gap: 3mm; margin-bottom: 1.5mm; }
.card table { margin-top: 1mm; }
dl { display: grid; grid-template-columns: 30mm 1fr; gap: 1mm 3mm; margin: 0; } dt { font-weight: 700; } dd { margin: 0; white-space: pre-wrap; }
.small { font-size: 8.5pt; color: #555; margin-top: 0.5mm; }
.empty { color: #777; font-style: italic; margin: 0; }
.tag { font-size: 8pt; border: 0.2mm solid #9c3d1f; color: #7a2e16; padding: 0 1mm; border-radius: 1mm; }
.abn { font-weight: 700; }
.nowrap { white-space: nowrap; }
.end { margin-top: 8mm; padding-top: 2mm; border-top: 0.3mm solid #bbb; font-size: 8pt; color: #555; }`,
    body: `<div class="top">${BRAND_MARK_SVG}<div><h1>${e(t("rec_title"))}</h1><div class="small">MediLink</div></div>
<div class="meta">${e(t("rec_generated_on"))} ${e(generated)}${opts.sharedBy ? `<br />${e(opts.sharedBy)}` : ""}</div></div>
<div class="conf">${e(t("rec_confidential"))}</div>
<dl class="identity">${identity.map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>
<div class="allergy"><strong>${e(t("rec_allergies"))} :</strong> ${p.allergies.length ? p.allergies.map((a) => `<bdi>${e(a)}</bdi>`).join(" · ") : e(t("rec_allergies_none"))}</div>
<h2>${e(t("rec_contents"))}</h2>
<ol class="toc">${toc}</ol>
${sections}
<div class="end">${e(t("rec_disclaimer"))}</div>`,
  });
}
