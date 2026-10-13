// Stripe webhook signature verification and blog HTML sanitization.
import { createHmac } from "node:crypto";
import { loadTs, check, done } from "./load-ts.mjs";

const { verifyStripeSignature } = await loadTs("src/lib/stripe-signature.server.ts");
const { sanitizeHtml } = await loadTs("src/lib/sanitize-html.ts", ["isomorphic-dompurify"]);
const chargily = await loadTs("src/lib/chargily.server.ts");
const { redactPII } = await loadTs("src/lib/pii-redact.ts");

const secret = "whsec_test";
const body = '{"type":"payment_intent.succeeded"}';
const now = 1_800_000_000;
const sign = (t, b = body) => createHmac("sha256", secret).update(`${t}.${b}`).digest("hex");

check("stripe: valid signature accepted", verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, now).valid);
check("stripe: any matching v1 accepted (secret rotation)", verifyStripeSignature(body, `t=${now},v1=deadbeef,v1=${sign(now)}`, secret, now).valid);
check("stripe: tampered body rejected", !verifyStripeSignature(body + " ", `t=${now},v1=${sign(now)}`, secret, now).valid);
check("stripe: replay older than 5 min rejected", !verifyStripeSignature(body, `t=${now - 301},v1=${sign(now - 301)}`, secret, now).valid);
check("stripe: missing header rejected", !verifyStripeSignature(body, null, secret, now).valid);
check("stripe: malformed header rejected", !verifyStripeSignature(body, "abc", secret, now).valid);

const html = sanitizeHtml(
  '<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)>' +
    '<a href="javascript:alert(1)">l</a><iframe src="https://www.youtube.com/embed/a"></iframe></p>',
);
check("sanitize: scripts, handlers and javascript: URLs removed", !/script|onerror|onclick|javascript:/i.test(html));
check("sanitize: allowed embeds kept", html.includes("https://www.youtube.com/embed/a"));

// Chargily: header `signature` = hex(HMAC-SHA256(rawBody, secret key))
const sk = "test_sk_abc";
const raw = '{"type":"checkout.paid","data":{"id":"01hj"}}';
const chSig = createHmac("sha256", sk).update(raw).digest("hex");
check("chargily: valid signature accepted", chargily.verifyChargilySignature(raw, chSig, sk));
check("chargily: uppercase hex accepted", chargily.verifyChargilySignature(raw, chSig.toUpperCase(), sk));
check("chargily: tampered body rejected", !chargily.verifyChargilySignature(raw + " ", chSig, sk));
check("chargily: wrong key rejected", !chargily.verifyChargilySignature(raw, chSig, "test_sk_other"));
check("chargily: missing signature rejected", !chargily.verifyChargilySignature(raw, null, sk));
check("chargily: paid -> captured", chargily.chargilyEventToStatus("checkout.paid") === "captured");
check("chargily: failed -> failed", chargily.chargilyEventToStatus("checkout.failed") === "failed");
check("chargily: unknown event ignored", chargily.chargilyEventToStatus("customer.created") === null);
check("chargily: test vs live base URL",
  chargily.chargilyBaseUrl("test") === "https://pay.chargily.net/test/api/v2" &&
  chargily.chargilyBaseUrl("live") === "https://pay.chargily.net/api/v2");

// createChargilyCheckout sends the documented request shape
let sent;
const fakeFetch = async (url, init) => {
  sent = { url, init };
  return new Response(JSON.stringify({ id: "co_1", checkout_url: "https://pay.chargily.dz/test/checkouts/co_1/pay", status: "pending" }), { status: 200 });
};
const co = await chargily.createChargilyCheckout(
  { secretKey: sk, mode: "test", amountDzd: 2500, paymentMethod: "cib", successUrl: "https://x.dz/ok", metadata: { transaction_id: "t1" } },
  fakeFetch,
);
const sentBody = JSON.parse(sent.init.body);
check("chargily: POST /checkouts with Bearer secret",
  sent.url === "https://pay.chargily.net/test/api/v2/checkouts" && sent.init.headers.Authorization === `Bearer ${sk}`);
check("chargily: amount in DZD, currency dzd, method cib",
  sentBody.amount === 2500 && sentBody.currency === "dzd" && sentBody.payment_method === "cib");
check("chargily: returns checkout_url", co.checkout_url.endsWith("/pay"));

// PII redaction before AI calls (loi 18-07 data minimisation)
const note = "Patient Karim Benali, tél 0661 23 45 67 / +213 5 55 12 34 56, mail k.benali@mail.dz, NIN 109870123456789012. Allergie pénicilline, 500 mg 3x/j depuis 2024-03-01.";
const red = redactPII(note, ["Karim Benali"]);
check("redact: phones removed", !/0661|555/.test(red) && red.includes("[téléphone]"));
check("redact: email removed", !red.includes("@") && red.includes("[email]"));
check("redact: NIN removed", !red.includes("109870123456789012"));
check("redact: known name removed", !/Karim|Benali/.test(red));
check("redact: clinical content kept", red.includes("500 mg") && red.includes("2024-03-01") && red.includes("pénicilline"));
console.log("  ->", red);

done();
