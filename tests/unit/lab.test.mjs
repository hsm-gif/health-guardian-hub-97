// Laboratory (docs/LABORATOIRE-PLAN.md): analyzer source addresses, ASTM and
// HL7 protocols, results ingestion and worklists for the analyzers.
import { loadTs, check, done } from "./load-ts.mjs";
import { fakeDb } from "./fake-db.mjs";

const net = await loadTs("src/lib/lab/net.ts");
const astm = await loadTs("src/lib/lab/astm.ts");
const hl7 = await loadTs("src/lib/lab/hl7.ts");
const ingest = await loadTs("src/lib/lab/ingest.ts");
const raster = await loadTs("src/lib/lab/raster.ts");
const zpl = await loadTs("src/lib/lab/zpl.ts");
const escpos = await loadTs("src/lib/lab/escpos.ts");
const bg = await loadTs("src/lib/lab/blood-group.ts");
const val = await loadTs("src/lib/lab/validation.ts");
const evalm = await loadTs("src/lib/lab/evaluate.ts");
const canon = await loadTs("src/lib/lab/canonical.ts");
const qc = await loadTs("src/lib/lab/qc.ts");

// ---------- L1: allowed_ip of an analyzer ----------
check("net: no rule allows every address", net.ipAllowed("203.0.113.9", null));
check("net: exact IPv4", net.ipAllowed("192.168.1.20", "192.168.1.20"));
check("net: other IPv4 refused", !net.ipAllowed("192.168.1.21", "192.168.1.20/32"));
check("net: IPv4 inside a /24", net.ipAllowed("192.168.1.250", "192.168.1.0/24"));
check("net: IPv4 outside a /24", !net.ipAllowed("192.168.2.1", "192.168.1.0/24"));
check("net: IPv4-mapped IPv6 counts as IPv4", net.ipAllowed("::ffff:10.0.0.5", "10.0.0.0/8"));
check("net: empty address refused when a rule exists", !net.ipAllowed("", "10.0.0.0/8"));
check("net: malformed address refused", !net.ipAllowed("10.0.0", "10.0.0.0/8"));
check("net: exact IPv6", net.ipAllowed("2001:db8::1", "2001:db8::1/128"));
check("net: IPv6 prefix other than /128 refused", !net.ipAllowed("2001:db8::1", "2001:db8::/64"));
check(
  "net: client address is the first X-Forwarded-For entry",
  net.clientIp("198.51.100.7, 10.0.0.1") === "198.51.100.7",
);

// ---------- L3: ASTM (CLSI LIS2-A2) ----------
const ASTM_RESULTS = [
  "1H|\\^&|||cobas c311^1.0|||||host|RSUPL^REAL|P|1|20261016083000",
  "2P|1||PAT001||Benali^Amina||19850412|F",
  "3O|1|SMP-1|0^1^1|^^^GLU\\^^^CREA|R||20261016080000||||N||||||||||||||F",
  "4R|1|^^^GLU|5.5|mmol/L|3.9-6.1|N||F||||20261016082500|cobas",
  "5C|1|I|Hémolyse légère|G",
  "6R|2|^^^CREA|12,3|mg/L|6 to 12|H||F||||20261016082600|cobas",
  "7O|2|SMP-2||^^^GLU|S",
  "0R|1|^^^GLU|4.1|mmol/L||||F",
  "1L|1|N",
].join("\r");

const m = astm.parseAstmMessage(ASTM_RESULTS);
const o1 = m.patients[0]?.orders[0];
check("astm: sender read from H.5", m.sender === "cobas c311");
check(
  "astm: specimen ID is O.3, not the instrument ID",
  o1?.specimenId === "SMP-1" && o1?.instrumentSpecimenId === "0",
);
check("astm: repeated tests of an order", o1?.testCodes.join(",") === "GLU,CREA");
check(
  "astm: test code, value and unit",
  o1?.results[0]?.code === "GLU" &&
    o1.results[0].value === "5.5" &&
    o1.results[0].unit === "mmol/L",
);
check(
  "astm: reference range bounds",
  o1?.results[0]?.refLow === 3.9 && o1.results[0].refHigh === 6.1,
);
check(
  "astm: 'to' range and decimal comma",
  o1?.results[1]?.refLow === 6 && o1.results[1].refHigh === 12 && o1.results[1].value === "12,3",
);
check(
  "astm: abnormal flag and status",
  o1?.results[1]?.flag === "H" && o1.results[1].status === "F",
);
check(
  "astm: completion time in local time (UTC+1)",
  o1?.results[0]?.observedAt === "2026-10-16T08:25:00+01:00",
);
check("astm: comment attached to the result", o1?.results[0]?.comments[0] === "Hémolyse légère");
check(
  "astm: several orders in one message",
  m.patients[0]?.orders[1]?.specimenId === "SMP-2" && m.patients[0].orders[1].priority === "stat",
);

const custom = astm.parseAstmMessage("H!@^&\rP!1\rO!1!S-9!!^^^NA\rR!1!^^^NA!14&F&0!mmol/L\rL!1");
check(
  "astm: delimiters read from the header",
  custom.delimiters.field === "!" && custom.delimiters.repeat === "@",
);
check(
  "astm: escaped field delimiter decoded",
  custom.patients[0]?.orders[0]?.results[0]?.value === "14!0",
);
check(
  "astm: escape round trip",
  astm.unescapeAstm(astm.escapeAstm("a|b^c\\d&e"), astm.DEFAULT_DELIMITERS) === "a|b^c\\d&e",
);

const query = astm.parseAstmMessage(
  "1H|\\^&|||analyzer\r2Q|1|^SMP-1\\^SMP-2||ALL||||||||O\r3L|1|N",
);
check(
  "astm: host query lists the tubes",
  query.queries[0]?.specimenIds.join(",") === "SMP-1,SMP-2" && !query.queries[0].all,
);

