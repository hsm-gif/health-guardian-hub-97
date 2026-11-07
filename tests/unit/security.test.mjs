// Stripe webhook signature verification and blog HTML sanitization.
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";
import { fakeDb } from "./fake-db.mjs";

const { verifyStripeSignature } = await loadTs("src/lib/stripe-signature.server.ts");
const { sanitizeHtml } = await loadTs("src/lib/sanitize-html.ts", ["isomorphic-dompurify"]);
const chargily = await loadTs("src/lib/chargily.server.ts");
const { redactPII } = await loadTs("src/lib/pii-redact.ts");

const secret = "whsec_test";
const body = '{"type":"payment_intent.succeeded"}';
const now = 1_800_000_000;
const sign = (t, b = body) => createHmac("sha256", secret).update(`${t}.${b}`).digest("hex");

check(
  "stripe: valid signature accepted",
  verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, now).valid,
);
check(
  "stripe: any matching v1 accepted (secret rotation)",
  verifyStripeSignature(body, `t=${now},v1=deadbeef,v1=${sign(now)}`, secret, now).valid,
);
check(
  "stripe: tampered body rejected",
  !verifyStripeSignature(body + " ", `t=${now},v1=${sign(now)}`, secret, now).valid,
);
check(
  "stripe: replay older than 5 min rejected",
  !verifyStripeSignature(body, `t=${now - 301},v1=${sign(now - 301)}`, secret, now).valid,
);
check("stripe: missing header rejected", !verifyStripeSignature(body, null, secret, now).valid);
check("stripe: malformed header rejected", !verifyStripeSignature(body, "abc", secret, now).valid);

const html = sanitizeHtml(
  '<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)>' +
    '<a href="javascript:alert(1)">l</a><iframe src="https://www.youtube.com/embed/a"></iframe></p>',
);
check(
  "sanitize: scripts, handlers and javascript: URLs removed",
  !/script|onerror|onclick|javascript:/i.test(html),
);
check("sanitize: allowed embeds kept", html.includes("https://www.youtube.com/embed/a"));

// Chargily: header `signature` = hex(HMAC-SHA256(rawBody, secret key))
const sk = "test_sk_abc";
const raw = '{"type":"checkout.paid","data":{"id":"01hj"}}';
const chSig = createHmac("sha256", sk).update(raw).digest("hex");
check("chargily: valid signature accepted", chargily.verifyChargilySignature(raw, chSig, sk));
check(
  "chargily: uppercase hex accepted",
  chargily.verifyChargilySignature(raw, chSig.toUpperCase(), sk),
);
check("chargily: tampered body rejected", !chargily.verifyChargilySignature(raw + " ", chSig, sk));
check(
  "chargily: wrong key rejected",
  !chargily.verifyChargilySignature(raw, chSig, "test_sk_other"),
);
check("chargily: missing signature rejected", !chargily.verifyChargilySignature(raw, null, sk));
check("chargily: paid -> captured", chargily.chargilyEventToStatus("checkout.paid") === "captured");
check("chargily: failed -> failed", chargily.chargilyEventToStatus("checkout.failed") === "failed");
check(
  "chargily: unknown event ignored",
  chargily.chargilyEventToStatus("customer.created") === null,
);
check(
  "chargily: test vs live base URL",
  chargily.chargilyBaseUrl("test") === "https://pay.chargily.net/test/api/v2" &&
    chargily.chargilyBaseUrl("live") === "https://pay.chargily.net/api/v2",
);

