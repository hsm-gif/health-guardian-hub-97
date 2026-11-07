// Error reports without personal data (P3 / E1, src/lib/monitoring/scrub.ts).
import { loadTs, check, done } from "./load-ts.mjs";

const m = await loadTs("src/lib/monitoring/scrub.ts");

check(
  "route: query string, record ids and link tokens removed",
  m.scrubRoute("/patients/0b7c9a3e-1f2d-4c5e-8a9b-112233445566?tab=visits") === "/patients/:id" &&
    m.scrubRoute("https://medilink.dz/r/AbCdEf123456#pin") === "/r/:token" &&
    m.scrubRoute("/dossier/xyz-token/print") === "/dossier/:token/print",
);

const err = new Error(
  "Patient amina@example.com, 0661 22 33 44, NIN 109876543210987654, id 0b7c9a3e-1f2d-4c5e-8a9b-112233445566, eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl",
);
const report = m.buildErrorReport("server", err, "/patients/0b7c9a3e-1f2d-4c5e-8a9b-112233445566");
check(
  "message: e-mail, phone, national number, ids and tokens removed",
  !/amina@|0661|109876543210987654|0b7c9a3e|eyJhbGci/.test(report.message) &&
    report.message.includes("[email]") &&
    report.message.includes("[téléphone]"),
);
check(
  "stack cleaned the same way",
  report.stack !== null && !/amina@example\.com|0661 22 33 44/.test(report.stack),
);
check(
  "same error on another record: same fingerprint",
  m.buildErrorReport(
    "client",
    new TypeError("x is undefined at 12"),
    "/patients/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  ).fingerprint ===
    m.buildErrorReport(
      "client",
      new TypeError("x is undefined at 47"),
      "/patients/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    ).fingerprint,
);
check(
  "length capped",
  m.buildErrorReport("client", new Error("a".repeat(5000))).message.length <= m.MAX_MESSAGE,
);
check("non-Error values reported too", m.buildErrorReport("client", "boom").message === "boom");

done();