const orders = astm.buildAstmOrders(
  [
    {
      specimenId: "SMP-1",
      patientId: "p1",
      lastName: "Benali",
      firstName: "Amina",
      birthDate: "1985-04-12",
      sex: "F",
      priority: "stat",
      testCodes: ["GLU", "CREA"],
      collectedAt: "2026-10-16T08:00:00+01:00",
    },
  ],
  { now: new Date("2026-10-16T07:30:00Z") },
);
const back = astm.parseAstmMessage(orders);
check(
  "astm: worklist header in local time",
  orders.startsWith("H|\\^&|||MEDILINK") && orders.split("\r")[0].endsWith("|20261016083000"),
);
check(
  "astm: worklist parses back (tube, tests, priority)",
  back.patients[0]?.orders[0]?.specimenId === "SMP-1" &&
    back.patients[0].orders[0].testCodes.join(",") === "GLU,CREA" &&
    back.patients[0].orders[0].priority === "stat",
);
check(
  "astm: worklist patient name in P.6, birth date in P.8",
  back.patients[0]?.name === "Benali Amina" && orders.split("\r")[1].split("|")[7] === "19850412",
);
check(
  "astm: worklist action code N and report type O",
  orders.split("\r")[2].split("|")[11] === "N" && orders.split("\r")[2].split("|")[25] === "O",
);
check("astm: nothing to send answers 'no information'", astm.buildAstmOrders([]).endsWith("L|1|I"));

// ---------- L3: HL7 v2.5.1 ----------
const ORU = [
  "MSH|^~\\&|LIS-ANALYZER|LAB|MEDILINK|LAB|20261016083000||ORU^R01^ORU_R01|MSG0001|P|2.5.1",
  "PID|1||PAT001||Benali^Amina||19850412|F",
  "OBR|1|SMP-1|SMP-1|GLU^Glucose",
  "OBX|1|NM|GLU^Glucose^L||5.5|mmol/L^mmol/L|3.9-6.1|N|||F|||20261016082500",
  "NTE|1||Contrôle \\T\\ vérifié",
  "OBR|2||SMP-2|CREA",
  "OBX|1|NM|CREA^Créatinine||12|mg/L|6-12|H|||F|||20261016082600+0000",
].join("\r");
const h = hl7.parseHl7Message(ORU);
const sp = hl7.oruSpecimens(h);
check(
  "hl7: message type and control ID",
  h.type === "ORU^R01^ORU_R01" && h.controlId === "MSG0001" && h.sendingApp === "LIS-ANALYZER",
);
check(
  "hl7: one specimen per OBR (filler OBR-3)",
  sp.length === 2 && sp[0].specimenId === "SMP-1" && sp[1].specimenId === "SMP-2",
);
check(
  "hl7: observation code, value, unit, range",
  sp[0].observations[0].code === "GLU" &&
    sp[0].observations[0].value === "5.5" &&
    sp[0].observations[0].unit === "mmol/L" &&
    sp[0].observations[0].refHigh === 6.1,
);
check(
  "hl7: NTE comment with escaped subcomponent",
  sp[0].observations[0].comments[0] === "Contrôle & vérifié",
);
check(
  "hl7: explicit time zone kept",
  sp[1].observations[0].observedAt === "2026-10-16T08:26:00+00:00",
);
const ack = hl7.buildAck(h, true, "", new Date("2026-10-16T07:30:00Z"));
check(
  "hl7: ACK accepts the message",
  ack.includes("MSA|AA|MSG0001") && ack.includes("|ACK^R01^ACK|"),
);
check(
  "hl7: ACK error carries ERR",
  hl7.buildAck(h, false, "SMP-9: not_found").includes("ERR||||E"),
);
const qbp = hl7.parseHl7Message(
  "MSH|^~\\&|ANALYZER|LAB|MEDILINK|LAB|20261016||QBP^Q11^QBP_Q11|Q1|P|2.5.1\rQPD|WOS^Work Order Step^IHELAW|Q1|SMP-1\rRCP|I||R",
);
check("hl7: QBP query reads the tube code", hl7.queryContainerIds(qbp).join(",") === "SMP-1");
const oml = hl7.buildOml(
  {
    specimenId: "SMP-1",
    patientId: "p1",
    lastName: "Ben|ali",
    firstName: "Amina",
    birthDate: "1985-04-12",
    sex: "F",
    priority: "routine",
    tests: [{ code: "GLU", name: "Glucose" }],
  },
  { app: "ANALYZER", facility: "LAB" },
  "W1",
);
check(
  "hl7: OML^O33 with escaped name and one OBR per test",
  oml.includes("OML^O33^OML_O33") &&
    oml.includes("Ben\\F\\ali") &&
    oml.includes("OBR|1|SMP-1-1||GLU^Glucose^L"),
);
check("hl7: escape round trip", hl7.unescapeHl7(hl7.escapeHl7("a|b^c~d\\e&f")) === "a|b^c~d\\e&f");

