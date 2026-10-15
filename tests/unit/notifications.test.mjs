// Notifications in the reader's language (É10).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { check, done, loadTs, ROOT } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const n = await loadTs("src/lib/notifications.ts", ["./format"]);
const packs = await computePacks();
const lookupOf = (lang) => (k) => packs[lang][k];

// Row written by the server: key, params, French fallback.
const row = n.notificationRow(
  {
    userId: "u1",
    kind: "teleconsultation",
    titleKey: "notif_tc_reminder_title",
    bodyKey: "notif_tc_reminder_patient_body",
    params: {
      subject: { $t: "notif_subject_tc" },
      date: "2026-10-20T09:30:00.000Z",
      calendar: { $t: "notif_calendar_line", params: { url: "https://x/ics" } },
    },
    link: "/teleconsultation/1",
  },
  packs.fr,
);
check(
  "stores the keys",
  row.title_key === "notif_tc_reminder_title" && row.body_key === "notif_tc_reminder_patient_body",
);
check("French fallback title", row.title === "Rappel : téléconsultation demain");
check(
  "French fallback body: nested key, date, URL",
  row.body.startsWith("Téléconsultation — ") &&
    row.body.includes("https://x/ics") &&
    !row.body.includes("{"),
);

// Read back in each language.
for (const [lang, word] of [
  ["ar", "تذكير"],
  ["en", "Reminder"],
  ["fr", "Rappel"],
]) {
  const r = n.renderNotification(row, lookupOf(lang), lang);
  check(`${lang}: title in the reader's language`, r.title.includes(word));
  check(`${lang}: no placeholder left`, !/\{\w+\}/.test(r.title + r.body));
}
const ar = n.renderNotification(row, lookupOf("ar"), "ar");
check(
  "ar: nested key translated",
  ar.body.includes("استشارة عن بُعد") && ar.body.includes("أضف إلى التقويم"),
);

// Vaccine name stored in three languages: the reader's one is shown.
const vac = n.renderNotification(
  {
    title: "Vaccination à prévoir",
    body: null,
    title_key: "notif_vaccine_due_title",
    body_key: "notif_vaccine_due_patient_body",
    params: { vaccine: { $lang: { fr: "ROR", ar: "الحصبة", en: "MMR" } }, date: "2026-11-02" },
  },
  lookupOf("ar"),
  "ar",
);
check(
  "per-language value picked for the reader",
  vac.body.includes("الحصبة") && !vac.body.includes("ROR"),
);

// Free text typed by a person stays as is; old rows keep their text.
const free = n.notificationRow(
  { userId: "u", kind: "info", titleKey: "notif_verif_rejected_title", body: "Photo floue" },
  packs.fr,
);
check("free body kept, no body key", free.body === "Photo floue" && free.body_key === null);
check(
  "free body shown as is",
  n.renderNotification(free, lookupOf("en"), "en").body === "Photo floue",
);
const old = n.renderNotification(
  { title: "Ancien titre", body: "Ancien corps" },
  lookupOf("en"),
  "en",
);
check(
  "rows without key keep their text",
  old.title === "Ancien titre" && old.body === "Ancien corps",
);
const status = n.renderTemplate("{s}", { s: { $t: "st_unknown_code" } }, lookupOf("fr"), "fr");
check("unknown status code shown as the code", status === "unknown_code");

// Every key the server sends exists in French and Arabic.
const files = [];
const walk = (d) => {
  for (const e of readdirSync(join(ROOT, d))) {
    const p = `${d}/${e}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e)) files.push(p);
  }
};
walk("src/lib");
walk("src/routes/api");
const keys = new Set(
  ["approved", "rejected", "more_info"].flatMap((k) => [
    `notif_verif_${k}_title`,
    `notif_verif_${k}_body`,
  ]),
);
for (const f of files) {
  const src = readFileSync(join(ROOT, f), "utf8");
  for (const m of src.matchAll(/(?:titleKey|bodyKey|\$t|message_key):\s*([^,\n}]+)/g))
    for (const k of m[1].matchAll(/"((?:notif|pay_msg|cal_msg)_[a-z0-9_]+)"/g)) keys.add(k[1]);
}
// Keys written by SQL functions (migrations).
for (const f of readdirSync(join(ROOT, "supabase/migrations")))
  for (const k of readFileSync(join(ROOT, "supabase/migrations", f), "utf8").matchAll(
    /'(notif_[a-z0-9_]+)'/g,
  ))
    keys.add(k[1]);
const missing = [...keys].filter((k) => !packs.fr[k] || !packs.ar[k]);
check(
  `${keys.size} clés envoyées par le serveur, toutes traduites${missing.length ? ` (manquantes : ${missing})` : ""}`,
  keys.size > 30 && !missing.length,
);

done();
