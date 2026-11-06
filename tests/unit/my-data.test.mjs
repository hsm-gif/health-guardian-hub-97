// "Mes données" (loi 18-07): personal data export and consent enforcement.
import { loadTs, check, done } from "./load-ts.mjs";
import { fakeDb } from "./fake-db.mjs";

const myData = await loadTs("src/lib/my-data.ts");
const sms = await loadTs("src/lib/sms/send.ts", ["./provider"]);

const cleaned = myData.redactSecrets({
  id: "1",
  share_token: "x",
  pin_hash: "y",
  api_key: "z",
  webhook_secret: "w",
  name: "A",
});
check("export: secret columns removed", Object.keys(cleaned).join() === "id,name");

const db = fakeDb({
  profiles: [
    { id: "u1", full_name: "Amina", phone: "0661" },
    { id: "u2", full_name: "Other" },
  ],
  patients: [
    { id: "p1", user_id: "u1", full_name: "Amina" },
    { id: "p2", user_id: "u2", full_name: "Other" },
  ],
  visits: [
    { id: "v1", patient_id: "p1" },
    { id: "v2", patient_id: "p2" },
  ],
  prescriptions: [{ id: "rx1", patient_id: "p1", medication: "Amoxicilline" }],
  teleconsultations: [
    { id: "tc1", patient_id: "u1", share_token: "secret-link" },
    { id: "tc2", patient_id: "u2" },
  ],
  notifications: [
    { id: "n1", user_id: "u1" },
    { id: "n2", user_id: "u2" },
  ],
  user_consents: [{ user_id: "u1", purpose: "sms_reminders", granted: false }],
});
const out = await myData.collectMyData(db, "u1", new Date("2026-10-14T12:00:00Z"));
check("export: own profile only", out.profile?.full_name === "Amina");
check(
  "export: medical records of linked patients only",
  out.medical.patients.length === 1 &&
    out.medical.visits.map((v) => v.id).join() === "v1" &&
    out.medical.prescriptions.length === 1,
);
check(
  "export: account tables filtered on the user",
  out.account.notifications.map((n) => n.id).join() === "n1" &&
    out.account.teleconsultations.length === 1,
);
check(
  "export: tokens stripped inside tables",
  !("share_token" in out.account.teleconsultations[0]),
);
check(
  "export: every declared source present (empty when no data)",
  myData.ACCOUNT_SOURCES.every(([t]) => Array.isArray(out.account[t])) &&
    myData.PATIENT_SOURCES.every((t) => Array.isArray(out.medical[t])),
);
check("export: consents included", out.account.user_consents.length === 1);

const none = await myData.collectMyData(fakeDb({ profiles: [{ id: "u9" }] }), "u9");
check(
  "export: account without patient record",
  none.medical.patients.length === 0 && none.medical.visits.length === 0,
);

check(
  "sms consent: withdrawn via linked patient record",
  (await sms.smsRemindersAllowed(db, { patientId: "p1" })) === false,
);
check(
  "sms consent: withdrawn via account",
  (await sms.smsRemindersAllowed(db, { userId: "u1" })) === false,
);
check(
  "sms consent: no choice recorded -> allowed",
  (await sms.smsRemindersAllowed(db, { userId: "u2" })) === true,
);
check(
  "sms consent: walk-in patient without account -> allowed",
  (await sms.smsRemindersAllowed(db, { patientId: null })) === true,
);

done();