// ---------- L3: ingestion and worklist ----------
function labDb() {
  return fakeDb({
    lab_tests: [
      {
        id: "t-glu",
        clinic_id: "c1",
        code: "GLU",
        name_fr: "Glycémie",
        loinc_code: "2345-7",
        unit: "g/L",
        decimals: 2,
        ref_low: 0.7,
        ref_high: 1.1,
        ref_text: null,
        active: true,
      },
      {
        id: "t-crea",
        clinic_id: "c1",
        code: "CREA",
        name_fr: "Créatinine",
        loinc_code: "2160-0",
        unit: "mg/L",
        decimals: 1,
        ref_low: 6,
        ref_high: 12,
        ref_text: null,
        active: true,
      },
      {
        id: "t-other",
        clinic_id: "c2",
        code: "GLU",
        name_fr: "Autre labo",
        unit: "g/L",
        decimals: 2,
        active: true,
      },
    ],
    lab_analyzer_tests: [
      {
        analyzer_id: "a1",
        test_id: "t-glu",
        analyzer_code: "GLU",
        factor: 0.18,
        send_orders: true,
      },
    ],
    lab_samples: [
      {
        id: "s1",
        sample_code: "SMP-1",
        clinic_id: "c1",
        status: "collected",
        patient_id: "p1",
        patient_name: "Amina Benali",
        urgency: "urgent",
        collected_at: "2026-10-16T08:00:00+01:00",
      },
      {
        id: "s2",
        sample_code: "SMP-2",
        clinic_id: "c2",
        status: "collected",
        patient_id: null,
        patient_name: "Autre",
        urgency: "normal",
      },
      {
        id: "s3",
        sample_code: "SMP-3",
        clinic_id: "c1",
        status: "analyzed",
        patient_id: null,
        patient_name: "Signé",
        urgency: "normal",
      },
    ],
    lab_signatures: [{ id: "g1", sample_id: "s3", revoked_at: null }],
    lab_sample_tests: [
      { id: "st1", sample_id: "s1", test_id: "t-glu", status: "requested" },
      { id: "st2", sample_id: "s1", test_id: "t-crea", status: "requested" },
    ],
    lab_results: [],
    patients: [
      { id: "p1", full_name: "Amina Benali", date_of_birth: "1985-04-12", gender: "female" },
    ],
  });
}
const analyzer = { id: "a1", clinic_id: "c1" };
const db = labDb();
const res = (code, value, extra = {}) => ({
  code,
  name: null,
  value,
  unit: "mmol/L",
  refLow: null,
  refHigh: null,
  refText: null,
  flag: null,
  status: "F",
  observedAt: null,
  ...extra,
});
const out = await ingest.ingestResults(db, analyzer, [
  {
    specimenId: "SMP-1",
    results: [res("GLU", "5.5"), res("CREA", "13", { unit: "mg/L", flag: "H" }), res("XYZ", "1")],
  },
  { specimenId: "SMP-2", results: [res("GLU", "5")] },
  { specimenId: "SMP-3", results: [res("GLU", "5")] },
  { specimenId: "SMP-4", results: [res("GLU", "", { status: "X" })] },
]);
const rows = db.tables.lab_results;
const glu = rows.find((r) => r.test_id === "t-glu");
check(
  "ingest: stored on the analyzer's own lab sample",
  out[0].outcome === "stored" && out[0].stored === 3,
);
check(
  "ingest: another lab's sample with the same code is never reached",
  out[1].outcome === "not_found" && !rows.some((r) => r.sample_id === "s2"),
);
check("ingest: signed sample refused", out[2].outcome === "locked");
check("ingest: empty or 'cannot be done' result ignored", out[3].outcome === "empty");
check(
  "ingest: analyzer code mapped and unit converted (5.5 mmol/L -> 0.99 g/L)",
  glu?.value === "0.99" &&
    glu.unit === "g/L" &&
    glu.analyte === "Glycémie" &&
    glu.loinc_code === "2345-7",
);
check(
  "ingest: catalogue range used after conversion, no flag inside it",
  glu?.ref_low === 0.7 && glu.ref_high === 1.1 && glu.flag === null,
);
check(
  "ingest: test found by catalogue code without mapping",
  rows.find((r) => r.test_id === "t-crea")?.flag === "H",
);
check(
  "ingest: unknown code kept and reported",
  out[0].unmapped.join(",") === "XYZ" &&
    rows.some((r) => r.analyte === "XYZ" && r.test_id === null),
);
check(
  "ingest: requested tests marked resulted",
  db.tables.lab_sample_tests.every((t) => t.status === "resulted"),
);
check(
  "ingest: sample moves to analyzed",
  db.tables.lab_samples.find((s) => s.id === "s1").status === "analyzed",
);
check(
  "ingest: results held for validation (autoverification off by default)",
  out[0].held === 3 &&
    db.tables.lab_results.every((r) => !r.autoverified && r.technical_validated_at === null),
);

await ingest.ingestResults(db, analyzer, [{ specimenId: "SMP-1", results: [res("GLU", "6.0")] }]);
const gluRows = db.tables.lab_results.filter((r) => r.test_id === "t-glu");
check(
  "ingest: a rerun supersedes the previous result",
  gluRows.length === 2 &&
    gluRows.filter((r) => r.status === "preliminary").length === 1 &&
    gluRows.find((r) => r.status === "preliminary").value === "1.08",
);

const db2 = labDb();
const wl = await ingest.buildWorklist(db2, analyzer, ["SMP-1", "SMP-2", "SMP-3"]);
check(
  "worklist: tests of the tube with this analyzer's codes",
  wl[0].found && wl[0].tests.map((t) => t.code).join(",") === "GLU",
);
check(
  "worklist: identity only, sex and priority converted",
  wl[0].lastName === "Benali" &&
    wl[0].firstName === "Amina" &&
    wl[0].sex === "F" &&
    wl[0].priority === "stat",
);
check("worklist: another lab's tube and a signed tube get nothing", !wl[1].found && !wl[2].found);
check(
  "worklist: sent tests marked",
  db2.tables.lab_sample_tests.find((t) => t.test_id === "t-glu").status === "sent" &&
    db2.tables.lab_sample_tests.find((t) => t.test_id === "t-crea").status === "requested",
);

// ---------- L5: shared printers (bitmaps, ZPL labels, ESC/POS tickets) ----------
const bm = raster.emptyBitmap(10, 2);
raster.setDot(bm, 0, 0);
raster.setDot(bm, 9, 1);
check(
  "raster: rows padded to whole bytes, MSB first",
  bm.data.length === 4 && bm.data[0] === 0x80 && bm.data[3] === 0x40,
);
check("raster: ZPL graphic field", raster.toZplGraphic(bm) === "^GFA,4,4,2,80000040");
const rgba = new Uint8Array(2 * 1 * 4);
rgba.set([0, 0, 0, 255, 255, 255, 255, 255]);
const fromPix = raster.fromRgba(2, 1, rgba);
check(
  "raster: dark pixel black, light pixel white",
  raster.getDot(fromPix, 0, 0) && !raster.getDot(fromPix, 1, 0),
);
const tall = raster.emptyBitmap(8, 300);
const esc = raster.toEscPosRaster(tall);
check(
  "raster: ESC/POS image in bands of 255 rows",
  esc[0] === 0x1d &&
    esc[1] === 0x76 &&
    esc[6] === 255 &&
    esc[8 + 255] === 0x1d &&
    esc[8 + 255 + 6] === 45,
);
const trimmed = raster.trim(bm);
check("raster: trim keeps the inked area", trimmed.width === 10 && trimmed.height === 2);

