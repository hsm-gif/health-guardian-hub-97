// Blood group card (docs/LABORATOIRE-PLAN.md, L6): notation of the group and
// phenotype, and the printed card (CR80 credit-card size, 85.6 x 54 mm, for
// card printers or cut from a sheet) and its A4 version. Pure functions,
// tested in tests/unit/lab.test.mjs. Medical content « à valider par un
// biologiste ».
import { buildDocument, escapeHtml, type DocLang, type Labels } from "../print-document";
import { letterheadCss, letterheadFooter, letterheadHeader, type Letterhead } from "../letterhead";

export type Sign = "pos" | "neg" | null;

export type BloodGroupCard = {
  card_number: string;
  status: "definitive" | "provisional";
  abo: "A" | "B" | "AB" | "O";
  rhd: "pos" | "neg" | "weak";
  rh_c_upper: Sign;
  rh_c: Sign;
  rh_e_upper: Sign;
  rh_e: Sign;
  kel1: Sign;
  antibody_screen: "neg" | "pos" | null;
  antibody_identity: string | null;
  antibody_screen_at: string | null;
  patient_name: string;
  patient_birth_date: string | null;
  patient_sex: string | null;
  issued_at: string;
  revoked_at: string | null;
};

/** Labels the caller translates with t() (see BLOOD_CARD_LABEL_KEYS). */
export const BLOOD_CARD_LABEL_KEYS = [
  "bg_card_title",
  "bg_definitive",
  "bg_provisional",
  "bg_provisional_note",
  "bg_revoked",
  "bg_patient",
  "bg_born",
  "bg_group",
  "bg_phenotype",
  "bg_rai",
  "bg_rai_neg",
  "bg_rai_pos",
  "bg_rai_none",
  "bg_card_number",
  "bg_issued",
  "bg_determinations",
  "bg_biologist",
  "bg_bedside",
  "bg_rhd_pos",
  "bg_rhd_neg",
  "bg_rhd_weak",
] as const;

const SIGN = { pos: "+", neg: "−" } as const;

/** "A", "AB"… with RH1: "A RhD+", "O RhD−", "B RhD faible" (label from the caller). */
export function groupText(card: Pick<BloodGroupCard, "abo" | "rhd">, labels: Labels): string {
  return `${card.abo} ${labels[`bg_rhd_${card.rhd}`] ?? ""}`.trim();
}

/** Short form for the big print: "A+", "O−", "B D faible". */
export function groupShort(card: Pick<BloodGroupCard, "abo" | "rhd">, weakLabel = "D?"): string {
  return card.rhd === "weak" ? `${card.abo} ${weakLabel}` : `${card.abo}${SIGN[card.rhd]}`;
}

