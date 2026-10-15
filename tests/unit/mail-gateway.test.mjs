// Mail gateway mail/v1 (É9): contract coverage, search operators, the JMAP
// service on an in-memory server, the HTTP router, addresses, and the module
// registry (off by default, roles).
import { readFileSync } from "node:fs";
import { loadTs, check, done } from "./load-ts.mjs";
import { fakeJmap } from "./fake-jmap.mjs";

const contract = await loadTs("src/modules/mail/contract/types.ts");
const search = await loadTs("src/modules/mail/gateway/search.ts");
const { JmapClient, MailGatewayError } = await loadTs("src/modules/mail/gateway/jmap.ts");
const { MailService, withSignature } = await loadTs("src/modules/mail/gateway/service.ts");
const router = await loadTs("src/modules/mail/gateway/router.ts", ["zod"]);
const accounts = await loadTs("src/modules/mail/gateway/accounts.ts");
const registry = await loadTs("src/modules/registry.ts", ["lucide-react"]);
const nav = await loadTs("src/lib/navigation.ts", ["lucide-react"]);

// ---------- Contract ----------
const openapi = JSON.parse(
  readFileSync(
    new URL("../../src/modules/mail/contract/mail-v1.openapi.json", import.meta.url),
    "utf8",
  ),
);
const documented = Object.entries(openapi.paths)
  .flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`))
  .sort();
check(
  "contract: OpenAPI and TypeScript list the same operations",
  documented.join() === [...contract.MAIL_OPERATIONS].sort().join(),
);
check(
  "contract: every operation has a handler",
  contract.MAIL_OPERATIONS.every((op) => typeof router.ROUTES[op] === "function"),
);
check(
  "contract: no operation takes a mailbox owner or account id",
  !JSON.stringify(openapi.paths).match(/"name":\s*"(account|accountId|user|userId|owner)"/),
);

// ---------- Search ----------
const f = search.parseSearch('de:karim objet:"bilan sanguin" pj:oui avant:2026-10-01 tension');
check(
  "search: operators and free text",
  f.operator === "AND" &&
    JSON.stringify(f.conditions) ===
      JSON.stringify([
        { from: "karim" },
        { subject: "bilan sanguin" },
        { hasAttachment: true },
        { before: "2026-10-01T00:00:00Z" },
        { text: "tension" },
      ]),
);
check(
  "search: English and Arabic aliases",
  JSON.stringify(search.parseSearch("from:a to:b is:unread is:starred")) ===
    JSON.stringify({
      operator: "AND",
      conditions: [{ from: "a" }, { to: "b" }, { notKeyword: "$seen" }, { hasKeyword: "$flagged" }],
    }) && JSON.stringify(search.parseSearch("من:كريم")) === JSON.stringify({ from: "كريم" }),
);
check(
  "search: invalid date kept as text, empty query is no filter",
  JSON.stringify(search.parseSearch("avant:hier")) === JSON.stringify({ text: "avant:hier" }) &&
    search.parseSearch("  ") === null,
);
check(
  "search: always inside the mailbox",
  JSON.stringify(search.mailboxFilter("mb", "x")) ===
    JSON.stringify({ operator: "AND", conditions: [{ inMailbox: "mb" }, { text: "x" }] }),
);

// ---------- Service on a JMAP server ----------
const server = fakeJmap();
const s = server.state;
const me = { name: "Karim Haddad", email: "karim.haddad@medilink.local" };
const lab = { name: "Labo Ibn Sina", email: "labo@medilink.local" };
const first = s.add({
  mailboxIds: { "mb-in": true },
  from: [lab],
  to: [me],
  subject: "Résultats Benali",
  text: "Bilan sanguin en pièce jointe",
  hasAttachment: true,
});
s.add({
  threadId: first.threadId,
  mailboxIds: { "mb-in": true },
  from: [lab],
  to: [me],
  subject: "Re: Résultats Benali",
  text: "Complément",
  keywords: { $seen: true },
});
s.add({
  mailboxIds: { "mb-in": true },
  from: [{ name: null, email: "x@ext.com" }],
  to: [me],
  subject: "Congrès",
  text: "Invitation",
  html: '<p>Invitation <img src="https://t.ext/p.gif"></p>',
});

const jmap = new JmapClient(
  { baseUrl: "http://127.0.0.1:8088", username: `${me.email}%master`, password: "secret" },
  server.fetch,
);
const svc = new MailService(jmap);
const boxes = await svc.mailboxes();
check(
  "mailboxes: standard roles first, then custom ones",
  boxes.map((b) => b.role ?? b.name).join() === "inbox,sent,drafts,trash,junk,archive,Labo",
);
check("mailboxes: counts", boxes[0].total === 3 && boxes[0].unread === 2);
const auth = s.requests[0].headers.Authorization;
check(
  "jmap: master-user login of the account's mailbox",
  auth === `Basic ${Buffer.from(`${me.email}%master:secret`).toString("base64")}`,
);
check(
  "jmap: server URLs kept on the configured host",
  s.requests.slice(1).every((r) => r.url.startsWith("http://127.0.0.1:8088/")),
);

const page = await svc.threads("mb-in", null, 0, 30);
check(
  "threads: one line per conversation, newest first, with size",
  page.total === 2 && page.items[0].subject === "Congrès" && page.items[1].count === 2,
);
const found = await svc.threads("mb-in", "de:labo pj:oui", 0, 30);
check(
  "threads: search operators reach the server",
  found.items.length === 1 && found.items[0].threadId === first.threadId,
);

const thread = await svc.thread(first.threadId);
check(
  "thread: messages oldest first, bodies and flags",
  thread.messages.length === 2 &&
    thread.messages[0].text === "Bilan sanguin en pièce jointe" &&
    thread.messages[0].unread &&
    !thread.messages[1].unread,
);

await svc.update(first.id, { unread: false, flagged: true });
check(
  "update: read and starred",
  s.emails.find((e) => e.id === first.id).keywords.$seen &&
    s.emails.find((e) => e.id === first.id).keywords.$flagged,
);
await svc.update(first.id, { moveTo: "archive" });
check(
  "update: move to archive",
  JSON.stringify(s.emails.find((e) => e.id === first.id).mailboxIds) === '{"mb-arch":true}',
);
await svc.remove(first.id);
check(
  "delete: first to the trash",
  s.emails.find((e) => e.id === first.id).mailboxIds["mb-trash"] === true,
);
await svc.remove(first.id);
check("delete: from the trash, for good", !s.emails.some((e) => e.id === first.id));

await svc.setSignature("Dr Karim Haddad\nCardiologue");
const sentId = await svc.send(
  {
    to: ["labo@medilink.local"],
    subject: "Re: Résultats",
    text: "Merci",
    inReplyTo: s.emails[0].id,
  },
  me,
);
const sent = s.emails.find((e) => e.id === sentId);
check(
  "send: in Sent, not a draft, submitted once",
  sent.mailboxIds["mb-sent"] &&
    !sent.mailboxIds["mb-drafts"] &&
    !sent.keywords.$draft &&
    s.submissions.length === 1,
);
check(
  "send: signature appended, threading headers set",
  sent.text === "Merci\n\n-- \nDr Karim Haddad\nCardiologue" &&
    sent.inReplyTo?.[0] === s.emails[0].messageId[0],
);
const draftId = await svc.send({ to: [], subject: "Brouillon", text: "à finir", draft: true }, me);
check(
  "draft: saved in Drafts, not submitted",
  s.emails.find((e) => e.id === draftId).mailboxIds["mb-drafts"] && s.submissions.length === 1,
);
let err = null;
try {
  await svc.send({ to: [], subject: "x", text: "y" }, me);
} catch (e) {
  err = e;
}
check(
  "send: no recipient refused",
  err instanceof MailGatewayError && err.key === "mail_err_recipients",
);
check(
  "quota: from the server",
  JSON.stringify(await svc.quota(99)) === '{"used":1234,"limit":5000}',
);
const noQuota = new MailService(
  new JmapClient(
    { baseUrl: "http://h", username: "u", password: "p" },
    fakeJmap({ quota: false }).fetch,
  ),
);
check(
  "quota: account's limit when the server has no quota extension",
  JSON.stringify(await noQuota.quota(99)) === '{"used":0,"limit":99}',
);
check(
  "signature: separator added once",
  withSignature("a  \n", "sig") === "a\n\n-- \nsig" && withSignature("a", " ") === "a",
);

// ---------- Router ----------
const row = { address: me.email, display_name: me.name, quota_bytes: 1000 };
const ctx = (account = row) => ({ account, service: () => svc, provision: async () => row });
const call = (method, path, body, account) =>
  router.dispatch(
    new Request(`http://x/api/mail/v1/${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }),
    path.split("?")[0],
    ctx(account),
  );