const printer50 = { label_width_mm: 50, label_height_mm: 25, dpi: 203 };
const label = {
  sampleCode: "SMP-261016-AB12",
  patientName: "Amina Benali",
  identityLine: "12/04/1985 · F",
  testsLine: "GLU CREA",
  tubeLine: "Sec + Fluorure",
  urgent: true,
  urgentText: "URG",
  collectedLine: "16/10/2026 08:15",
};
const z = zpl.tubeLabelZpl(label, printer50);
check(
  "zpl: label size in dots (50x25 mm at 203 dpi)",
  z.zpl.includes("^PW400") && z.zpl.includes("^LL200"),
);
check(
  "zpl: sample code as a Code 128 barcode",
  /\^BCN,\d+,N,N,N,A\^FH_\^FDSMP-261016-AB12\^FS/.test(z.zpl),
);
check(
  "zpl: UTF-8 and one label",
  z.zpl.startsWith("^XA\n^CI28") && z.zpl.trimEnd().endsWith("^XZ"),
);
check("zpl: urgency printed reversed", z.zpl.includes("^FR") && z.zpl.includes("URG"));
check(
  "zpl: narrow bars reported on a 50 mm label at 203 dpi",
  z.warnings.includes("barcode_narrow") && z.moduleMm < 0.19,
);
const z300 = zpl.tubeLabelZpl(label, { label_width_mm: 60, label_height_mm: 30, dpi: 300 });
check(
  "zpl: wider label at 300 dpi reads well",
  z300.warnings.length === 0 && z300.moduleMm >= 0.19,
);
check(
  "zpl: ^ and ~ in a name cannot inject commands",
  zpl.zplField("A^XZ~JR_") === "^FH_^FDA_5EXZ_7EJR_5F^FS",
);
check(
  "zpl: Latin names use the printer font, Arabic ones a bitmap",
  zpl.printableWithPrinterFont("Amina Benali-Dupré") &&
    !zpl.printableWithPrinterFont("أمينة بن علي"),
);
const withBitmap = zpl.tubeLabelZpl({ ...label, patientName: "أمينة" }, printer50, bm);
check(
  "zpl: Arabic name sent as a graphic field",
  withBitmap.zpl.includes("^GFA,4,4,2,80000040") && !withBitmap.zpl.includes("أمينة"),
);
check("zpl: test label", zpl.testLabelZpl(printer50, "MediLink", "16/10/2026").includes("^GB"));

const ticket = escpos.ticketBytes(bm);
check(
  "escpos: reset, image, feed, cut",
  ticket[0] === 0x1b &&
    ticket[1] === 0x40 &&
    ticket.includes(0x76) &&
    ticket.at(-4) === 0x1d &&
    ticket.at(-3) === 0x56,
);
check(
  "escpos: paper widths",
  escpos.ticketWidthDots(58) === 384 && escpos.ticketWidthDots(80) === 576,
);
check(
  "escpos: base64 of bytes and of UTF-8 text",
  escpos.toBase64(Uint8Array.from([0, 255])) === "AP8=" && escpos.toBase64("é") === "w6k=",
);

// ---------- L6: blood group card ----------
const L = Object.fromEntries(bg.BLOOD_CARD_LABEL_KEYS.map((k) => [k, `[${k}]`]));
L.bg_rhd_pos = "RhD+";
L.bg_rhd_neg = "RhD−";
L.bg_rhd_weak = "D faible";
const card = {
  card_number: "BG-2026-1A2B3C4D",
  status: "definitive",
  abo: "A",
  rhd: "pos",
  rh_c_upper: "pos",
  rh_c: "pos",
  rh_e_upper: "neg",
  rh_e: "pos",
  kel1: "neg",
  antibody_screen: "neg",
  antibody_identity: null,
  antibody_screen_at: "2026-10-16T08:00:00+01:00",
  patient_name: "Amina <b>Benali</b>",
  patient_birth_date: "1985-04-12",
  patient_sex: "female",
  issued_at: "2026-10-16T09:00:00+01:00",
  revoked_at: null,
};
check(
  "bg: short group",
  bg.groupShort(card) === "A+" &&
    bg.groupShort({ abo: "O", rhd: "neg" }) === "O−" &&
    bg.groupShort({ abo: "B", rhd: "weak" }, "D faible") === "B D faible",
);
check(
  "bg: phenotype in C c E e K order, untested antigens left out",
  bg.phenotypeText(card) === "C+ c+ E− e+ K−" &&
    bg.phenotypeText({ ...card, rh_c: null, kel1: null }) === "C+ E− e+",
);
check(
  "bg: concordance on ABO, RH1 and phenotype",
  bg.concordant(card, { ...card, rh_c: null }) &&
    !bg.concordant(card, { ...card, abo: "B" }) &&
    !bg.concordant(card, { ...card, kel1: "pos" }),
);
const html = bg.bloodCardHtml(card, {
  labels: L,
  lang: "fr",
  labName: "Labo Ibn Sina",
  biologist: "Dr S. Meziane",
  qrDataUrl: "data:image/png;base64,AAAA",
  date: (d) => d.slice(0, 10),
});
check("bg: CR80 page size", html.includes("size: 85.6mm 54mm"));
check(
  "bg: patient name escaped",
  html.includes("Amina &lt;b&gt;Benali&lt;/b&gt;") && !html.includes("<b>Benali</b>"),
);
check(
  "bg: definitive card says so and reminds the bedside check",
  html.includes("[bg_definitive]") && html.includes("[bg_bedside]"),
);
const prov = bg.bloodCardHtml(
  { ...card, status: "provisional", revoked_at: "2026-10-17" },
  {
    labels: L,
    lang: "ar",
    labName: "L",
    biologist: "B",
    qrDataUrl: "javascript:alert(1)",
    date: (d) => d,
  },
);
check(
  "bg: provisional card is marked and explained",
  prov.includes("[bg_provisional]") && prov.includes("[bg_provisional_note]"),
);
check("bg: revoked card is struck", prov.includes("[bg_revoked]"));
check(
  "bg: only a PNG data URL is accepted for the QR",
  !prov.includes("javascript:") && prov.includes('dir="rtl"'),
);
const a4 = bg.bloodGroupA4Html(
  card,
  [
    {
      performed_at: "2026-10-10",
      sample_code: "SMP-1",
      technique: "automated",
      abo: "A",
      rhd: "pos",
    },
  ],
  { labels: L, techniqueLabel: (t) => t, lang: "fr", biologist: "Dr", date: (d) => d },
);
check(
  "bg: A4 lists the determinations",
  a4.includes("SMP-1") && a4.includes("[bg_determinations]"),
);

