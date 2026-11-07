// Accessible names (P6.3, WCAG 4.1.2): every select trigger and every
// icon-only button carries a name a screen reader can announce. Static check
// of the JSX; the browser audit (A11Y=1 npm run test:e2e) covers the rest.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { check, done, ROOT } from "./load-ts.mjs";

const files = [];
const walk = (d) => {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) {
      if (!p.endsWith(`${sep}ui`)) walk(p);
    } else if (p.endsWith(".tsx")) files.push(p);
  }
};
walk(join(ROOT, "src"));

const NAMED = /aria-label|aria-labelledby|title=/;
const unnamedSelects = [];
const unnamedIconButtons = [];
const unnamedSwitches = [];
for (const f of files) {
  const s = readFileSync(f, "utf8");
  const where = (i) =>
    `${relative(ROOT, f).replace(/\\/g, "/")}:${s.slice(0, i).split("\n").length}`;
  for (const m of s.matchAll(/<SelectTrigger\b([^>]*?)>/gs)) {
    if (!NAMED.test(m[1]) && !/\bid=/.test(m[1])) unnamedSelects.push(where(m.index));
  }
  for (const m of s.matchAll(/<Button\b([^>]*?)>/gs)) {
    if (!/size="icon"/.test(m[1]) || NAMED.test(m[1])) continue;
    const close = s.indexOf("</Button>", m.index);
    const body = close > 0 ? s.slice(m.index + m[0].length, close) : "";
    // A text child, a translated string, a screen-reader text or a named link.
    const text = body.replace(/<[^>]*>/g, " ").replace(/\{[^}]*\}/g, "");
    if (/\bt\(|sr-only|aria-label/.test(body) || /[A-Za-zÀ-ÿ؀-ۿ]{2,}/.test(text)) continue;
    unnamedIconButtons.push(where(m.index));
  }
  // Any size: a button or link whose only content is icons (<Icon ... />).
  const OPEN = /<(Button|Link|a|button)\b((?:[^>"{]|"[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\})*?)>/g;
  const ICONS_ONLY = /^\s*(<[A-Z]\w*(?:[^>"{]|"[^"]*"|\{[^{}]*\})*\/>\s*)+$/;
  for (const m of s.matchAll(OPEN)) {
    if (NAMED.test(m[2]) || m[0].endsWith("/>")) continue;
    const close = s.indexOf(`</${m[1]}>`, m.index);
    if (close < 0) continue;
    const body = s.slice(m.index + m[0].length, close);
    // The wordmark renders the brand name as text.
    if (ICONS_ONLY.test(body) && !/<Wordmark\b/.test(body)) unnamedIconButtons.push(where(m.index));
  }
  for (const m of s.matchAll(/<Switch\b((?:[^>"{]|"[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\})*?)\/?>/g)) {
    if (!NAMED.test(m[1]) && !/\bid=/.test(m[1])) unnamedSwitches.push(where(m.index));
  }
}
check(
  `every Switch has a name${unnamedSwitches.length ? ` (sans nom : ${unnamedSwitches.join(", ")})` : ""}`,
  unnamedSwitches.length === 0,
);
check(
  `every SelectTrigger has a name${unnamedSelects.length ? ` (sans nom : ${unnamedSelects.join(", ")})` : ""}`,
  unnamedSelects.length === 0,
);
check(
  `every icon button has a name${unnamedIconButtons.length ? ` (sans nom : ${unnamedIconButtons.join(", ")})` : ""}`,
  unnamedIconButtons.length === 0,
);
done();
