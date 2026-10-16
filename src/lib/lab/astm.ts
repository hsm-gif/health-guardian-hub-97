// ASTM E1394 / CLSI LIS2-A2 record layer: what analyzers send once the
// low-level link (E1381 / LIS1-A: ENQ, frames, checksums) has been handled by
// the lab connector (lab-connector/). One record per line, CR or LF.
//
// Delimiters are read from the header: "H|\^&" means field "|", repeat "\",
// component "^", escape "&". Field numbers below follow the standard (the
// record type is field 1), so field n is fields[n - 1].
//
//   H  header      H.5 sender (analyzer name^version)
//   P  patient     P.3 patient ID, P.6 name (last^first), P.8 birth date, P.9 sex
//   O  order       O.3 specimen ID, O.4 instrument specimen ID, O.5 tests, O.6 priority
//   R  result      R.3 test (^^^code), R.4 value, R.5 units, R.6 reference range,
//                  R.7 abnormal flags, R.9 status, R.13 completed at, R.14 instrument
//   C  comment     attached to the preceding record
//   Q  query       Q.3 starting range (^specimen ID), Q.5 tests: the analyzer
//                  asks the host which tests to run on a tube ("host query")
//   L  terminator

export type AstmDelimiters = { field: string; repeat: string; component: string; escape: string };

export const DEFAULT_DELIMITERS: AstmDelimiters = {
  field: "|",
  repeat: "\\",
  component: "^",
  escape: "&",
};

export type AstmRecord = { type: string; fields: string[] };

export type AstmResult = {
  /** Analyzer's code for the test (manufacturer's code, else universal ID). */
  code: string;
  name: string | null;
  value: string;
  unit: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText: string | null;
  flag: string | null;
  /** F final, P preliminary, C correction, X cannot be done… */
  status: string | null;
  observedAt: string | null;
  instrument: string | null;
  comments: string[];
};

export type AstmOrder = {
  specimenId: string;
  instrumentSpecimenId: string | null;
  testCodes: string[];
  priority: "routine" | "stat";
  results: AstmResult[];
  comments: string[];
};

export type AstmPatient = {
  patientId: string | null;
  name: string | null;
  orders: AstmOrder[];
};

export type AstmQuery = { specimenIds: string[]; testCodes: string[]; all: boolean };

export type AstmMessage = {
  delimiters: AstmDelimiters;
  sender: string | null;
  patients: AstmPatient[];
  queries: AstmQuery[];
  /** Records not understood, kept for the message log. */
  unknown: string[];
};

/** Delimiters announced by an "H" record ("H|\^&"), defaults otherwise. */
export function readDelimiters(headerLine: string): AstmDelimiters {
  const line = headerLine.replace(/^\d/, "");
  if (line[0] !== "H" || line.length < 5) return DEFAULT_DELIMITERS;
  const field = line[1];
  const [repeat, component, escape] = [line[2], line[3], line[4]];
  const all = [field, repeat, component, escape];
  if (new Set(all).size !== 4 || all.some((c) => /[A-Za-z0-9\s]/.test(c)))
    return DEFAULT_DELIMITERS;
  return { field, repeat, component, escape };
}

/** Decodes &F& &S& &R& &E& (field, component, repeat, escape) inside a value. */
export function unescapeAstm(value: string, d: AstmDelimiters): string {
  const e = d.escape;
  if (!value.includes(e)) return value;
  const map: Record<string, string> = { F: d.field, S: d.component, R: d.repeat, E: d.escape };
  return value.replace(
    new RegExp(`${escapeRe(e)}([FSRE])${escapeRe(e)}`, "g"),
    (_, k: string) => map[k],
  );
}