// ---------- L7: validation ----------
const rules = {
  ref_low: 0.7,
  ref_high: 1.1,
  critical_low: 0.4,
  critical_high: 4,
  delta_percent: 50,
  delta_days: 30,
  autoverify: true,
};
const ranges = [
  {
    sex: "F",
    age_min_days: null,
    age_max_days: null,
    ref_low: 0.65,
    ref_high: 1.05,
    critical_low: null,
    critical_high: null,
  },
  {
    sex: null,
    age_min_days: 0,
    age_max_days: 28,
    ref_low: 0.4,
    ref_high: 0.9,
    critical_low: 0.3,
    critical_high: 2,
  },
];
check("val: age in days", val.ageInDays("2026-10-01", new Date("2026-10-16T10:00:00Z")) === 15);
const adultF = val.pickInterval(rules, ranges, "F", 15000);
check(
  "val: sex-specific interval, test's critical limits kept",
  adultF.low === 0.65 && adultF.high === 1.05 && adultF.criticalHigh === 4,
);
const newborn = val.pickInterval(rules, ranges, "M", 10);
check("val: newborn interval by age", newborn.low === 0.4 && newborn.criticalLow === 0.3);
check(
  "val: no matching row falls back to the test",
  val.pickInterval(rules, ranges, "M", 15000).low === 0.7,
);
const i0 = val.pickInterval(rules, [], null, null);
check(
  "val: flags L, H, LL, HH",
  val.flagFor(0.6, i0) === "L" &&
    val.flagFor(1.2, i0) === "H" &&
    val.flagFor(0.4, i0) === "LL" &&
    val.flagFor(4.5, i0) === "HH" &&
    val.flagFor(0.9, i0) === null,
);
const now = new Date("2026-10-16T10:00:00Z");
check(
  "val: delta over the limit fails",
  val.deltaCheck(1.8, { value: 1, at: "2026-10-10T08:00:00Z" }, rules, now).failed === true,
);
check(
  "val: small change passes, with its percentage",
  val.deltaCheck(1.1, { value: 1, at: "2026-10-10T08:00:00Z" }, rules, now).changePercent === 10,
);
check(
  "val: old previous result is ignored",
  val.deltaCheck(3, { value: 1, at: "2026-01-01T08:00:00Z" }, rules, now).failed === false,
);
const okVerdict = val.autoverify({
  value: "0.95",
  analyzerFlag: null,
  computedFlag: null,
  deltaFailed: false,
  fromAnalyzer: true,
  qcRejected: false,
  rules,
});
check("val: clean analyzer result is autoverified", okVerdict.ok);
const held = val.autoverify({
  value: "5",
  analyzerFlag: "A",
  computedFlag: "HH",
  deltaFailed: true,
  fromAnalyzer: true,
  qcRejected: true,
  rules,
});
check(
  "val: analyzer flag, critical, delta and rejected QC each hold the result",
  ["analyzer_flag", "critical", "delta", "qc_rejected"].every((r) => held.reasons.includes(r)),
);
check(
  "val: manual entry is never autoverified",
  val
    .autoverify({
      value: "1",
      analyzerFlag: null,
      computedFlag: null,
      deltaFailed: false,
      fromAnalyzer: false,
      qcRejected: false,
      rules,
    })
    .reasons.includes("manual_entry"),
);

const vdb = fakeDb({
  lab_tests: [{ id: "t1", clinic_id: "c1", ...rules }],
  lab_test_ranges: [{ test_id: "t1", ...ranges[0] }],
  patients: [{ id: "p1", gender: "female", date_of_birth: "1985-04-12" }],
  lab_samples: [
    { id: "old", patient_id: "p1", clinic_id: "c1" },
    { id: "new", patient_id: "p1", clinic_id: "c1" },
    { id: "elsewhere", patient_id: "p1", clinic_id: "c2" },
  ],
  lab_results: [
    {
      sample_id: "old",
      test_id: "t1",
      value: "1.00",
      status: "final",
      observed_at: "2026-10-10T08:00:00Z",
    },
    {
      sample_id: "elsewhere",
      test_id: "t1",
      value: "9.00",
      status: "final",
      observed_at: "2026-10-15T08:00:00Z",
    },
  ],
  lab_qc_materials: [{ id: "m1", clinic_id: "c1", test_id: "t1" }],
  lab_qc_results: [
    { material_id: "m1", clinic_id: "c1", status: "rejected", measured_at: "2026-10-16T07:00:00Z" },
  ],
});
const ctx = await evalm.loadEvalContext(
  vdb,
  { id: "new", clinic_id: "c1", patient_id: "p1" },
  "patients",
  now,
);
check("eval: patient sex and age read", ctx.sex === "F" && ctx.ageDays > 15000);
check("eval: previous result from the same lab only", ctx.previous.get("t1")?.value === 1);
check("eval: today's rejected QC known", ctx.qcRejected.has("t1"));
const e1 = evalm.evaluateResult(
  { testId: "t1", value: "4.2", analyzerFlag: "H", fromAnalyzer: true },
  ctx,
  now,
);
check(
  "eval: critical value flagged HH, analyzer flag kept apart",
  e1.flag === "HH" && e1.critical && e1.analyzer_flag === "H",
);
check(
  "eval: held with delta and QC reasons",
  !e1.autoverified &&
    e1.delta_failed &&
    e1.hold_reasons.includes("qc_rejected") &&
    e1.technical_validated_at === null,
);
ctx.qcRejected.clear();
const e2 = evalm.evaluateResult(
  { testId: "t1", value: "1.02", analyzerFlag: "N", fromAnalyzer: true },
  ctx,
  now,
);
check(
  "eval: normal result autoverified and technically validated",
  e2.autoverified && e2.flag === null && e2.technical_validated_at === now.toISOString(),
);
const e3 = evalm.evaluateResult(
  { testId: null, value: "POS", analyzerFlag: "A", fromAnalyzer: true },
  ctx,
  now,
);
check("eval: unknown test keeps the analyzer's flag", e3.flag === "A" && !e3.autoverified);

const cdb = labDb();
cdb.tables.lab_tests[0].critical_high = 0.95;
const cOut = await ingest.ingestResults(cdb, analyzer, [
  { specimenId: "SMP-1", results: [res("GLU", "5.5")] },
]);
check(
  "ingest: critical result reported for the alert",
  cOut[0].critical.length === 1 &&
    cOut[0].critical[0].flag === "HH" &&
    cOut[0].critical[0].patientId === "p1",
);

check(
  "signature: the hashed text covers nested values, in a stable order",
  canon.canonicalJson({ b: 1, a: { y: [{ v: "5.5", a: "GLU" }], x: null } }) ===
    '{"a":{"x":null,"y":[{"a":"GLU","v":"5.5"}]},"b":1}' &&
    canon.canonicalJson({ results: [{ value: "1" }] }) !==
      canon.canonicalJson({ results: [{ value: "2" }] }),
);

