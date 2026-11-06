// Prepares the local mail server of the É9 prototype (docker/mail): creates
// the mail domain through the Stalwart admin API. Mailboxes are created by
// each professional from the webmail ("Créer ma boîte").
// LOCAL ONLY: refuses any server other than 127.0.0.1 / localhost.
import { readFileSync, existsSync } from "node:fs";

function envLocal() {
  const out = {};
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/.exec(line);
      if (m && !(m[1] in out)) out[m[1]] = m[2];
    }
  }
  return { ...out, ...process.env };
}

const env = envLocal();
const base = (env.MAIL_JMAP_URL || "http://127.0.0.1:8088").replace(/\/$/, "");
const domain = (env.MAIL_DOMAIN || "medilink.local").toLowerCase();
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.error(`Refus : ${base} n'est pas un serveur local.`);
  process.exit(1);
}
const auth =
  "Basic " +
  Buffer.from(
    `${env.MAIL_ADMIN_USER || "admin"}:${env.MAIL_ADMIN_SECRET || "medilink-dev-admin"}`,
  ).toString("base64");

const res = await fetch(`${base}/api/principal`, {
  method: "POST",
  headers: { Authorization: auth, "Content-Type": "application/json" },
  body: JSON.stringify({ type: "domain", name: domain, description: "MediLink (prototype local)" }),
}).catch((e) => {
  console.error(
    `Serveur mail injoignable (${base}) : lancez d'abord npm run mail:start.`,
    e.message,
  );
  process.exit(1);
});
const out = await res.json().catch(() => ({}));
if (res.ok && !out.error) console.log(`Domaine ${domain} créé.`);
else if (out.error === "fieldAlreadyExists") console.log(`Domaine ${domain} déjà présent.`);
else {
  console.error("Échec :", res.status, JSON.stringify(out));
  process.exit(1);
}
console.log(
  "Prêt. Dans .env.local : VITE_MODULE_MAIL=on et les variables MAIL_* (docs/MESSAGERIE-PROTOTYPE.md).",
);
