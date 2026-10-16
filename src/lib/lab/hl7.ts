// HL7 v2.5.1 for laboratory analyzers and middleware (MLLP framing is done by
// the lab connector). Separators are read from MSH: "MSH|^~\&" gives field
// "|", component "^", repetition "~", escape "\", subcomponent "&".
// Field numbers follow the standard: for MSH, MSH-1 is the field separator
// itself, so MSH-n is fields[n - 1]; for every other segment, SEG-n is fields[n].
//
//   ORU^R01  results: PID, then OBR (OBR-2 placer, OBR-3 filler = tube code)
//            followed by its OBX (OBX-3 test, OBX-5 value, OBX-6 unit,
//            OBX-7 range, OBX-8 flags, OBX-11 status, OBX-14 time);
//            SPM-2 (2.5.1) also carries the specimen ID
//   QBP^Q11  query by container (IHE LAW): QPD-3 = tube code
//   OML^O33  orders sent to the analyzer (IHE LAW), one OBR per test
//   ACK      application acknowledgement (MSA-1 AA accepted, AE error)

export type Hl7Separators = {
  field: string;
  component: string;
  repetition: string;
  escape: string;
  subcomponent: string;
};

export const DEFAULT_SEPARATORS: Hl7Separators = {
  field: "|",
  component: "^",
  repetition: "~",
  escape: "\\",
  subcomponent: "&",
};

export type Hl7Segment = { name: string; fields: string[] };

export type Hl7Message = {
  sep: Hl7Separators;
  segments: Hl7Segment[];
  /** MSH-9, e.g. "ORU^R01^ORU_R01". */
  type: string;
  /** MSH-10. */
  controlId: string;
  sendingApp: string;
  sendingFacility: string;
  version: string;
};

export type Hl7Observation = {
  code: string;
  name: string | null;
  value: string;
  unit: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText: string | null;
  flag: string | null;
  status: string | null;
  observedAt: string | null;
  comments: string[];
};

export type Hl7Specimen = { specimenId: string; observations: Hl7Observation[] };

export function parseHl7Message(raw: string): Hl7Message {
  const lines = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\x0b\x1c]/g, "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
  const mshLine = lines.find((l) => l.startsWith("MSH"));
  if (!mshLine || mshLine.length < 8) throw new Error("hl7: missing MSH segment");
  const enc = mshLine.slice(4, 8);
  const sep: Hl7Separators = {
    field: mshLine[3],
    component: enc[0] ?? "^",
    repetition: enc[1] ?? "~",
    escape: enc[2] ?? "\\",
    subcomponent: enc[3] ?? "&",
  };
  const segments = lines.map((line) => {
    const fields = line.split(sep.field);
    if (fields[0] === "MSH") {
      // MSH-1 is the separator, MSH-2 the encoding characters.
      return { name: "MSH", fields: ["MSH", sep.field, ...fields.slice(1)] };
    }
    return { name: fields[0], fields };
  });
  const msh = segments.find((s) => s.name === "MSH")!;
  const get = (n: number) => msh.fields[n] ?? "";
  return {
    sep,
    segments,
    type: get(9),
    controlId: get(10),
    sendingApp: get(3).split(sep.component)[0] ?? "",
    sendingFacility: get(4).split(sep.component)[0] ?? "",
    version: get(12),
  };
}

/** Decodes \F\ \S\ \T\ \R\ \E\ and \X..\ (hex) escapes. */
export function unescapeHl7(value: string, sep: Hl7Separators = DEFAULT_SEPARATORS): string {
  const e = sep.escape;
  if (!value.includes(e)) return value;
  const re = new RegExp(`${reEsc(e)}(F|S|T|R|E|X[0-9A-Fa-f]+|\\.br)${reEsc(e)}`, "g");
  return value.replace(re, (_, k: string) => {
    if (k === "F") return sep.field;
    if (k === "S") return sep.component;
    if (k === "T") return sep.subcomponent;
    if (k === "R") return sep.repetition;
    if (k === "E") return sep.escape;
    if (k === ".br") return "\n";
    const hex = k.slice(1);
    let out = "";
    for (let i = 0; i + 1 < hex.length; i += 2)
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return out;
  });
}