// ---------- L8: internal quality control ----------
check("qc: z-score", qc.zScore(5.6, 5, 0.2) === 3);
check("qc: inside 2 SD accepted", qc.westgard(1.5, [0.2]).status === "accepted");
check(
  "qc: 1-2s is a warning",
  qc.westgard(2.4, [0.1]).status === "warning" && qc.westgard(2.4, [0.1]).rules[0] === "1-2s",
);
check("qc: 1-3s rejects", qc.westgard(-3.2, []).rules.includes("1-3s"));
check(
  "qc: 2-2s rejects two consecutive beyond 2 SD on the same side",
  qc.westgard(2.3, [2.1]).rules.includes("2-2s") &&
    !qc.westgard(2.3, [-2.1]).rules.includes("2-2s"),
);
check("qc: R-4s rejects a range over 4 SD", qc.westgard(2.2, [-2.1]).rules.includes("R-4s"));
check(
  "qc: 4-1s rejects four beyond 1 SD on the same side",
  qc.westgard(1.2, [1.5, 1.1, 1.3]).rules.includes("4-1s") &&
    !qc.westgard(1.2, [1.5, 0.5, 1.3]).rules.includes("4-1s"),
);
check(
  "qc: 10x rejects ten on the same side",
  qc.westgard(0.3, [0.1, 0.5, 0.2, 0.8, 0.4, 0.1, 0.9, 0.2, 0.3]).rules.includes("10x") &&
    qc.westgard(0.3, [0.1, 0.5, 0.2, -0.8, 0.4, 0.1, 0.9, 0.2, 0.3]).status === "accepted",
);
const st = qc.stats([4.8, 5.0, 5.2]);
check(
  "qc: mean, SD and CV of a series",
  Math.abs(st.mean - 5) < 1e-9 && Math.abs(st.sd - 0.2) < 1e-9 && Math.abs(st.cv - 4) < 1e-9,
);

const qdb = labDb();
qdb.tables.lab_qc_materials = [
  {
    id: "m-glu",
    clinic_id: "c1",
    test_id: "t-glu",
    analyzer_id: null,
    qc_code: "QC-N1",
    target_mean: 1.0,
    target_sd: 0.05,
    active: true,
  },
];
qdb.tables.lab_qc_results = [{ material_id: "m-glu", z: 2.2, measured_at: "2026-10-16T06:00:00Z" }];
const qOut = await ingest.ingestResults(qdb, analyzer, [
  {
    specimenId: "qc-n1",
    results: [res("GLU", "6.2", { observedAt: "2026-10-16T07:00:00+01:00" })],
  },
]);
const qRow = qdb.tables.lab_qc_results.find((r) => r.source === "analyzer");
check(
  "qc: analyzer control recognised by its code, converted, not stored as a patient result",
  qOut[0].outcome === "qc" && qOut[0].stored === 1 && qdb.tables.lab_results.length === 0,
);
check(
  "qc: analyzer control judged by Westgard (1.116 g/L, z 2.32 after 2.2: 2-2s)",
  qRow &&
    qRow.status === "rejected" &&
    qRow.rules.includes("2-2s") &&
    Math.abs(qRow.value - 1.12) < 0.005,
);

// ---------- L9: microbiology and referrals ----------
const micro = await loadTs("src/lib/lab/micro.ts");
const referral = await loadTs("src/lib/lab/referral.ts");
const bpMic = { s_breakpoint: 8, r_breakpoint: 8 };
check(
  "micro: MIC read S <= S, R > R",
  micro.interpret("mic", 8, bpMic) === "S" && micro.interpret("mic", 16, bpMic) === "R",
);
check(
  "micro: zone read S >= S, I between, R < R",
  micro.interpret("disk", 20, { s_breakpoint: 20, r_breakpoint: 17 }) === "S" &&
    micro.interpret("disk", 18, { s_breakpoint: 20, r_breakpoint: 17 }) === "I" &&
    micro.interpret("disk", 16, { s_breakpoint: 20, r_breakpoint: 17 }) === "R",
);
const bps = [
  {
    organism_group: "Staphylococcus",
    antibiotic: "Céfoxitine",
    method: "disk",
    s_breakpoint: 20,
    r_breakpoint: 20,
  },
  {
    organism_group: "Staphylococcus aureus",
    antibiotic: "Céfoxitine",
    method: "disk",
    s_breakpoint: 22,
    r_breakpoint: 22,
  },
];
check(
  "micro: the most specific organism group wins, accents and case ignored",
  micro.findBreakpoint(bps, "Staphylococcus aureus", "cefoxitine", "disk")?.s_breakpoint === 22 &&
    micro.findBreakpoint(bps, "Staphylococcus epidermidis", "Céfoxitine", "disk")?.s_breakpoint ===
      20 &&
    micro.findBreakpoint(bps, "Escherichia coli", "Céfoxitine", "disk") === null &&
    micro.findBreakpoint(bps, "Staphylococcus aureus", "Céfoxitine", "mic") === null,
);
const mdb = fakeDb({
  lab_micro_reports: [
    {
      id: "r1",
      sample_id: "s1",
      specimen: "Urine",
      macroscopy: null,
      microscopy: null,
      culture_status: "positive",
      culture: null,
      conclusion: "Infection urinaire",
    },
  ],
  lab_micro_isolates: [
    {
      id: "i2",
      report_id: "r1",
      position: 2,
      organism: "Enterococcus faecalis",
      quantity: null,
      comment: null,
    },
    {
      id: "i1",
      report_id: "r1",
      position: 1,
      organism: "Escherichia coli",
      quantity: "10^5 UFC/mL",
      comment: null,
    },
  ],
  lab_micro_susceptibilities: [
    {
      isolate_id: "i1",
      antibiotic: "Ciprofloxacine",
      method: "disk",
      measure: "30",
      interpretation: "S",
    },
    {
      isolate_id: "i1",
      antibiotic: "Amoxicilline",
      method: "disk",
      measure: "6",
      interpretation: "R",
    },
    {
      isolate_id: "i2",
      antibiotic: "Amoxicilline",
      method: "mic",
      measure: null,
      interpretation: "S",
    },
  ],
});
const loaded = await micro.loadMicroReport(mdb, "s1");
check(
  "micro: report loaded with isolates in order and antibiograms sorted",
  loaded.isolates[0].organism === "Escherichia coli" &&
    loaded.isolates[0].susceptibilities[0].antibiotic === "Amoxicilline" &&
    loaded.isolates[0].susceptibilities[1].measure === 30,
);
const matrix = micro.antibiogramMatrix(loaded.isolates);
check(
  "micro: antibiogram matrix, one row per antibiotic, a cell per organism",
  matrix.length === 2 && matrix[0].cells.join() === "R,S" && matrix[1].cells.join() === "S,",
);
const mhtml = micro.microReportHtml(
  {
    patient: "<b>X</b>",
    sampleCode: "S-1",
    date: "16/10/2026",
    report: loaded.report,
    isolates: loaded.isolates,
    statusLabel: "Positive",
  },
  {
    title: "CR",
    patient: "P",
    sample: "E",
    date: "D",
    specimen: "N",
    macroscopy: "M",
    microscopy: "Mi",
    culture: "C",
    culture_status: "CS",
    conclusion: "Co",
    isolate: "Germe",
    quantity: "Q",
    antibiotic: "A",
    legend: "L",
    validate_note: "V",
  },
  "ar",
);
check(
  "micro: printed report escaped, right-to-left, resistant cells marked",
  mhtml.includes('dir="rtl"') &&
    mhtml.includes("&lt;b&gt;X&lt;/b&gt;") &&
    mhtml.includes('class="c r">R<') &&
    mhtml.includes("Infection urinaire"),
);
check("micro: no report, null", (await micro.loadMicroReport(mdb, "s2")) === null);
check(
  "referral: statuses move forward only",
  referral.nextStatuses("prepared").join() === "sent,cancelled" &&
    referral.nextStatuses("sent").join() === "received,cancelled" &&
    referral.nextStatuses("received").length === 0,
);
check(
  "referral: a test already in an open referral is not offered again",
  referral
    .referableTests(
      ["a", "b", "c"],
      [
        { test_ids: ["a"], status: "sent" },
        { test_ids: ["b"], status: "cancelled" },
      ],
    )
    .join() === "b,c",
);