// createChargilyCheckout sends the documented request shape
let sent;
const fakeFetch = async (url, init) => {
  sent = { url, init };
  return new Response(
    JSON.stringify({
      id: "co_1",
      checkout_url: "https://pay.chargily.dz/test/checkouts/co_1/pay",
      status: "pending",
    }),
    { status: 200 },
  );
};
const co = await chargily.createChargilyCheckout(
  {
    secretKey: sk,
    mode: "test",
    amountDzd: 2500,
    paymentMethod: "cib",
    successUrl: "https://x.dz/ok",
    metadata: { transaction_id: "t1" },
  },
  fakeFetch,
);
const sentBody = JSON.parse(sent.init.body);
check(
  "chargily: POST /checkouts with Bearer secret",
  sent.url === "https://pay.chargily.net/test/api/v2/checkouts" &&
    sent.init.headers.Authorization === `Bearer ${sk}`,
);
check(
  "chargily: amount in DZD, currency dzd, method cib",
  sentBody.amount === 2500 && sentBody.currency === "dzd" && sentBody.payment_method === "cib",
);
check("chargily: returns checkout_url", co.checkout_url.endsWith("/pay"));

// Cron endpoints: shared secret (CRON_SECRET), header or Bearer token.
const { checkCronAuth } = await loadTs("src/lib/cron-auth.server.ts");
const hook = (headers) =>
  new Request("https://x.dz/api/public/hooks/sms-reminders", { method: "POST", headers });
check(
  "cron: right secret in x-cron-secret accepted",
  checkCronAuth(hook({ "x-cron-secret": "s3cret" }), "s3cret") === null,
);
check(
  "cron: right secret as Bearer accepted",
  checkCronAuth(hook({ authorization: "Bearer s3cret" }), "s3cret") === null,
);
check(
  "cron: wrong or missing secret -> 401",
  checkCronAuth(hook({ "x-cron-secret": "nope" }), "s3cret")?.status === 401 &&
    checkCronAuth(hook({}), "s3cret")?.status === 401,
);
check(
  "cron: public anon apikey no longer enough",
  checkCronAuth(hook({ apikey: "eyJ.anon" }), "s3cret")?.status === 401,
);
const warn = console.warn;
console.warn = () => {};
check(
  "cron: transition mode (no CRON_SECRET) still accepts",
  checkCronAuth(hook({}), undefined) === null,
);
console.warn = warn;

// Clinical AI switch: the server code is mapped to a translated message.
const aiErr = await loadTs("src/lib/ai-errors.ts");
const tr = (k) => `[${k}]`;
check(
  "ai: disabled-by-clinic code translated",
  aiErr.aiErrorMessage(tr, aiErr.AI_DISABLED_BY_CLINIC) === "[ai_disabled_by_clinic]",
);
check(
  "ai: other errors kept, empty -> generic",
  aiErr.aiErrorMessage(tr, "boom") === "boom" &&
    aiErr.aiErrorMessage(tr, undefined) === "[ai_failed]",
);
check(
  "ai: provider error keys translated",
  aiErr.aiErrorMessage(tr, "err_ai_rate_limited") === "[err_ai_rate_limited]",
);

// Self-service subscriptions (É4): the Chargily webhook settles the plan payment.
const billing = await loadTs("src/lib/subscription-billing.ts");
const DAY = 86_400_000;
const t0 = new Date("2026-10-14T12:00:00Z");
const in10 = new Date(t0.getTime() + 10 * DAY).toISOString();
const p1 = billing.nextSubscriptionPeriod(
  { plan_code: "pro", status: "active", current_period_end: in10 },
  "pro",
  1,
  t0,
);
check(
  "subscription: renewal extends from the current end",
  p1.renews && p1.end.getTime() === t0.getTime() + 40 * DAY,
);
const p2 = billing.nextSubscriptionPeriod(
  { plan_code: "free", status: "active", current_period_end: in10 },
  "pro",
  1,
  t0,
);
check("subscription: plan change starts now", !p2.renews && p2.start.getTime() === t0.getTime());
const p3 = billing.nextSubscriptionPeriod(
  {
    plan_code: "pro",
    status: "active",
    current_period_end: new Date(t0.getTime() - DAY).toISOString(),
  },
  "pro",
  1,
  t0,
);
check(
  "subscription: expired plan restarts now",
  !p3.renews && p3.end.getTime() === t0.getTime() + 30 * DAY,
);