export function escapeHl7(value: string, sep: Hl7Separators = DEFAULT_SEPARATORS): string {
  let out = "";
  for (const ch of value.replace(/\r\n|\r|\n/g, " ")) {
    if (ch === sep.escape) out += `${sep.escape}E${sep.escape}`;
    else if (ch === sep.field) out += `${sep.escape}F${sep.escape}`;
    else if (ch === sep.component) out += `${sep.escape}S${sep.escape}`;
    else if (ch === sep.subcomponent) out += `${sep.escape}T${sep.escape}`;
    else if (ch === sep.repetition) out += `${sep.escape}R${sep.escape}`;
    else out += ch;
  }
  return out;
}

function reEsc(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function field(seg: Hl7Segment, n: number): string {
  return seg.fields[n] ?? "";
}

function comp(value: string, i: number, sep: Hl7Separators): string {
  return unescapeHl7(value.split(sep.repetition)[0].split(sep.component)[i] ?? "", sep).trim();
}

/** HL7 TS "YYYYMMDD[HHMM[SS[.S]]][+ZZZZ]" -> ISO 8601; local time UTC+1 by default. */
export function hl7DateTime(raw: string, offset = "+01:00"): string | null {
  const m = raw
    .trim()
    .match(/^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(?:(\d{2})(?:\.\d+)?)?)?([+-]\d{4})?$/);
  if (!m) return null;
  const tz = m[7] ? `${m[7].slice(0, 3)}:${m[7].slice(3)}` : offset;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}${tz}`;
}

function parseRange(raw: string): { low: number | null; high: number | null } {
  const s = raw.trim().replace(/,/g, ".");
  let m = s.match(/^(-?\d+(?:\.\d+)?)\s*[-–]\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return { low: Number(m[1]), high: Number(m[2]) };
  m = s.match(/^<=?\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return { low: null, high: Number(m[1]) };
  m = s.match(/^>=?\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return { low: Number(m[1]), high: null };
  return { low: null, high: null };
}

/**
 * Specimens of an ORU^R01 with their observations. The tube code is OBR-3
 * (filler), else OBR-2 (placer), else SPM-2. NTE segments become comments of
 * the observation (or of nothing) they follow.
 */
export function oruSpecimens(msg: Hl7Message, offset = "+01:00"): Hl7Specimen[] {
  const sep = msg.sep;
  const out: Hl7Specimen[] = [];
  let current: Hl7Specimen | null = null;
  let lastObs: Hl7Observation | null = null;
  for (const seg of msg.segments) {
    if (seg.name === "OBR") {
      const id = comp(field(seg, 3), 0, sep) || comp(field(seg, 2), 0, sep);
      current = { specimenId: id, observations: [] };
      out.push(current);
      lastObs = null;
    } else if (seg.name === "SPM" && current && !current.specimenId) {
      current.specimenId = comp(field(seg, 2), 0, sep);
    } else if (seg.name === "OBX" && current) {
      const refText = unescapeHl7(field(seg, 7), sep).trim();
      const range = parseRange(refText);
      const value = field(seg, 5)
        .split(sep.repetition)
        .map((v) => unescapeHl7(v.split(sep.component).filter(Boolean).join(" "), sep))
        .join(", ")
        .trim();
      lastObs = {
        code: comp(field(seg, 3), 0, sep),
        name: comp(field(seg, 3), 1, sep) || null,
        value,
        unit: comp(field(seg, 6), 0, sep) || null,
        refLow: range.low,
        refHigh: range.high,
        refText: refText || null,
        flag: comp(field(seg, 8), 0, sep) || null,
        status: field(seg, 11).trim() || null,
        observedAt: hl7DateTime(field(seg, 14), offset),
        comments: [],
      };
      current.observations.push(lastObs);
    } else if (seg.name === "NTE" && lastObs) {
      const text = unescapeHl7(field(seg, 3), sep).trim();
      if (text) lastObs.comments.push(text);
    }
  }
  return out.filter((s) => s.specimenId);
}

/** Tube codes asked by a QBP^Q11 (QPD-3) query. */
export function queryContainerIds(msg: Hl7Message): string[] {
  const qpd = msg.segments.find((s) => s.name === "QPD");
  if (!qpd) return [];
  return field(qpd, 3)
    .split(msg.sep.repetition)
    .map((v) => unescapeHl7(v.split(msg.sep.component)[0] ?? "", msg.sep).trim())
    .filter(Boolean);
}

function hl7Now(date = new Date(), offsetMinutes = 60): string {
  const t = new Date(date.getTime() + offsetMinutes * 60_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(
    t.getUTCMinutes(),
  )}${p(t.getUTCSeconds())}`;
}