// ---------- L10: reagents, indicators, billing ----------
const stock = await loadTs("src/lib/lab/stock.ts");
const ind = await loadTs("src/lib/lab/indicators.ts");
const billing = await loadTs("src/lib/lab/billing.ts");
const rLots = [
  { id: "l1", reagent_id: "r1", lot: "A", expires_on: "2026-10-10", quantity: 4 },
  { id: "l2", reagent_id: "r1", lot: "B", expires_on: "2026-11-01", quantity: 2 },
  { id: "l3", reagent_id: "r1", lot: "C", expires_on: "2027-03-01", quantity: 5 },
];
check("stock: expired lots are not available", stock.available(rLots, "2026-10-16") === 7);
check("stock: first expired, first out", stock.lotToUse(rLots, "2026-10-16")?.id === "l2");
const sAlerts = stock.stockAlerts(
  [
    { id: "r1", name: "Glucose", min_stock: 8, active: true },
    { id: "r2", name: "Inactif", min_stock: 5, active: false },
  ],
  rLots,
  "2026-10-16",
);
check(
  "stock: low stock, expired lot to discard, lot expiring within 30 days",
  sAlerts.some((a) => a.kind === "low" && a.available === 7) &&
    sAlerts.some((a) => a.kind === "expired" && a.lot === "A") &&
    sAlerts.some((a) => a.kind === "expiring" && a.lot === "B" && a.days === 16) &&
    !sAlerts.some((a) => a.lot === "C") &&
    !sAlerts.some((a) => a.reagentId === "r2"),
);
check(
  "indicators: percentile by nearest rank",
  ind.percentile([5, 1, 3, 2, 4], 50) === 3 && ind.percentile([], 50) === null,
);
const hAt = (n) => new Date(Date.parse("2026-10-01T08:00:00Z") + n * 3_600_000).toISOString();
const indicators = ind.computeIndicators({
  samples: [
    {
      id: "s1",
      collected_at: hAt(-1),
      received_at: hAt(0),
      validated_at: hAt(4),
      urgency: "normal",
      status: "validated",
    },
    {
      id: "s2",
      collected_at: hAt(0),
      received_at: null,
      validated_at: hAt(30),
      urgency: "normal",
      status: "validated",
    },
    {
      id: "s3",
      collected_at: hAt(0),
      received_at: hAt(0),
      validated_at: hAt(1),
      urgency: "urgent",
      status: "validated",
    },
    {
      id: "s4",
      collected_at: hAt(0),
      received_at: null,
      validated_at: null,
      urgency: "normal",
      status: "rejected",
    },
  ],
  requested: [
    { sample_id: "s1", test_id: "t1" },
    { sample_id: "s2", test_id: "t1" },
    { sample_id: "s2", test_id: "t2" },
  ],
  tests: [
    { id: "t1", turnaround_hours: 6 },
    { id: "t2", turnaround_hours: 24 },
  ],
  alerts: [
    { created_at: hAt(0), called_at: new Date(Date.parse(hAt(0)) + 12 * 60_000).toISOString() },
    { created_at: hAt(1), called_at: null },
  ],
  qc: [
    { status: "accepted" },
    { status: "rejected" },
    { status: "warning" },
    { status: "accepted" },
  ],
  results: [{ autoverified: true }, { autoverified: false }],
});
check(
  "indicators: turnaround from reception, median and urgent",
  indicators.validated === 3 &&
    indicators.tatMedianH === 4 &&
    indicators.urgentTatMedianH === 1 &&
    indicators.tatP90H === 30,
);
check(
  "indicators: within the longest promised turnaround of the requested tests",
  indicators.withTarget === 2 && indicators.withinTarget === 50,
);
check(
  "indicators: rejected samples, critical calls, QC, autoverification",
  indicators.rejectedRate === 25 &&
    indicators.critical === 2 &&
    indicators.criticalCalledRate === 50 &&
    indicators.criticalCallMedianMin === 12 &&
    indicators.qcRejectedRate === 25 &&
    indicators.autoverifiedRate === 50,
);
const bill = billing.invoiceFromTests(
  [
    { code: "GLY", name: "Glycémie", price: 300 },
    { code: "NFS", name: "Hémogramme", price: 800.5 },
  ],
  "cnas",
  80,
);
check(
  "billing: one line per test, CNAS 80 % split",
  bill.items.length === 2 &&
    bill.total === 1100.5 &&
    bill.payer_amount === 880.4 &&
    bill.patient_amount === 220.1,
);
check(
  "billing: the patient alone pays all, the rate is bounded",
  billing.invoiceFromTests([{ code: "X", name: "X", price: 100 }], "self", 80).patient_amount ===
    100 && billing.coverageSplit(100, "mutual", 150).payer === 100,
);