let r = await call("GET", "account", undefined, null);
check(
  "router: no mailbox yet -> 404 mail_err_no_account",
  r.status === 404 && (await r.json()).error === "mail_err_no_account",
);
r = await call("POST", "account", undefined, null);
check(
  "router: provisioning returns the account",
  r.status === 201 && (await r.json()).address === me.email,
);
r = await call("POST", "account");
check("router: second mailbox refused", r.status === 409);
r = await call("GET", "mailboxes");
check("router: mailboxes", r.status === 200 && (await r.json()).length === 7);
r = await call("GET", "threads?mailbox=mb-in&q=congr%C3%A8s");
check(
  "router: threads with search",
  r.status === 200 && (await r.json()).items[0].subject === "Congrès",
);
r = await call("PATCH", `messages/${sentId}`, { unread: true, owner: "someone" });
check(
  "router: unknown fields refused",
  r.status === 400 && (await r.json()).error === "mail_err_invalid",
);
r = await call("POST", "messages", { to: ["not-an-address"], subject: "x", text: "y" });
check("router: invalid recipient refused", r.status === 400);
r = await call("POST", "messages", "{not json");
check("router: invalid JSON refused", r.status === 400);
r = await router.dispatch(
  new Request("http://x/api/mail/v1/messages", {
    method: "POST",
    body: JSON.stringify({ to: ["someone@gmail.com"], subject: "x", text: "y" }),
  }),
  "messages",
  { ...ctx(), canSendTo: (e) => e.endsWith("@medilink.local") },
);
check(
  "router: outside the domain refused while external mail is off",
  r.status === 400 && (await r.json()).error === "mail_err_external_disabled",
);
r = await call("GET", "messages/unknown");
check(
  "router: unknown message -> 404",
  r.status === 404 && (await r.json()).error === "mail_err_not_found",
);
r = await call("GET", "nowhere");
check("router: unknown route -> 404", r.status === 404);
const big = new Request("http://x/api/mail/v1/blobs?name=a.pdf", {
  method: "POST",
  headers: { "content-length": String(26 * 1024 * 1024) },
  body: "x",
});
r = await router.dispatch(big, "blobs", ctx());
check("router: attachments above 25 MB refused", r.status === 413);
const up = await router.dispatch(
  new Request("http://x/api/mail/v1/blobs?name=ordonnance.pdf", {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: new Uint8Array([1, 2, 3]),
  }),
  "blobs",
  ctx(),
);
const blob = await up.json();
check("router: upload", up.status === 201 && blob.size === 3 && blob.name === "ordonnance.pdf");
const dl = await router.dispatch(
  new Request(
    `http://x/api/mail/v1/blobs/${blob.blobId}?name=${encodeURIComponent("<b>.html")}&type=text/html`,
  ),
  `blobs/${blob.blobId}`,
  ctx(),
);
check(
  "router: downloads never rendered by the portal",
  dl.headers.get("content-type") === "application/octet-stream" &&
    dl.headers.get("content-disposition").startsWith("attachment;") &&
    dl.headers.get("x-content-type-options") === "nosniff",
);