function msh(
  type: string,
  controlId: string,
  to: { app: string; facility: string },
  now?: Date,
): string {
  const e = (v: string) => escapeHl7(v);
  return `MSH|^~\\&|MEDILINK|LAB|${e(to.app)}|${e(to.facility)}|${hl7Now(now)}||${type}|${e(controlId)}|P|2.5.1`;
}

/** Application acknowledgement of a received message. */
export function buildAck(
  msg: Pick<Hl7Message, "controlId" | "sendingApp" | "sendingFacility" | "type">,
  ok: boolean,
  text = "",
  now?: Date,
): string {
  const trigger = msg.type.split("^")[1] ?? "";
  const segs = [
    msh(
      `ACK^${trigger}^ACK`,
      `ACK${msg.controlId}`.slice(0, 20),
      { app: msg.sendingApp, facility: msg.sendingFacility },
      now,
    ),
    `MSA|${ok ? "AA" : "AE"}|${escapeHl7(msg.controlId)}${text ? `|${escapeHl7(text.slice(0, 80))}` : ""}`,
  ];
  if (!ok) segs.push(`ERR||||E|||${escapeHl7(text.slice(0, 200))}`);
  return segs.join("\r");
}

export type Hl7Order = {
  specimenId: string;
  patientId: string | null;
  lastName: string;
  firstName: string;
  birthDate: string | null; // YYYY-MM-DD
  sex: "M" | "F" | null;
  priority: "routine" | "stat";
  tests: { code: string; name: string }[];
};

/**
 * Orders of one tube for the analyzer (OML^O33, IHE LAW). With no test, the
 * order is sent as cancelled ("CA"), which answers a query for an unknown tube.
 */
export function buildOml(
  order: Hl7Order,
  to: { app: string; facility: string },
  controlId: string,
  now?: Date,
): string {
  const e = (v: string) => escapeHl7(v);
  const dob = order.birthDate ? order.birthDate.replace(/-/g, "") : "";
  const segs = [
    msh("OML^O33^OML_O33", controlId, to, now),
    `PID|1||${e(order.patientId ?? "")}||${e(order.lastName)}^${e(order.firstName)}||${dob}|${order.sex ?? "U"}`,
    `SPM|1|${e(order.specimenId)}||BLD`,
    `SAC|||${e(order.specimenId)}`,
  ];
  if (!order.tests.length) {
    segs.push(`ORC|CA||${e(order.specimenId)}`);
  }
  order.tests.forEach((t, i) => {
    segs.push(
      `ORC|NW|${e(order.specimenId)}-${i + 1}||${e(order.specimenId)}|||^^^^^${order.priority === "stat" ? "S" : "R"}`,
    );
    segs.push(`OBR|${i + 1}|${e(order.specimenId)}-${i + 1}||${e(t.code)}^${e(t.name)}^L`);
  });
  return segs.join("\r");
}
