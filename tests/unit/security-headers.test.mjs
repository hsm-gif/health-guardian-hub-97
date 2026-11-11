// Security headers of every response (docs/PLAN-RENFORCEMENT.md, R3) and the
// rule that keeps names visible: the browser reads another account's name
// from the view public_profiles, never from the table profiles (R5).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const { securityHeaders, withSecurityHeaders } = await loadTs("src/lib/security-headers.ts");

const prod = securityHeaders("https://medilink.dz/patients");
check(
  "no other site frames the platform",
  /frame-ancestors 'self'(;|$)/.test(prod["Content-Security-Policy"]) &&
    prod["X-Frame-Options"] === "SAMEORIGIN",
);
check(
  "base and plugins locked",
  /base-uri 'self'/.test(prod["Content-Security-Policy"]) &&
    /object-src 'none'/.test(prod["Content-Security-Policy"]),
);
check("content type never guessed", prod["X-Content-Type-Options"] === "nosniff");
check("HTTPS remembered in production", /max-age=31536000/.test(prod["Strict-Transport-Security"]));
check(
  "camera, microphone, screen and location for the platform only",
  ["camera=(self)", "microphone=(self)", "display-capture=(self)", "geolocation=(self)"].every(
    (p) => prod["Permissions-Policy"].includes(p),
  ) && prod["Permissions-Policy"].includes("usb=()"),
);

const local = securityHeaders("http://localhost:8080/login");
check("no HSTS on plain HTTP (local)", !("Strict-Transport-Security" in local));
check("local pages are protected from framing too", local["X-Frame-Options"] === "SAMEORIGIN");

const preview = securityHeaders("https://project--abc.lovable.app/");
check(
  "the Lovable editor may frame its own preview, nothing else",
  preview["Content-Security-Policy"].includes("https://lovable.dev") &&
    !("X-Frame-Options" in preview) &&
    !preview["Content-Security-Policy"].includes("*;"),
);
check(
  "a look-alike host gets no exception",
  securityHeaders("https://lovable.app.evil.example/")["X-Frame-Options"] === "SAMEORIGIN",
);

const res = withSecurityHeaders(
  new Response("{}", {
    headers: { "content-type": "application/json", "X-Frame-Options": "DENY" },
  }),
  "https://medilink.dz/api/public/x",
);
check("headers added to a response", res.headers.get("X-Content-Type-Options") === "nosniff");
check("a stricter header set by the route is kept", res.headers.get("X-Frame-Options") === "DENY");
check("body and content type untouched", res.headers.get("content-type") === "application/json");

const relayed = withSecurityHeaders(
  Response.redirect("https://medilink.dz/login", 302),
  "https://medilink.dz/",
);
check(
  "immutable response copied, status kept",
  relayed.status === 302 && relayed.headers.get("X-Content-Type-Options") === "nosniff",
);

// ---------- Names of other accounts: public_profiles ----------
// Since migration 43 each account reads its own row of `profiles` only. A
// page that reads someone else's name from the table gets nothing, silently
// (authors shown as "Membre"). Browser code must use the view.
function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* sources(p);
    else if (/\.tsx?$/.test(name)) yield p;
  }
}
const OWN_ROW =
  /\.eq\(\s*"id",\s*(?:user!?\??\.id|uid|userId|session\.user\.id|data\.user\.id|u\.id|me)\s*[,)]/;
const offenders = [];
for (const file of sources(join(ROOT, "src"))) {
  const rel = file.slice(ROOT.length + 1).replaceAll("\\", "/");
  // Server code uses the service key on purpose (it checks the caller itself).
  if (/\.server\.ts$|\.functions\.ts$|^src\/routes\/api\/|^src\/integrations\//.test(rel)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (!/\.from\("profiles"\)/.test(line)) return;
    const stmt = lines.slice(i, i + 8).join("\n");
    const chain = stmt.slice(stmt.indexOf('.from("profiles")'));
    if (/^\.from\("profiles"\)\s*\.(update|insert|upsert)\(/.test(chain)) return;
    if (!OWN_ROW.test(chain)) offenders.push(`${rel}:${i + 1}`);
  });
}
check(
  `browser code reads other accounts through public_profiles (${offenders.join(", ") || "ok"})`,
  offenders.length === 0,
);

done();