// ---------- Addresses ----------
check(
  "address: from the name, accents removed, title dropped",
  accounts.localPartFor("Dr. Amine Ben Saïd") === "amine.ben.said",
);
check("address: Arabic-only name falls back", accounts.localPartFor("كريم حداد") === "pro");
check(
  "address: first free one",
  accounts.mailAddressFor(
    "Karim Haddad",
    "medilink.local",
    new Set(["karim.haddad@medilink.local", "karim.haddad2@medilink.local"]),
  ) === "karim.haddad3@medilink.local",
);
const sql = readFileSync(
  new URL("../../supabase/migrations/20261016150000_mail_accounts.sql", import.meta.url),
  "utf8",
);
const pattern = new RegExp(sql.match(/address ~ '([^']+)'/)[1]);
check(
  "address: accepted by the table constraint",
  ["amine.ben.said@medilink.local", "pro2@medilink.dz"].every((a) => pattern.test(a)),
);
let body = null;
await accounts.createServerMailbox(
  { baseUrl: "http://m", user: "admin", secret: "s" },
  { address: "a@medilink.local", displayName: "A", quotaBytes: 5 },
  async (url, init) => ((body = { url, ...JSON.parse(init.body) }), Response.json({ data: 1 })),
);
check(
  "provision: individual principal with quota and random secret",
  body.url === "http://m/api/principal" &&
    body.type === "individual" &&
    body.quota === 5 &&
    body.secrets[0].length === 64,
);

// ---------- Registry ----------
const mail = registry.MODULES.find((m) => m.id === "mail");
check("registry: mail off without its flag", registry.enabledModules(["doctor"], {}).length === 0);
check(
  "registry: on for professionals only",
  registry.enabledModules(["doctor"], { VITE_MODULE_MAIL: "on" })[0] === mail &&
    registry.enabledModules(["patient"], { VITE_MODULE_MAIL: "on" }).length === 0 &&
    registry.enabledModules(["supplier"], { VITE_MODULE_MAIL: "on" }).length === 0,
);
const okState = {
  mustChangePassword: false,
  verificationStatus: "verified",
  accountStatus: "active",
  mfaState: "ok",
};
check(
  "navigation: /mail closed while the module is off",
  nav.resolveRedirect("/mail", ["doctor"], okState, {}) !== null,
);
check(
  "navigation: /mail open to a verified pharmacist when on",
  nav.resolveRedirect("/mail", ["pharmacist"], okState, { VITE_MODULE_MAIL: "on" }) === null,
);
check(
  "navigation: not before verification",
  nav.resolveRedirect(
    "/mail",
    ["pharmacist"],
    { ...okState, verificationStatus: "pending" },
    { VITE_MODULE_MAIL: "on" },
  ) !== null,
);
check(
  "navigation: menu entry only when on",
  !JSON.stringify(nav.getNavSections(["doctor"], {})).includes('"/mail"') &&
    JSON.stringify(nav.getNavSections(["doctor"], { VITE_MODULE_MAIL: "on" })).includes('"/mail"'),
);
const core = [
  "src/lib/navigation.ts",
  "src/components/layout/AppShell.tsx",
  "src/routes/_authenticated.tsx",
].map((p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8"));
check(
  "isolation: the core never imports the mail module",
  core.every((src) => !src.includes("modules/mail")),
);

done();