/** Encodes a value so that it cannot break the record structure. */
export function escapeAstm(value: string, d: AstmDelimiters = DEFAULT_DELIMITERS): string {
  let out = "";
  for (const ch of value.replace(/[\r\n]+/g, " ")) {
    if (ch === d.escape) out += `${d.escape}E${d.escape}`;
    else if (ch === d.field) out += `${d.escape}F${d.escape}`;
    else if (ch === d.component) out += `${d.escape}S${d.escape}`;
    else if (ch === d.repeat) out += `${d.escape}R${d.escape}`;
    else out += ch;
  }
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits a message into records. A leading frame number ("1H|", "2P|") is dropped. */
export function parseRecords(raw: string): { delimiters: AstmDelimiters; records: AstmRecord[] } {
  const lines = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\x02\x03\x04\x05\x17]/g, "\n")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const header = lines.find((l) => /^\d?H/.test(l));
  const delimiters = header ? readDelimiters(header) : DEFAULT_DELIMITERS;
  const records = lines.map((line) => {
    const cleaned = /^\d[A-Z]/.test(line) ? line.slice(1) : line;
    // The header's own delimiter field must not be split.
    if (cleaned[0] === "H") {
      const rest = cleaned.slice(5).split(delimiters.field);
      return { type: "H", fields: ["H", cleaned.slice(2, 5), ...rest.slice(1)] };
    }
    const fields = cleaned.split(delimiters.field);
    return { type: fields[0] ?? "", fields };
  });
  return { delimiters, records };
}

/** Field n (standard numbering, record type = 1), "" when absent. */
function f(r: AstmRecord, n: number): string {
  return r.fields[n - 1] ?? "";
}

function components(value: string, d: AstmDelimiters): string[] {
  return value.split(d.component).map((c) => unescapeAstm(c, d));
}

/** "^^^GLU^1" -> "GLU": manufacturer's code (4th component), else the first non-empty one. */
export function testCode(value: string, d: AstmDelimiters = DEFAULT_DELIMITERS): string {
  const c = components(value, d);
  return (c[3] || c[0] || c.find((x) => x) || "").trim();
}

