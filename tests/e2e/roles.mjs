// Role walk-through (É7, Playwright) on a LOCAL Supabase with the seeded
// test accounts. For each role: the app opens on the role's home page, every
// entry of its menu opens without error or dead end, and pages reserved to
// other roles redirect away. The patient also signs in through the form.
//
//   npm run db:start && npm run db:seed      # Docker; local base only
//   npm run dev:local                        # app on http://localhost:8080
//   npm run test:e2e                         # A11Y=1 also runs axe on each page
//   (E2E_PATHS=/a,/b limits the walk to these menu entries)
//
// Second factor: the script removes the test account's TOTP factors (local
// admin API), enrols a new one and answers with a computed code, so the
// browser receives an aal2 session. Refuses to run against a non-local base.
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { loadTs } from "../unit/load-ts.mjs";
import { totp } from "./totp.mjs";

const require = createRequire(import.meta.url);
const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const PASSWORD = "Medilink-Test-2026!";
export const ACCOUNTS = [
  "admin@medilink.test",
  "docteur@medilink.test",
  "secretaire@medilink.test",
  "patient@medilink.test",
  "labo@medilink.test",
  "biologiste@medilink.test",
  "infirmiere@medilink.test",
  "pharmacien@medilink.test",
];
// E2E_ACCOUNTS=docteur,secretaire limits the run, e.g. to keep the TOTP
// factors of accounts enrolled by hand on a phone.
const only = (process.env.E2E_ACCOUNTS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const selected = only.length
  ? ACCOUNTS.filter((a) => only.some((o) => a === o || a.startsWith(`${o}@`)))
  : ACCOUNTS;

function localEnv() {
  const env = {
    url: process.env.SUPABASE_URL,
    anon: process.env.SUPABASE_ANON_KEY,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
  if (!env.url || !env.anon || !env.service) {
    const out = execSync("npx --yes supabase status -o env", { encoding: "utf8" });
    const get = (k) => out.match(new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m"))?.[1];
    env.url ??= get("API_URL");
    env.anon ??= get("ANON_KEY") ?? get("PUBLISHABLE_KEY");
    env.service ??= get("SERVICE_ROLE_KEY") ?? get("SECRET_KEY");
  }
  if (!env.url || !env.anon || !env.service) {
    throw new Error(
      "Supabase local introuvable : lancer `npm run db:start` puis `npm run db:seed`.",
    );
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(env.url)) {
    throw new Error(`Refus : ${env.url} n'est pas une base locale.`);
  }
  return env;
}

const { getNavSections, getRoleHome, isProRole, resolveRedirect, matchesPath } = await loadTs(
  "src/lib/navigation.ts",
  ["lucide-react"],
);
const env = localEnv();
const admin = createClient(env.url, env.service, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const storageKey = `sb-${new URL(env.url).hostname.split(".")[0]}-auth-token`;

/** Signs in through the API; professionals get an aal2 session (TOTP). */
async function sessionFor(email) {
  const sb = createClient(env.url, env.anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email} : ${error.message} (base non initialisée ?)`);
  const userId = data.user.id;
  const { data: rows } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const roles = (rows ?? []).map((r) => r.role);
  if (isProRole(roles)) {
    const { data: f } = await admin.auth.admin.mfa.listFactors({ userId });
    for (const factor of f?.factors ?? []) {
      await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
    }
    const { data: enrolled, error: e1 } = await sb.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `e2e-${Date.now()}`,
    });
    if (e1) throw new Error(`${email} enrôlement TOTP : ${e1.message}`);
    // A code computed at the very end of its 30 s window may be refused:
    // the second attempt waits for the next window.
    let e2 = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 30_000 - (Date.now() % 30_000) + 1000));
      ({ error: e2 } = await sb.auth.mfa.challengeAndVerify({
        factorId: enrolled.id,
        code: totp(enrolled.totp.secret),
      }));
      if (!e2) break;
    }
    if (e2) throw new Error(`${email} vérification TOTP : ${e2.message}`);
  }
  const { data: s } = await sb.auth.getSession();
  return { roles, session: s.session };
}

const okState = {
  primaryRole: null,
  mustChangePassword: false,
  verificationStatus: "verified",
  accountStatus: "active",
  mfaState: "ok",
};
const hrefOf = (item) =>
  item.search ? `${item.to}?${new URLSearchParams(item.search).toString()}` : item.to;

let axeSource = null;
if (process.env.A11Y) {
  axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
}

const failures = [];
const fail = (who, msg) => {
  failures.push(`${who} : ${msg}`);
  console.log(`  ÉCHEC ${msg}`);
};

async function visit(page, href, errors) {
  errors.length = 0;
  // A late client-side navigation of the previous page may interrupt this one
  // (the browser then stays on the old URL): try again once. A redirect of the
  // page itself interrupts both attempts, and its final URL is what counts.
  for (let attempt = 0; attempt < 2; attempt++) {
    const ok = await page.goto(`${BASE_URL}${href}`, { waitUntil: "load", timeout: 30000 }).then(
      () => true,
      (e) => {
        if (!/interrupted|ERR_ABORTED/i.test(e.message)) throw e;
        return false;
      },
    );
    if (ok) break;
    await page.waitForLoadState("load").catch(() => {});
  }
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page
    .waitForFunction(() => !!document.documentElement.dataset.i18nReady, null, { timeout: 15000 })
    .catch(() => {});
  // Error and not-found screens only (PageStates, __root): shown once the
  // failed request has returned, i.e. by now. Waiting the default 30 s for an
  // element a healthy page never has made each visit 30 s longer.
  const state = await page
    .locator("[data-page-state]")
    .first()
    .getAttribute("data-page-state", { timeout: 1500 })
    .catch(() => null);
  const path = new URL(page.url()).pathname;
  return { path, state, errors: [...errors] };
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
// Roles of every test account (read with the local service key, no sign-in,
// so the filtered-out accounts keep their second factor): the home pages of
// all roles are checked as forbidden, even when E2E_ACCOUNTS limits the run.
const { data: listed, error: listErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
if (listErr) throw new Error(`comptes de test : ${listErr.message}`);
const rolesOf = async (email) => {
  const user = listed.users.find((u) => u.email === email);
  if (!user) throw new Error(`${email} absent (lancer npm run db:seed)`);
  const { data: rows } = await admin.from("user_roles").select("role").eq("user_id", user.id);
  return (rows ?? []).map((r) => r.role);
};
const homes = new Set();
for (const email of ACCOUNTS) homes.add(getRoleHome(await rolesOf(email)));

for (const email of selected) {
  // Signed in just before its turn: a session opened at start-up would expire
  // (one hour) before the last accounts are walked through.
  const { roles, session } = await sessionFor(email);
  console.log(`\n# ${email} (${roles.join(", ") || "aucun rôle"})`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(
    ([key, value]) => {
      // Also runs in frames: the sandboxed document previews (letterheads,
      // prescriptions) have no storage, and must not raise an error here.
      if (window !== window.top) return;
      if (!sessionStorage.getItem("e2e-seeded")) {
        localStorage.setItem(key, value);
        localStorage.setItem("lang", "fr");
        sessionStorage.setItem("e2e-seeded", "1");
      }
    },
    [storageKey, JSON.stringify(session)],
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Home page of the role.
  const home = getRoleHome(roles);
  const first = await visit(page, "/dashboard", errors);
  const expectedFirst = resolveRedirect("/dashboard", roles, okState) ?? "/dashboard";
  if (!matchesPath(first.path, expectedFirst.split("?")[0]))
    fail(email, `/dashboard mène à ${first.path}, attendu ${expectedFirst}`);
  else console.log(`  ok accueil ${first.path} (accueil du rôle : ${home})`);

  // 2. Every menu entry opens, without error or redirect.
  // E2E_PATHS=/appointments,/clinic/queue limits the walk to these menu entries.
  const paths = (process.env.E2E_PATHS ?? "").split(",").filter(Boolean);
  const items = getNavSections(roles)
    .flatMap((s) => s.items)
    .filter((i) => !paths.length || paths.includes(i.to));
  const seen = new Set();
  for (const item of items) {
    const href = hrefOf(item);
    if (seen.has(href)) continue;
    seen.add(href);
    const r = await visit(page, href, errors);
    if (r.state) fail(email, `${href} affiche l'état « ${r.state} »`);
    else if (!matchesPath(r.path, item.to)) fail(email, `${href} redirige vers ${r.path}`);
    else if (r.errors.length) fail(email, `${href} : erreur JavaScript ${r.errors[0]}`);
    else console.log(`  ok ${href}`);
    if (axeSource && !r.state) {
      await page.addScriptTag({ content: axeSource });
      const res = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
        }),
      );
      for (const v of res.violations) {
        fail(email, `${href} accessibilité ${v.id} (${v.nodes.length})`);
        // Where: selector and start of the element, to find it in the code.
        for (const n of v.nodes.slice(0, Number(process.env.SHOW ?? 3))) {
          const html = n.html.replace(/\s+/g, " ").slice(0, 140);
          console.log(`      ${n.target.join(" ")}  ${html}`);
        }
      }
    }
  }

  // 3. Other roles' home pages: redirected away when the guard forbids them.
  for (const other of homes) {
    // The role's own home is never "another role's page" (also when E2E_PATHS skips it).
    if (other === home || seen.has(other) || resolveRedirect(other, roles, okState) === null)
      continue;
    const r = await visit(page, other, errors);
    if (matchesPath(r.path, other))
      fail(email, `${other} reste accessible (réservé à un autre rôle)`);
    else console.log(`  ok ${other} refusé → ${r.path}`);
  }
  await context.close();
}

// 4. The sign-in form itself (patient: no second factor).
{
  console.log("\n# connexion par le formulaire (patient)");
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/login`);
  // Hydrated first: a click before React takes over submits the HTML form
  // natively and stays on /login (seen on a cold CI runner).
  await page.waitForFunction(() => !!document.documentElement.dataset.i18nReady, null, {
    timeout: 30000,
  });
  await page.fill("#email", "patient@medilink.test");
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page
    .waitForURL((u) => u.pathname.startsWith("/patient"), { timeout: 30000 })
    .then(
      () => console.log("  ok connexion → /patient"),
      () => fail("patient", `après connexion : ${new URL(page.url()).pathname}`),
    );
  await context.close();
}

await browser.close();
console.log(failures.length ? `\n${failures.length} échec(s)` : "\nTous les parcours passent.");
process.exit(failures.length ? 1 : 0);