/** "C+ c+ E− e+ K−" (RH2 RH4 RH3 RH5 KEL1); antigens not tested are left out. */
export function phenotypeText(
  card: Pick<BloodGroupCard, "rh_c_upper" | "rh_c" | "rh_e_upper" | "rh_e" | "kel1">,
): string {
  const parts: [string, Sign][] = [
    ["C", card.rh_c_upper],
    ["c", card.rh_c],
    ["E", card.rh_e_upper],
    ["e", card.rh_e],
    ["K", card.kel1],
  ];
  return parts
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}${SIGN[v!]}`)
    .join(" ");
}

/**
 * Agreement of two determinations: same ABO and RH1, and no antigen positive
 * in one and negative in the other (mirrors blood_group_concordant in SQL).
 */
export function concordant(
  a: Pick<BloodGroupCard, "abo" | "rhd" | "rh_c_upper" | "rh_c" | "rh_e_upper" | "rh_e" | "kel1">,
  b: Pick<BloodGroupCard, "abo" | "rhd" | "rh_c_upper" | "rh_c" | "rh_e_upper" | "rh_e" | "kel1">,
): boolean {
  if (a.abo !== b.abo || a.rhd !== b.rhd) return false;
  return (["rh_c_upper", "rh_c", "rh_e_upper", "rh_e", "kel1"] as const).every(
    (k) => !a[k] || !b[k] || a[k] === b[k],
  );
}

function raiText(card: BloodGroupCard, labels: Labels, date: (iso: string) => string): string {
  if (!card.antibody_screen) return labels.bg_rai_none;
  const when = card.antibody_screen_at ? ` (${date(card.antibody_screen_at)})` : "";
  return card.antibody_screen === "pos"
    ? `${labels.bg_rai_pos}${card.antibody_identity ? ` : ${card.antibody_identity}` : ""}${when}`
    : `${labels.bg_rai_neg}${when}`;
}

const CARD_CSS = `
body { font-size: 6.6pt; line-height: 1.25; }
.card { position: relative; width: 85.6mm; height: 54mm; padding: 3mm 3.5mm; overflow: hidden; }
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 2mm; }
.lab { font-weight: 700; font-size: 7pt; max-width: 52mm; }
.title { font-weight: 700; font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.2mm; margin-top: 0.6mm; }
.status { border: 0.3mm solid #000; padding: 0.3mm 1.2mm; font-weight: 700; white-space: nowrap; }
.status.prov { background: #000; color: #fff; }
.mid { display: flex; align-items: center; gap: 3mm; margin-top: 1.5mm; }
.big { font-size: 26pt; font-weight: 800; line-height: 1; min-width: 20mm; text-align: center; border: 0.5mm solid #000; border-radius: 1.5mm; padding: 1mm 1.5mm; }
.who b { font-size: 8pt; }
.row { margin-top: 0.4mm; }
.foot { position: absolute; bottom: 2.4mm; inset-inline: 3.5mm; display: flex; justify-content: space-between; align-items: flex-end; gap: 2mm; font-size: 5.6pt; }
.qr img { width: 12mm; height: 12mm; display: block; }
.revoked { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 18pt; font-weight: 800; color: #b00; transform: rotate(-18deg); opacity: 0.75; }
`;

/** The card, CR80 format, for a card printer or the browser. */
export function bloodCardHtml(
  card: BloodGroupCard,
  opts: {
    labels: Labels;
    lang: DocLang;
    labName: string;
    biologist: string;
    qrDataUrl: string;
    date: (iso: string) => string;
  },
): string {
  const { labels: L, date } = opts;
  const e = escapeHtml;
  const prov = card.status === "provisional";
  const body = `<div class="card">
  <div class="top">
    <div><div class="lab">${e(opts.labName)}</div><div class="title">${e(L.bg_card_title)}</div></div>
    <div class="status${prov ? " prov" : ""}">${e(prov ? L.bg_provisional : L.bg_definitive)}</div>
  </div>
  <div class="mid">
    <div class="big ltr">${e(groupShort(card, L.bg_rhd_weak))}</div>
    <div class="who">
      <div><b>${e(card.patient_name)}</b></div>
      ${card.patient_birth_date ? `<div class="row">${e(L.bg_born)} <span class="ltr">${e(date(card.patient_birth_date))}</span></div>` : ""}
      <div class="row">${e(L.bg_group)} : <b>${e(groupText(card, L))}</b></div>
      ${phenotypeText(card) ? `<div class="row">${e(L.bg_phenotype)} : <span class="ltr">${e(phenotypeText(card))}</span></div>` : ""}
      <div class="row">${e(L.bg_rai)} : ${e(raiText(card, L, date))}</div>
    </div>
  </div>
  <div class="foot">
    <div>
      <div>${e(L.bg_card_number)} <span class="ltr">${e(card.card_number)}</span> · ${e(L.bg_issued)} <span class="ltr">${e(date(card.issued_at))}</span></div>
      <div>${e(L.bg_biologist)} : ${e(opts.biologist)}</div>
      <div>${e(prov ? L.bg_provisional_note : L.bg_bedside)}</div>
    </div>
    <div class="qr"><img src="${opts.qrDataUrl.startsWith("data:image/png;base64,") ? opts.qrDataUrl : ""}" alt="" /></div>
  </div>
  ${card.revoked_at ? `<div class="revoked">${e(L.bg_revoked)}</div>` : ""}
</div>`;
  return buildDocument({
    title: `${L.bg_card_title} ${card.card_number}`,
    lang: opts.lang,
    page: "85.6mm 54mm",
    margin: "0",
    css: CARD_CSS,
    body,
  });
}

/** A4 version, with the letterhead and the determinations it rests on. */
export function bloodGroupA4Html(
  card: BloodGroupCard,
  determinations: {
    performed_at: string;
    sample_code: string;
    technique: string;
    abo: string;
    rhd: string;
  }[],
  opts: {
    labels: Labels;
    techniqueLabel: (t: string) => string;
    lang: DocLang;
    biologist: string;
    date: (iso: string) => string;
    letterhead?: Letterhead | null;
  },
): string {
  const { labels: L, date } = opts;
  const e = escapeHtml;
  const rows = determinations
    .map(
      (d) =>
        `<tr><td class="ltr">${e(date(d.performed_at))}</td><td class="ltr">${e(d.sample_code)}</td><td>${e(opts.techniqueLabel(d.technique))}</td><td class="ltr"><b>${e(groupShort({ abo: d.abo as BloodGroupCard["abo"], rhd: d.rhd as BloodGroupCard["rhd"] }, L.bg_rhd_weak))}</b></td></tr>`,
    )
    .join("");
  const body = `${opts.letterhead ? letterheadHeader(opts.letterhead) : ""}
<h1>${e(L.bg_card_title)} — ${e(card.status === "provisional" ? L.bg_provisional : L.bg_definitive)}</h1>
${card.revoked_at ? `<p><b>${e(L.bg_revoked)}</b></p>` : ""}
<table>
<tr><th>${e(L.bg_patient)}</th><td><b>${e(card.patient_name)}</b>${card.patient_birth_date ? ` — ${e(L.bg_born)} <span class="ltr">${e(date(card.patient_birth_date))}</span>` : ""}</td></tr>
<tr><th>${e(L.bg_group)}</th><td><b style="font-size:16pt">${e(groupText(card, L))}</b></td></tr>
<tr><th>${e(L.bg_phenotype)}</th><td class="ltr">${e(phenotypeText(card) || "—")}</td></tr>
<tr><th>${e(L.bg_rai)}</th><td>${e(raiText(card, L, date))}</td></tr>
<tr><th>${e(L.bg_card_number)}</th><td class="ltr">${e(card.card_number)} · ${e(date(card.issued_at))}</td></tr>
</table>
<h2 style="font-size:12pt;margin-top:6mm">${e(L.bg_determinations)}</h2>
<table><tbody>${rows}</tbody></table>
<p style="margin-top:6mm">${e(L.bg_biologist)} : <b>${e(opts.biologist)}</b></p>
<p style="margin-top:4mm">${e(card.status === "provisional" ? L.bg_provisional_note : L.bg_bedside)}</p>
${opts.letterhead ? letterheadFooter(opts.letterhead) : ""}`;
  return buildDocument({
    title: `${L.bg_card_title} ${card.card_number}`,
    lang: opts.lang,
    css: opts.letterhead ? letterheadCss(opts.letterhead) : "",
    body,
  });
}