const db = fakeDb({
  subscription_payments: [
    { id: "pay1", user_id: "u1", plan_code: "pro", payment_method: "chargily", status: "pending" },
  ],
  user_subscriptions: [
    {
      user_id: "u1",
      plan_code: "free",
      status: "active",
      current_period_start: "2026-10-01T00:00:00Z",
      current_period_end: in10,
    },
  ],
});
const first = await billing.settleSubscriptionPayment(db, "pay1", "captured", t0);
const sub = db.tables.user_subscriptions[0];
check(
  "subscription: paid webhook activates the plan",
  first === "approved" &&
    sub.plan_code === "pro" &&
    sub.current_period_end === new Date(t0.getTime() + 30 * DAY).toISOString(),
);
check(
  "subscription: payment marked approved with its period",
  db.tables.subscription_payments[0].status === "approved" &&
    db.tables.subscription_payments[0].period_granted_end === sub.current_period_end,
);
const endAfterFirst = sub.current_period_end;
const again = await billing.settleSubscriptionPayment(
  db,
  "pay1",
  "captured",
  new Date(t0.getTime() + DAY),
);
check(
  "subscription: retried webhook is a no-op (idempotent)",
  again === "already_settled" && sub.current_period_end === endAfterFirst,
);
const late = await billing.settleSubscriptionPayment(db, "pay1", "failed", t0);
check(
  "subscription: late failure does not undo an approved payment",
  late === "already_settled" && db.tables.subscription_payments[0].status === "approved",
);

const db2 = fakeDb({
  subscription_payments: [
    { id: "pay2", user_id: "u2", plan_code: "pro", payment_method: "chargily", status: "pending" },
  ],
  user_subscriptions: [
    { user_id: "u2", plan_code: "free", status: "active", current_period_end: in10 },
  ],
});
check(
  "subscription: failed payment is rejected, plan unchanged",
  (await billing.settleSubscriptionPayment(db2, "pay2", "failed", t0)) === "rejected" &&
    db2.tables.user_subscriptions[0].plan_code === "free",
);
check(
  "subscription: unknown payment ignored",
  (await billing.settleSubscriptionPayment(db2, "nope", "captured", t0)) === "not_found",
);

// Two deliveries racing: both read "pending", only one may extend the subscription.
const db3 = fakeDb({
  subscription_payments: [
    { id: "pay3", user_id: "u3", plan_code: "pro", payment_method: "chargily", status: "pending" },
  ],
  user_subscriptions: [],
});
const results = await Promise.all([
  billing.settleSubscriptionPayment(db3, "pay3", "captured", t0),
  billing.settleSubscriptionPayment(db3, "pay3", "captured", t0),
]);
check(
  "subscription: concurrent deliveries settle once",
  results.filter((r) => r === "approved").length === 1 &&
    db3.tables.user_subscriptions.length === 1,
);

// PII redaction before AI calls (loi 18-07 data minimisation)
const note =
  "Patient Karim Benali, tél 0661 23 45 67 / +213 5 55 12 34 56, mail k.benali@mail.dz, NIN 109870123456789012. Allergie pénicilline, 500 mg 3x/j depuis 2024-03-01.";
const red = redactPII(note, ["Karim Benali"]);
check("redact: phones removed", !/0661|555/.test(red) && red.includes("[téléphone]"));
check("redact: email removed", !red.includes("@") && red.includes("[email]"));
check("redact: NIN removed", !red.includes("109870123456789012"));
check("redact: known name removed", !/Karim|Benali/.test(red));
check(
  "redact: clinical content kept",
  red.includes("500 mg") && red.includes("2024-03-01") && red.includes("pénicilline"),
);
console.log("  ->", red);

