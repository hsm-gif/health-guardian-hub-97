// Subcontracting (docs/LABORATOIRE-PLAN.md, L9): tests sent to a partner
// laboratory. The transmission slip goes with the tubes; the partner's
// results are entered on return and stay tied to the referral, so that the
// report names the lab that performed them.

import { buildDocument, escapeHtml, type DocLang } from "../print-document";
import { letterheadCss, letterheadFooter, letterheadHeader, type Letterhead } from "../letterhead";

export type ReferralStatus = "prepared" | "sent" | "received" | "cancelled";

/** Allowed next statuses: prepared → sent → received; cancelled before receipt. */
export function nextStatuses(status: ReferralStatus): ReferralStatus[] {
  if (status === "prepared") return ["sent", "cancelled"];
  if (status === "sent") return ["received", "cancelled"];
  return [];
}

/** Tests of a sample that can still be referred (not already in an open referral). */
export function referableTests(
  requested: string[],
  referrals: { test_ids: string[]; status: ReferralStatus }[],
): string[] {
  const taken = new Set(
    referrals.filter((r) => r.status !== "cancelled").flatMap((r) => r.test_ids),
  );
  return requested.filter((id) => !taken.has(id));
}

export type ReferralSlipLabels = {
  title: string;
  partner: string;
  contact: string;
  sample: string;
  patient: string;
  collected: string;
  tests: string;
  notes: string;
  sent_by: string;
  received_by: string;
};

export function referralSlipHtml(
  doc: {
    partner: string;
    contact: string | null;
    sampleCode: string;
    patient: string;
    collected: string;
    tests: { code: string; name: string; tube: string }[];
    notes: string | null;
  },
  L: ReferralSlipLabels,
  lang: DocLang,
  letterhead?: Letterhead | null,
): string {
  return buildDocument({
    title: L.title,
    lang,
    css: `${letterhead ? letterheadCss(letterhead) : ""}
dl { display: grid; grid-template-columns: 45mm 1fr; gap: 1.5mm 4mm; }
dt { font-weight: 700; } dd { margin: 0; }
.sign { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; margin-top: 15mm; }
.sign div { border-top: 0.3mm solid #444; padding-top: 2mm; min-height: 20mm; }`,
    body: `${letterhead ? letterheadHeader(letterhead) : ""}<h1>${escapeHtml(L.title)}</h1>
<dl><dt>${escapeHtml(L.partner)}</dt><dd>${escapeHtml(doc.partner)}</dd>
${doc.contact ? `<dt>${escapeHtml(L.contact)}</dt><dd><bdi>${escapeHtml(doc.contact)}</bdi></dd>` : ""}
<dt>${escapeHtml(L.sample)}</dt><dd class="ltr">${escapeHtml(doc.sampleCode)}</dd>
<dt>${escapeHtml(L.patient)}</dt><dd><bdi>${escapeHtml(doc.patient)}</bdi></dd>
<dt>${escapeHtml(L.collected)}</dt><dd>${escapeHtml(doc.collected)}</dd></dl>
<h3>${escapeHtml(L.tests)}</h3>
<table><tbody>${doc.tests
      .map(
        (x) =>
          `<tr><td class="ltr">${escapeHtml(x.code)}</td><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.tube)}</td></tr>`,
      )
      .join("")}</tbody></table>
${doc.notes ? `<p><strong>${escapeHtml(L.notes)}</strong> ${escapeHtml(doc.notes)}</p>` : ""}
<div class="sign"><div>${escapeHtml(L.sent_by)}</div><div>${escapeHtml(L.received_by)}</div></div>
${letterhead ? letterheadFooter(letterhead) : ""}`,
  });
}
