// Minimal ASTM E1394 record parser. ASTM frames are typically wrapped in
// <STX>...<ETX> by the transport layer (E1381). We accept already-stripped
// payloads — one record per line, fields separated by "|", repeats by "\",
// components by "^".
//
// Supported records for results ingestion:
//   H — header
//   P — patient
//   O — order (O.3 = specimen/accession ID)
//   R — result (R.3 = test ID, R.4 = value, R.5 = unit, R.6 = ref range,
//                R.7 = abnormal flag, R.13 = observed_at)
//   L — terminator

export type AstmRecord = { type: string; fields: string[] };

export function parseAstm(raw: string): AstmRecord[] {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      // Strip optional sequence number prefix "1H|", "2P|", etc.
      const cleaned = line.replace(/^\d+/, "");
      const fields = cleaned.split("|");
      return { type: fields[0] ?? "", fields };
    });
}

export type AstmResult = {
  sample_code: string;
  loinc_code: string | null;
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  observed_at: string | null;
};

export function astmToResults(records: AstmRecord[]): AstmResult[] {
  const out: AstmResult[] = [];
  let currentSample = "";
  for (const r of records) {
    if (r.type === "O") {
      currentSample = (r.fields[3] ?? "").split("^")[0] ?? "";
    } else if (r.type === "R" && currentSample) {
      const testId = (r.fields[3] ?? "").split("^");
      const refRaw = r.fields[6] ?? "";
      const [lo, hi] = refRaw.split(/[-–to]+/i).map((x) => Number(x.trim()));
      const obs = r.fields[13] ?? "";
      out.push({
        sample_code: currentSample,
        loinc_code: testId[3] || null,
        analyte: testId[1] || testId[0] || "Unknown",
        value: r.fields[4] ?? "",
        unit: r.fields[5] || null,
        ref_low: Number.isFinite(lo) ? lo : null,
        ref_high: Number.isFinite(hi) ? hi : null,
        ref_text: refRaw || null,
        flag: r.fields[7] || null,
        observed_at: obs
          ? `${obs.slice(0, 4)}-${obs.slice(4, 6)}-${obs.slice(6, 8)}T${obs.slice(8, 10) || "00"}:${obs.slice(10, 12) || "00"}:00Z`
          : null,
      });
    }
  }
  return out;
}
