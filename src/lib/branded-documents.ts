// Documents carrying the letterhead designed by the organisation (demande du
// porteur du projet, 16 oct. 2026): the prescription (clinic, else the
// doctor's own settings), the pharmacy's dispensing slip, and the sample
// documents shown live in the letterhead editor. Pure HTML builders
// (tests/unit/letterhead.test.mjs), printed by src/lib/print-document.ts.
import {
  INVOICE_LABEL_KEYS,
  buildDocument,
  escapeHtml,
  invoiceHtml,
  type DocLang,
} from "./print-document";
import { calcAge, formatDate, formatDateTime } from "./format";
import {
  letterheadCss,
  letterheadFooter,
  letterheadHeader,
  type Letterhead,
  type LetterheadKind,
} from "./letterhead";

type T = (key: string) => string;
const e = escapeHtml;

// ---------------- Prescription ----------------

export type PrescriberInfo = {
  full_name?: string | null;
  specialty?: string | null;
  clinic_name?: string | null;
  clinic_address?: string | null;
  phone?: string | null;
  prescription_header?: string | null;
  prescription_footer?: string | null;
};

/**
 * Letterhead of a prescription: the clinic's, completed by the doctor's own
 * header and footer texts when the clinic left them empty; without a clinic
 * letterhead, the doctor's settings (/settings/prescription) as before.
 */
export function prescriptionLetterhead(
  clinic: Letterhead | null | undefined,
  doctor: PrescriberInfo | null | undefined,
): Letterhead {
  if (clinic)
    return {
      ...clinic,
      header_text: clinic.header_text || doctor?.prescription_header || null,
      footer_text: clinic.footer_text || doctor?.prescription_footer || null,
    };
  return {
    org_name: doctor?.full_name ?? null,
    subtitle: doctor?.specialty ?? null,
    address: [doctor?.clinic_name, doctor?.clinic_address].filter(Boolean).join("\n") || null,
    phone: doctor?.phone ?? null,
    header_text: doctor?.prescription_header ?? null,
    footer_text: doctor?.prescription_footer ?? null,
    accent: "ink",
  };
}

export type PrescriptionDoc = {
  /** Clinic letterhead, if the clinic designed one. */
  clinic?: Letterhead | null;
  doctor?: PrescriberInfo | null;
  patient: { full_name: string; date_of_birth?: string | null; gender?: string | null };
  lines: {
    medication: string;
    dosage?: string | null;
    frequency?: string | null;
    duration?: string | null;
    notes?: string | null;
  }[];
  qrDataUrl?: string | null;
  date: Date | string;
};

export function prescriptionHtml(doc: PrescriptionDoc, t: T, lang: DocLang): string {
  const lh = prescriptionLetterhead(doc.clinic, doc.doctor);
  // Under a clinic's letterhead, the prescribing doctor is named below it.
  const extra = doc.clinic
    ? `<strong>${e(doc.doctor?.full_name || t("doctor"))}</strong>${doc.doctor?.specialty ? ` · ${e(doc.doctor.specialty)}` : ""}`
    : "";
  const age = calcAge(doc.patient.date_of_birth);
  const cell = (v: string | null | undefined) => (v ? `<bdi>${e(v)}</bdi>` : "—");
  const notes = doc.lines.filter((l) => l.notes);
  const qr =
    doc.qrDataUrl && doc.qrDataUrl.startsWith("data:image/png;base64,")
      ? `<div class="qr"><img src="${doc.qrDataUrl}" alt="" /><div>${e(t("rx_qr_caption"))}</div></div>`
      : "<span></span>";
  return buildDocument({
    title: t("prescription"),
    lang,
    page: "A5",
    margin: "10mm",
    css: `${letterheadCss(lh)}
.rx-title { text-align: center; font-size: 17pt; font-weight: 700; text-decoration: underline; margin: 5mm 0 4mm; }
.pt { display: grid; grid-template-columns: 1fr auto; gap: 1mm 4mm; margin-bottom: 4mm; }
.rx th, .rx td { border: 0.3mm solid #444; } .rx th { background: #f0f0f0; }
.notes { margin-top: 4mm; font-size: 9.5pt; } .notes ul { margin: 1mm 0; padding-inline-start: 5mm; }
.sign { margin-top: 10mm; display: flex; justify-content: space-between; align-items: flex-end; }
.qr { text-align: center; font-size: 7pt; color: #555; } .qr img { width: 26mm; height: 26mm; }
.sig { border-top: 0.3mm solid #444; padding: 1.5mm 12mm 0; }`,
    body: `${letterheadHeader(lh, extra)}
<div class="rx-title">${e(t("prescription"))}</div>
<div class="pt">
<div><strong>${e(t("patient_name"))} :</strong> ${e(doc.patient.full_name)}</div>
<div><strong>${e(t("date"))} :</strong> ${e(formatDate(doc.date, lang))}</div>
${age != null ? `<div><strong>${e(t("age"))} :</strong> ${age}</div>` : ""}
${doc.patient.gender ? `<div><strong>${e(t("gender"))} :</strong> ${e(t(doc.patient.gender))}</div>` : ""}
</div>
<table class="rx"><thead><tr><th>${e(t("medication"))}</th><th>${e(t("dosage"))}</th><th>${e(t("frequency"))}</th><th>${e(t("duration"))}</th></tr></thead>
<tbody>${doc.lines.map((l) => `<tr><td><strong>${e(l.medication)}</strong></td><td>${cell(l.dosage)}</td><td>${cell(l.frequency)}</td><td>${cell(l.duration)}</td></tr>`).join("")}</tbody></table>
${notes.length ? `<div class="notes"><strong>${e(t("notes"))} :</strong><ul>${notes.map((l) => `<li><strong>${e(l.medication)} :</strong> ${e(l.notes)}</li>`).join("")}</ul></div>` : ""}
<div class="sign">${qr}<div class="sig">${e(t("signature"))}</div></div>
${letterheadFooter(lh)}`,
  });
}

