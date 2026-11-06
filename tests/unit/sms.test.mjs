// SMS layer (É4): phone normalisation, provider selection, logging of sends and
// the queued-message dispatcher (no double send when cron runs overlap).
import { loadTs, check, done } from "./load-ts.mjs";
import { fakeDb } from "./fake-db.mjs";

const provider = await loadTs("src/lib/sms/provider.ts");
const sms = await loadTs("src/lib/sms/send.ts", ["./provider"]);
const { normalizeDzPhone, getSmsProvider, logSmsProvider } = provider;

check(
  "phone: 0661 23 45 67 -> +213661234567",
  normalizeDzPhone("0661 23 45 67") === "+213661234567",
);
check(
  "phone: 00213 / +213 (0) forms",
  normalizeDzPhone("00213 661234567") === "+213661234567" &&
    normalizeDzPhone("+213 (0)7 70 12 34 56") === "+213770123456",
);
check("phone: landline kept (021 …)", normalizeDzPhone("021 23 45 67") === "+21321234567");
check(
  "phone: foreign or short numbers rejected",
  normalizeDzPhone("+33 6 12 34 56 78") === null && normalizeDzPhone("0661") === null,
);
check(
  "provider: log by default",
  getSmsProvider(undefined).name === "log" && getSmsProvider("").name === "log",
);
check(
  "provider: unknown name falls back to log, never throws",
  getSmsProvider("acme").name === "log",
);

const now = new Date("2026-10-14T12:00:00Z");
const db = fakeDb({ sms_messages: [] });
const out = {
  clinicId: "c1",
  createdBy: "d1",
  toPhone: "0661234567",
  toName: "A",
  body: "x".repeat(400),
  kind: "reminder_day_before",
};
const logged = await sms.sendSms(db, logSmsProvider, out, now);
const row = db.tables.sms_messages[0];
check(
  "send: log provider records a simulated message",
  logged.result.status === "simulated" &&
    row.status === "simulated" &&
    row.sent_at === now.toISOString(),
);
check("send: body capped at two segments", row.body.length === sms.SMS_MAX_LENGTH);

const sent = [];
const real = {
  name: "fake",
  send: async (m) => (sent.push(m), { status: "sent", providerMessageId: "m1" }),
};
await sms.sendSms(db, real, { ...out, body: "hi" }, now);
check("send: provider receives the E.164 number", sent[0]?.to === "+213661234567");
const bad = await sms.sendSms(db, real, { ...out, toPhone: "12" }, now);
check(
  "send: invalid number logged as failed, provider not called",
  bad.result.status === "failed" &&
    sent.length === 1 &&
    db.tables.sms_messages.at(-1).sent_at === null,
);
const boom = {
  name: "boom",
  send: async () => {
    throw new Error("gateway down");
  },
};
const down = await sms.sendSms(db, boom, out, now);
check(
  "send: provider exception becomes a failed row",
  down.result.status === "failed" && db.tables.sms_messages.at(-1).error === "gateway down",
);

// Queued messages (clinic campaigns, lab PINs): overlapping cron runs send each once.
const q = fakeDb({
  sms_messages: [
    { id: "q1", status: "queued", to_phone: "0661234567", body: "a", created_at: "1" },
    { id: "q2", status: "queued", to_phone: "0770123456", body: "b", created_at: "2" },
    { id: "q3", status: "simulated", to_phone: "0550123456", body: "c", created_at: "3" },
  ],
});
const calls = [];
const counting = { name: "count", send: async (m) => (calls.push(m.to), { status: "sent" }) };
const [r1, r2] = await Promise.all([
  sms.dispatchQueuedSms(q, counting, 100, now),
  sms.dispatchQueuedSms(q, counting, 100, now),
]);
check(
  "dispatch: each queued SMS sent exactly once across overlapping runs",
  calls.length === 2 && r1.sent + r2.sent === 2,
);
check(
  "dispatch: rows end as sent, other statuses untouched",
  q.tables.sms_messages.map((r) => r.status).join() === "sent,sent,simulated",
);

done();