// ---------- P1 / S2: FHIR access on the patient's consent ----------
const fhir = await loadTs("src/lib/fhir-grants.ts");
const allScopes = ["Patient.read", "Encounter.read", "MedicationRequest.read"];
const live = { scopes: ["Patient.read", "Encounter.read"], expires_at: null, revoked_at: null };
const at = new Date("2026-11-06T12:00:00Z");
check("fhir: no consent, no access", fhir.effectiveFhirScopes(allScopes, null, at) === null);
check(
  "fhir: scopes = partner key ∩ patient consent",
  JSON.stringify(fhir.effectiveFhirScopes(allScopes, live, at)) ===
    '["Patient.read","Encounter.read"]' &&
    JSON.stringify(fhir.effectiveFhirScopes(["Patient.read"], live, at)) === '["Patient.read"]',
);
check(
  "fhir: withdrawn or expired consent closes access",
  fhir.effectiveFhirScopes(allScopes, { ...live, revoked_at: "2026-11-01T00:00:00Z" }, at) ===
    null &&
    fhir.effectiveFhirScopes(allScopes, { ...live, expires_at: "2026-11-06T11:59:59Z" }, at) ===
      null &&
    fhir.effectiveFhirScopes(allScopes, { ...live, expires_at: "2026-12-01T00:00:00Z" }, at) !==
      null,
);
check(
  "fhir: nothing readable without Patient.read on both sides",
  fhir.effectiveFhirScopes(["Encounter.read"], live, at) === null &&
    fhir.effectiveFhirScopes(allScopes, { ...live, scopes: ["Encounter.read"] }, at) === null,
);
check(
  "fhir: stored consent keeps Patient.read and drops unknown scopes",
  JSON.stringify(fhir.normalizeGrantScopes(["Encounter.read", "Observation.write"])) ===
    '["Patient.read","Encounter.read"]',
);

// ---------- P1 / S10: records linked only to a number verified by SMS code ----------
const pv = await loadTs("src/lib/phone-verification.ts");
const codes = Array.from({ length: 50 }, () => pv.newPhoneCode());
check(
  "phone: codes are 6 digits and vary",
  codes.every((c) => /^\d{6}$/.test(c)) && new Set(codes).size > 40,
);
const h1 = await pv.hashPhoneCode("u1", "+213661998877", "123456");
check(
  "phone: hash bound to account, number and code",
  h1 === (await pv.hashPhoneCode("u1", "+213661998877", "123456")) &&
    h1 !== (await pv.hashPhoneCode("u2", "+213661998877", "123456")) &&
    h1 !== (await pv.hashPhoneCode("u1", "+213661998878", "123456")) &&
    h1 !== (await pv.hashPhoneCode("u1", "+213661998877", "123457")),
);
const variants = pv.phoneVariants("+213661998877", " 0661 99 88 77 ");
check(
  "phone: exact spellings of the same number only",
  ["+213661998877", "213661998877", "0661998877", "00213661998877", "0661 99 88 77"].every((v) =>
    variants.includes(v),
  ) && variants.every((v) => v.replace(/\D/g, "").endsWith("661998877")),
);

// Q7: a Response thrown by a server function reaches the browser as a normal
// result (the page then shows a success). Server code throws Error(key), and
// every err_ key it throws is translated.
const sources = [];
const walkSrc = (d) => {
  for (const e of readdirSync(join(ROOT, d))) {
    const p = `${d}/${e}`;
    if (statSync(join(ROOT, p)).isDirectory()) walkSrc(p);
    else if (/\.(ts|tsx)$/.test(e)) sources.push(p);
  }
};
walkSrc("src");
const thrown = sources.filter((f) =>
  /throw new Response\b/.test(readFileSync(join(ROOT, f), "utf8")),
);
check(
  `no thrown Response in src${thrown.length ? ` (${thrown.join(", ")})` : ""}`,
  thrown.length === 0,
);
const packs = await computePacks();
const errKeys = new Set();
for (const f of sources)
  for (const m of readFileSync(join(ROOT, f), "utf8").matchAll(
    /new Error\((["'])(err_[a-z0-9_]+)\1\)/g,
  ))
    errKeys.add(m[2]);
const untranslated = [...errKeys].filter((k) => !packs.fr[k] || !packs.ar[k] || !packs.en[k]);
check(
  `${errKeys.size} server error keys translated${untranslated.length ? ` (missing: ${untranslated})` : ""}`,
  errKeys.size >= 10 && untranslated.length === 0,
);

done();