// ---------------- Pharmacy dispensing slip ----------------

export type DispenseSlipDoc = {
  pharmacy?: Letterhead | null;
  patient_name: string;
  doctor_name?: string | null;
  lines: {
    medication: string;
    dosage?: string | null;
    frequency?: string | null;
    duration?: string | null;
    status: string | null;
    dispensed_at?: string | null;
  }[];
  date: Date | string;
};

export function dispenseSlipHtml(doc: DispenseSlipDoc, t: T, lang: DocLang): string {
  const lh = doc.pharmacy ?? { accent: "ink" as const };
  const status = (s: string | null) =>
    s === "dispensed"
      ? t("rx_dispensed")
      : s === "partial"
        ? t("rx_partially_dispensed")
        : t("lh_not_dispensed");
  return buildDocument({
    title: t("lh_slip_title"),
    lang,
    page: "A5",
    margin: "10mm",
    css: `${letterheadCss(lh)}
.slip-title { text-align: center; font-size: 15pt; font-weight: 700; margin: 5mm 0 4mm; }
.meta { display: grid; grid-template-columns: 1fr auto; gap: 1mm 4mm; margin-bottom: 4mm; }
.slip th, .slip td { border: 0.3mm solid #444; } .slip th { background: #f0f0f0; }
.stamp { margin-top: 12mm; text-align: end; } .stamp span { border-top: 0.3mm solid #444; padding: 1.5mm 10mm 0; }`,
    body: `${letterheadHeader(lh)}
<div class="slip-title">${e(t("lh_slip_title"))}</div>
<div class="meta">
<div><strong>${e(t("patient_name"))} :</strong> ${e(doc.patient_name)}</div>
<div><strong>${e(t("date"))} :</strong> ${e(formatDate(doc.date, lang))}</div>
${doc.doctor_name ? `<div><strong>${e(t("lh_prescriber"))} :</strong> ${e(doc.doctor_name)}</div>` : ""}
</div>
<table class="slip"><thead><tr><th>${e(t("medication"))}</th><th>${e(t("dosage"))}</th><th>${e(t("lh_col_status"))}</th></tr></thead>
<tbody>${doc.lines
      .map(
        (l) =>
          `<tr><td><strong>${e(l.medication)}</strong>${l.frequency || l.duration ? `<div><bdi>${e([l.frequency, l.duration].filter(Boolean).join(" · "))}</bdi></div>` : ""}</td><td>${l.dosage ? `<bdi>${e(l.dosage)}</bdi>` : "—"}</td><td>${e(status(l.status))}${l.dispensed_at ? `<div style="font-size:8pt">${e(formatDateTime(l.dispensed_at, lang))}</div>` : ""}</td></tr>`,
      )
      .join("")}</tbody></table>
<div class="stamp"><span>${e(t("lh_stamp"))}</span></div>
${letterheadFooter(lh)}`,
  });
}

// ---------------- Live preview of the editor ----------------

/** Example document of each kind, with fictitious data, for the editor. */
export function letterheadSample(
  kind: LetterheadKind,
  lh: Letterhead,
  t: T,
  lang: DocLang,
): string {
  const today = new Date();
  const patient = t("lh_sample_patient");
  if (kind === "prescription")
    return prescriptionHtml(
      {
        clinic: lh,
        doctor: { full_name: t("lh_sample_doctor"), specialty: t("lh_sample_specialty") },
        patient: { full_name: patient, date_of_birth: "1985-04-12", gender: "female" },
        lines: [
          {
            medication: "Amoxicilline 1 g",
            dosage: t("lh_sample_dose"),
            frequency: t("lh_sample_freq2"),
            duration: t("lh_sample_dur7"),
          },
          {
            medication: "Paracétamol 1 g",
            dosage: t("lh_sample_dose"),
            frequency: t("lh_sample_freq3"),
            duration: t("lh_sample_dur5"),
          },
        ],
        date: today,
      },
      t,
      lang,
    );
  if (kind === "pharmacy")
    return dispenseSlipHtml(
      {
        pharmacy: lh,
        patient_name: patient,
        doctor_name: t("lh_sample_doctor"),
        lines: [
          {
            medication: "Amoxicilline 1 g",
            dosage: t("lh_sample_dose"),
            frequency: t("lh_sample_freq2"),
            status: "dispensed",
          },
          {
            medication: "Paracétamol 1 g",
            dosage: t("lh_sample_dose"),
            frequency: t("lh_sample_freq3"),
            status: "partial",
          },
        ],
        date: today,
      },
      t,
      lang,
    );
  return invoiceHtml(
    {
      invoice_number: "INV-2026-0001",
      patient_name: patient,
      created_at: today.toISOString(),
      items: [
        { code: "B1", label: t("lh_sample_test1"), quantity: 1, unit_price: 800, line_total: 800 },
        {
          code: "B2",
          label: t("lh_sample_test2"),
          quantity: 1,
          unit_price: 1200,
          line_total: 1200,
        },
      ],
      subtotal: 2000,
      tax: 0,
      total: 2000,
      currency: "DZD",
      status: "paid",
    },
    Object.fromEntries(INVOICE_LABEL_KEYS.map((k) => [k, t(k)])),
    lang,
    formatDate(today, lang),
    lh,
  );
}