/** "70-110", "70 - 110", "70 to 110", "<5", ">10" -> bounds (decimal comma accepted). */
export function parseRange(raw: string): { low: number | null; high: number | null } {
  const s = raw.trim().replace(/,/g, ".");
  const num = (x: string | undefined) => {
    if (x === undefined) return null;
    const n = Number(x.trim());
    return x.trim() !== "" && Number.isFinite(n) ? n : null;
  };
  let m = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|–|to|à)\s*(-?\d+(?:\.\d+)?)$/i);
  if (m) return { low: num(m[1]), high: num(m[2]) };
  m = s.match(/^<=?\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return { low: null, high: num(m[1]) };
  m = s.match(/^>=?\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return { low: num(m[1]), high: null };
  return { low: null, high: null };
}

/**
 * "YYYYMMDD[HHMM[SS]]" in the lab's local time -> ISO 8601. Algeria is UTC+1
 * without daylight saving, hence the default offset.
 */
export function astmDateTime(raw: string, offset = "+01:00"): string | null {
  const s = raw.trim();
  if (!/^\d{8}(\d{4}(\d{2})?)?$/.test(s)) return null;
  const hh = s.slice(8, 10) || "00";
  const mi = s.slice(10, 12) || "00";
  const ss = s.slice(12, 14) || "00";
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${hh}:${mi}:${ss}${offset}`;
}

/** Reads a whole message: patients, their orders and results, and host queries. */
export function parseAstmMessage(raw: string, offset = "+01:00"): AstmMessage {
  const { delimiters: d, records } = parseRecords(raw);
  const msg: AstmMessage = { delimiters: d, sender: null, patients: [], queries: [], unknown: [] };
  let patient: AstmPatient | null = null;
  let order: AstmOrder | null = null;
  let last: { comments: string[] } | null = null;

  for (const r of records) {
    switch (r.type) {
      case "H":
        msg.sender = components(f(r, 5), d)[0] || null;
        break;
      case "P": {
        const name = components(f(r, 6), d).filter(Boolean).join(" ");
        patient = { patientId: unescapeAstm(f(r, 3), d) || null, name: name || null, orders: [] };
        msg.patients.push(patient);
        order = null;
        last = null;
        break;
      }
      case "O": {
        if (!patient) {
          patient = { patientId: null, name: null, orders: [] };
          msg.patients.push(patient);
        }
        const specimen = components(f(r, 3), d)[0]?.trim() ?? "";
        const instrument = components(f(r, 4), d)[0]?.trim() ?? "";
        order = {
          specimenId: specimen || instrument,
          instrumentSpecimenId: instrument || null,
          testCodes: f(r, 5)
            .split(d.repeat)
            .map((t) => testCode(t, d))
            .filter(Boolean),
          priority: /^[SA]/i.test(f(r, 6)) ? "stat" : "routine",
          results: [],
          comments: [],
        };
        patient.orders.push(order);
        last = order;
        break;
      }
      case "R": {
        if (!order) {
          msg.unknown.push(r.fields.join(d.field));
          break;
        }
        const test = components(f(r, 3), d);
        const refText = unescapeAstm(f(r, 6), d).trim();
        const range = parseRange(refText);
        const result: AstmResult = {
          code: testCode(f(r, 3), d),
          name: test[1]?.trim() || null,
          value: unescapeAstm(f(r, 4), d).trim(),
          unit: unescapeAstm(f(r, 5), d).trim() || null,
          refLow: range.low,
          refHigh: range.high,
          refText: refText || null,
          flag: unescapeAstm(f(r, 7), d).trim() || null,
          status: f(r, 9).trim() || null,
          observedAt: astmDateTime(f(r, 13), offset),
          instrument: unescapeAstm(f(r, 14), d).trim() || null,
          comments: [],
        };
        order.results.push(result);
        last = result;
        break;
      }
      case "C": {
        // C.4 comment text (components joined).
        const text = components(f(r, 4), d).filter(Boolean).join(" ").trim();
        if (text && last) last.comments.push(text);
        break;
      }
      case "Q": {
        const ranges = f(r, 3).split(d.repeat);
        const ids = ranges
          .map((x) => {
            const c = components(x, d);
            return (c[1] || c[0] || "").trim();
          })
          .filter(Boolean);
        const all = ids.length === 0 || ids.some((x) => x.toUpperCase() === "ALL");
        msg.queries.push({
          specimenIds: all ? [] : ids,
          testCodes: f(r, 5)
            .split(d.repeat)
            .map((t) => testCode(t, d))
            .filter((t) => t && t.toUpperCase() !== "ALL"),
          all,
        });
        break;
      }
      case "L":
      case "M":
      case "S":
        break;
      default:
        msg.unknown.push(r.fields.join(d.field));
    }
  }
  return msg;
}

export type WorklistOrder = {
  specimenId: string;
  patientId: string | null;
  lastName: string;
  firstName: string;
  birthDate: string | null; // YYYY-MM-DD
  sex: "M" | "F" | null;
  priority: "routine" | "stat";
  testCodes: string[];
  collectedAt: string | null; // ISO
};

function astmDate(iso: string | null): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return "";
  return `${m[1]}${m[2]}${m[3]}${m[4] ? `${m[4]}${m[5]}${m[6] ?? "00"}` : ""}`;
}

/** YYYYMMDDHHMMSS of a date, in the lab's local time (UTC+1 by default). */
export function astmNow(date = new Date(), offsetMinutes = 60): string {
  const t = new Date(date.getTime() + offsetMinutes * 60_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(
    t.getUTCMinutes(),
  )}${p(t.getUTCSeconds())}`;
}

/**
 * Answer to a host query, or a worklist pushed to the analyzer: H, then one
 * P and O per tube with its tests, then L. Records are separated by CR, as on
 * the wire; the connector frames them. A query that matches nothing is
 * answered "L|1|I" (no information available).
 */
export function buildAstmOrders(
  orders: WorklistOrder[],
  opts: { sender?: string; receiver?: string; now?: Date; actionCode?: "N" | "A" | "C" } = {},
): string {
  const d = DEFAULT_DELIMITERS;
  const e = (v: string) => escapeAstm(v, d);
  const lines: string[] = [
    `H|\\^&|||${e(opts.sender ?? "MEDILINK")}|||||${e(opts.receiver ?? "")}||P|1|${astmNow(opts.now)}`,
  ];
  orders.forEach((o, i) => {
    lines.push(
      `P|${i + 1}|${e(o.patientId ?? "")}|||${e(o.lastName)}^${e(o.firstName)}||${astmDate(o.birthDate)}|${o.sex ?? "U"}`,
    );
    const tests = o.testCodes.map((c) => `^^^${e(c)}`).join(d.repeat);
    lines.push(
      `O|1|${e(o.specimenId)}||${tests}|${o.priority === "stat" ? "S" : "R"}||${astmDate(o.collectedAt)}||||${opts.actionCode ?? "N"}||||||||||||||O`,
    );
  });
  lines.push(orders.length ? "L|1|N" : "L|1|I");
  return lines.join("\r");
}