// ---------- L11: full catalogue, families, panels, qualitative answers ----------
const cat = await loadTs("src/lib/lab/catalog-defaults.ts");
const imp = await loadTs("src/lib/lab/catalog-import.ts");
const ev = await loadTs("src/lib/lab/evaluate.ts");
const codesL11 = cat.CATALOG_DEFAULTS.map((d) => d.code);
check("catalogue: codes are unique", new Set(codesL11).size === codesL11.length);
check(
  "catalogue: every family of the report is used, every row in a known family",
  cat.LAB_SECTIONS.filter((s) => s !== "other").every((s) =>
    cat.CATALOG_DEFAULTS.some((d) => d.section === s),
  ) &&
    cat.CATALOG_DEFAULTS.every(
      (d) => cat.LAB_SECTIONS.includes(d.section) && cat.TUBE_TYPES.includes(d.tube_type),
    ),
);
check(
  "catalogue: LOINC codes well formed, choices consistent",
  cat.CATALOG_DEFAULTS.every(
    (d) =>
      (d.loinc_code === null || /^\d{1,7}-\d$/.test(d.loinc_code)) &&
      (d.result_type !== "choice" ||
        (d.choices.length >= 2 && d.normal_choices.every((n) => d.choices.includes(n)))),
  ),
);
check(
  "catalogue: no reference interval nor price shipped (set by the lab's biologist)",
  cat.CATALOG_DEFAULTS.every((d) => !("ref_low" in d) && !("price" in d)),
);
check(
  "panels: every parameter exists in the catalogue (NFS, ionogramme, EPS, spermogramme…)",
  cat.PANEL_DEFAULTS.every(
    (p) => p.tests.length > 0 && p.tests.every((c) => codesL11.includes(c)),
  ) &&
    ["NFS", "IONO", "BLIP", "EPS", "SPERMO", "ECBU", "CHU"].every((c) =>
      cat.PANEL_DEFAULTS.some((p) => p.code === c),
    ),
);
const panelCodesL12 = cat.PANEL_DEFAULTS.map((p) => p.code);
check(
  "catalogue L12: every family has parameters in three languages, panel codes unique",
  cat.CATALOG_DEFAULTS.length >= 500 &&
    new Set(panelCodesL12).size === panelCodesL12.length &&
    cat.CATALOG_DEFAULTS.every((d) => d.name_fr && d.name_ar && d.name_en) &&
    cat.PANEL_DEFAULTS.every(
      (p) => p.name_fr && p.name_ar && p.name_en && new Set(p.tests).size === p.tests.length,
    ) &&
    ["BPREOP", "BPRENUP", "BPRENAT", "BTHROMB", "BMYEL", "GDSC"].every((c) =>
      panelCodesL12.includes(c),
    ),
);
const catDb = fakeDb({
  lab_tests: [{ id: "own-glu", clinic_id: "c1", code: "glu", name_fr: "Ma glycémie" }],
  lab_panels: [],
  lab_panel_tests: [],
});
const small = cat.CATALOG_DEFAULTS.filter((d) => ["GLU", "NA", "K", "CL", "RA"].includes(d.code));
const iono = cat.PANEL_DEFAULTS.filter((p) => p.code === "IONO");
const imported = await imp.importCatalog(catDb, "c1", small, iono);
const again = await imp.importCatalog(catDb, "c1", small, iono);
check(
  "import: only missing parameters, the lab's own kept, panel with its parameters in order",
  imported.tests === 4 &&
    imported.panels === 1 &&
    catDb.tables.lab_tests.find((x) => x.id === "own-glu").name_fr === "Ma glycémie" &&
    catDb.tables.lab_panel_tests.length === 4 &&
    catDb.tables.lab_panel_tests
      .map((x) => catDb.tables.lab_tests.find((t) => t.id === x.test_id).code)
      .join() === "NA,K,CL,RA",
);
check(
  "import: a second import adds nothing",
  again.tests === 0 && again.panels === 0 && catDb.tables.lab_panels.length === 1,
);
check(
  "import: missing count",
  imp.missingCount(["GLU", "na"], [], small, iono).tests === 3 &&
    imp.missingCount([], ["IONO"], small, iono).panels === 0,
);
const sorted = [
  { section: "parasitology", position: 10, code: "B" },
  { section: "biochemistry", position: 20, code: "A" },
  { section: "biochemistry", position: 10, code: "C" },
].sort(imp.catalogOrder(cat.LAB_SECTIONS));
check("order: family of the report, then position", sorted.map((x) => x.code).join() === "C,A,B");
const req = imp.requestedRows({ tests: ["k", "x"], panels: ["p1"] }, [
  { id: "p1", tests: ["na", "k"] },
]);
check(
  "selection: panel parameters carry the panel, single tests do not, no duplicate",
  JSON.stringify(req) ===
    JSON.stringify([
      { test_id: "na", panel_id: "p1" },
      { test_id: "k", panel_id: "p1" },
      { test_id: "x", panel_id: null },
    ]),
);
check(
  "qualitative: an answer other than the normal ones is flagged A",
  ev.choiceFlag("Positif", ["Négatif"]) === "A" &&
    ev.choiceFlag("negatif", ["Négatif"]) === null &&
    ev.choiceFlag("A", []) === null,
);
const qctx = {
  sex: null,
  ageDays: null,
  ranges: new Map(),
  previous: new Map(),
  qcRejected: new Set(),
  tests: new Map([
    [
      "hbs",
      {
        id: "hbs",
        ref_low: null,
        ref_high: null,
        critical_low: null,
        critical_high: null,
        delta_percent: null,
        delta_days: null,
        autoverify: false,
        result_type: "choice",
        normal_choices: ["Négatif"],
      },
    ],
  ]),
};
check(
  "qualitative: evaluation flags a positive HBs antigen",
  ev.evaluateResult(
    { testId: "hbs", value: "Positif", analyzerFlag: null, fromAnalyzer: false },
    qctx,
  ).flag === "A" &&
    ev.evaluateResult(
      { testId: "hbs", value: "Négatif", analyzerFlag: null, fromAnalyzer: false },
      qctx,
    ).flag === null,
);
const acts = billing.billableActs(
  [
    { test_id: "na", panel_id: "p1" },
    { test_id: "k", panel_id: "p1" },
    { test_id: "crp", panel_id: null },
  ],
  [
    { id: "na", code: "NA", name: "Sodium", price: 200 },
    { id: "k", code: "K", name: "Potassium", price: 200 },
    { id: "crp", code: "CRP", name: "CRP", price: 500 },
  ],
  [{ id: "p1", code: "IONO", name: "Ionogramme", price: 600 }],
);
check(
  "billing: a panel is one act at its price, single tests at theirs",
  acts.map((a) => `${a.code}:${a.price}`).join() === "IONO:600,CRP:500",
);

done();
