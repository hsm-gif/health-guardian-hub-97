// Canonical JSON for signature hashes: object keys sorted at every level, so
// that the same content always gives the same text. (The lab signature used
// JSON.stringify with the top-level keys as a replacer, which also filtered
// out every nested key: the results' values were not in the hash.)
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}
