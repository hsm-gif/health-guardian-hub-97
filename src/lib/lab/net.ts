// Source address checks for analyzers (lab_analyzers.allowed_ip, a CIDR such
// as "192.168.1.0/24" or a single address). IPv4 ranges and exact IPv6
// addresses are supported; IPv4-mapped IPv6 ("::ffff:10.0.0.5") counts as IPv4.

/** First address of an X-Forwarded-For header (the client), trimmed. */
export function clientIp(forwardedFor: string | null | undefined): string {
  return (forwardedFor ?? "").split(",")[0]?.trim() ?? "";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

function stripMapped(ip: string): string {
  const m = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return m ? m[1] : ip;
}

/** True when `ip` is inside `cidr`. An empty rule allows every address. */
export function ipAllowed(ip: string, cidr: string | null | undefined): boolean {
  const rule = (cidr ?? "").trim();
  if (!rule) return true;
  const addr = stripMapped(ip.trim());
  if (!addr) return false;
  const [base, bitsRaw] = rule.split("/");
  const baseAddr = stripMapped(base);
  const a = ipv4ToInt(addr);
  const b = ipv4ToInt(baseAddr);
  if (a !== null && b !== null) {
    const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
    if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    if (bits === 0) return true;
    const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (a & mask) >>> 0 === (b & mask) >>> 0;
  }
  // IPv6: exact address only (a /128 rule or no prefix).
  if (bitsRaw !== undefined && bitsRaw !== "128") return false;
  return addr.toLowerCase() === baseAddr.toLowerCase();
}
