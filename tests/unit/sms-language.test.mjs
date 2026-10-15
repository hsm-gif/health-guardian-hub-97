// SMS in the recipient's language (É10).
import { check, done, loadTs } from "./load-ts.mjs";
import { fakeDb } from "./fake-db.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const sms = await loadTs("src/lib/sms/send.ts", ["./provider"]);
const db = fakeDb({
  profiles: [
    { id: "u-ar", ui_language: "ar", language: "ar" },
    { id: "u-en", ui_language: "en", language: "ar" },
    { id: "u-new", ui_language: null, language: "ar" },
    { id: "u-ber", ui_language: "ber", language: "ar" },
  ],
  patients: [
    { id: "p1", user_id: "u-ar" },
    { id: "p2", user_id: null },
  ],
});
check("account in Arabic", (await sms.recipientLanguage(db, { userId: "u-ar" })) === "ar");
check("account in English", (await sms.recipientLanguage(db, { userId: "u-en" })) === "en");
check(
  "never saved (profiles.language default ignored): French",
  (await sms.recipientLanguage(db, { userId: "u-new" })) === "fr",
);
check("Tamazight: French SMS", (await sms.recipientLanguage(db, { userId: "u-ber" })) === "fr");
check(
  "patient record linked to an account",
  (await sms.recipientLanguage(db, { patientId: "p1" })) === "ar",
);
check(
  "phone-only patient: French",
  (await sms.recipientLanguage(db, { patientId: "p2" })) === "fr",
);
check("nobody: French", (await sms.recipientLanguage(db, {})) === "fr");

// Every SMS text exists in the three languages and stays short.
const packs = await computePacks();
const keys = Object.keys(packs.fr).filter(
  (k) => k.startsWith("sms_") && /^sms_(tc|appt|waitlist|lab)_/.test(k),
);
check(`${keys.length} SMS texts`, keys.length >= 8);
for (const k of keys) {
  const ok = ["fr", "ar", "en"].every((l) => packs[l][k]);
  // Arabic SMS: 70 characters per part; three parts at most before the link.
  check(`${k}: three languages, Arabic ≤ 210 characters`, ok && packs.ar[k].length <= 210);
}

done();
