// Letterheads of printed documents (demande du porteur du projet, 16 oct.
// 2026): designed by the clinic, the laboratory or the pharmacy; everything
// they type is escaped, colours stay legible, logos are plain images.
import { loadTs, check, done } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";
import { readFileSync } from "node:fs";

const lh = await loadTs("src/lib/letterhead.ts");
const docs = await loadTs("src/lib/branded-documents.ts");
const packs = await computePacks();
const t = (lang) => (k) => packs[lang][k] ?? k;

// Contrast on white paper (WCAG relative luminance).
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (hex) => 1.05 / (lum(hex) + 0.05);
check(
  "accents: every colour at 4.5:1 or more on white",
  Object.values(lh.ACCENTS).every((c) => ratio(c) >= 4.5),
);
const sql = readFileSync(
  new URL("../../supabase/migrations/20261016120000_document_letterheads.sql", import.meta.url),
  "utf8",
);
check(
  "accents: same list in the table constraint",
  Object.keys(lh.ACCENTS).every((a) => sql.includes(`'${a}'`)),
);

check(
  "logo: http(s) image kept",
  lh.safeLogoUrl("https://x.supabase.co/storage/v1/object/public/clinic-media/u/l.png") !== null,
);
check(
  "logo: javascript:, data: and quotes refused",
  [
    `javascript:alert(1)`,
    `data:image/svg+xml,<svg onload=alert(1)>`,
    `https://x/"onerror="alert(1)`,
  ].every((u) => lh.safeLogoUrl(u) === null),
);

const evil = {
  org_name: "<script>alert(1)</script> Clinique",
  footer_text: "Ligne 1\n<b>Ligne 2</b>",
  logo_url: "javascript:alert(1)",
  accent: "lapis",
};
const head = lh.letterheadHeader(evil) + lh.letterheadFooter(evil);
check(
  "header: typed text escaped",
  !head.includes("<script>") && !head.includes("<b>") && head.includes("&lt;script&gt;"),
);
check(
  "header: unsafe logo replaced by the MediLink mark",
  !head.includes("javascript:") && head.includes("<svg"),
);
check(
  "header: footer keeps line breaks",
  head.includes("<bdi>Ligne 1</bdi><br /><bdi>&lt;b&gt;Ligne 2&lt;/b&gt;</bdi>"),
);
check("css: accent colour applied", lh.letterheadCss(evil).includes(lh.ACCENTS.lapis));
const cleaned = lh.cleanLetterhead({
  org_name: "  A  ",
  subtitle: "",
  logo_url: "data:x",
  header_text: "x".repeat(900),
});
check(
  "clean: trimmed, empty to null, bounded, unsafe logo dropped",
  cleaned.org_name === "A" &&
    cleaned.subtitle === null &&
    cleaned.logo_url === null &&
    cleaned.header_text.length === 600,
);

// Prescription
const doctor = {
  full_name: "Dr Haddad",
  specialty: "Cardiologie",
  prescription_header: "Sur rendez-vous",
  prescription_footer: "Urgences : 021",
};
const own = docs.prescriptionLetterhead(null, doctor);
check(
  "prescription: without clinic letterhead, the doctor's settings",
  own.org_name === "Dr Haddad" && own.footer_text === "Urgences : 021",
);
const clinic = { org_name: "Clinique El Amel", footer_text: null, accent: "emerald" };
const merged = docs.prescriptionLetterhead(clinic, doctor);
check(
  "prescription: clinic letterhead, doctor's texts fill the gaps",
  merged.org_name === "Clinique El Amel" && merged.footer_text === "Urgences : 021",
);
const rx = docs.prescriptionHtml(
  {
    clinic,
    doctor,
    patient: { full_name: "يوسف <i>", gender: "male" },
    lines: [{ medication: "Amlodipine", dosage: "5 mg" }],
    qrDataUrl: "javascript:x",
    date: "2026-10-16",
  },
  t("ar"),
  "ar",
);
check(
  "prescription: Arabic, A5, clinic then doctor",
  rx.includes('dir="rtl"') &&
    rx.includes("size: A5") &&
    rx.indexOf("Clinique El Amel") < rx.indexOf("Dr Haddad"),
);
check(
  "prescription: patient escaped, only PNG data URIs as QR",
  rx.includes("&lt;i&gt;") && !rx.includes("javascript:x"),
);

// Pharmacy slip and editor samples
const slip = docs.dispenseSlipHtml(
  {
    pharmacy: { org_name: "Pharmacie du Centre", registration: "Agrément 16/123" },
    patient_name: "Amina",
    lines: [{ medication: "Amoxicilline", status: "partial" }],
    date: "2026-10-16",
  },
  t("fr"),
  "fr",
);
check(
  "slip: pharmacy letterhead and partial status",
  slip.includes("Pharmacie du Centre") &&
    slip.includes("Agrément 16/123") &&
    slip.includes(packs.fr.rx_partially_dispensed),
);
for (const kind of ["prescription", "lab", "pharmacy"]) {
  const html = docs.letterheadSample(kind, { org_name: "Org X" }, t("en"), "en");
  check(
    `sample ${kind}: shows the letterhead`,
    html.includes("Org X") && html.startsWith("<!doctype html>"),
  );
}
const used = [
  ...new Set(
    [
      ...readFileSync(
        new URL("../../src/lib/branded-documents.ts", import.meta.url),
        "utf8",
      ).matchAll(/t\("([a-z0-9_]+)"\)/g),
    ].map((m) => m[1]),
  ),
];
check(
  "labels: translated in fr, ar, en",
  used.length > 10 && ["fr", "ar", "en"].every((l) => used.every((k) => packs[l][k])),
);

// A database row (text columns) becomes a Letterhead: unknown values dropped.
const fromRow = lh.letterheadFromRow({
  org_name: "Clinique",
  logo_position: "center",
  accent: "lapis",
});
check(
  "row: known position and accent kept",
  fromRow.logo_position === "center" && fromRow.accent === "lapis",
);
const odd = lh.letterheadFromRow({ org_name: "Clinique", logo_position: "left", accent: "pink" });
check(
  "row: unknown position and accent dropped",
  odd.logo_position === null && odd.accent === null && odd.org_name === "Clinique",
);
check("row: no row, no letterhead", lh.letterheadFromRow(null) === null);

done();
