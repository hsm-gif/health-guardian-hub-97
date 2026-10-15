// Design tokens (É8): the chosen track is the one in src/styles.css, and every
// text/background pair reaches WCAG AA (4.5:1) in light and dark themes.
import { readFileSync } from "node:fs";
import { loadTs, check, done } from "./load-ts.mjs";

const { parseOklch, contrastRatio, toHex, TEXT_PAIRS } = await loadTs("src/lib/color-contrast.ts");
const { TRACKS, CHOSEN_TRACK } = await loadTs("src/lib/design-tracks.ts");

check("parses oklch", parseOklch("oklch(0.5 0.1 200 / 10%)")?.alpha === 0.1);
check(
  "white on black is 21:1",
  Math.abs(contrastRatio(parseOklch("oklch(1 0 0)"), parseOklch("oklch(0 0 0)")) - 21) < 0.01,
);
check("hex conversion", toHex(parseOklch("oklch(1 0 0)")) === "#ffffff");

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const block = (selector) => {
  const i = css.indexOf(selector);
  const body = css.slice(i, css.indexOf("\n}\n", i));
  return Object.fromEntries(
    [...body.matchAll(/--([a-z0-9-]+):\s*(oklch\([^)]*\));/g)].map((m) => [m[1], m[2]]),
  );
};
const chosen = TRACKS.find((t) => t.id === CHOSEN_TRACK);
for (const [theme, selector] of [
  ["light", ":root {"],
  ["dark", ".dark {"],
]) {
  const fromCss = block(selector);
  const diff = Object.keys(chosen[theme]).filter((k) => fromCss[k] !== chosen[theme][k]);
  check(
    `${theme}: styles.css matches the chosen track${diff.length ? ` (écarts : ${diff.join(", ")})` : ""}`,
    diff.length === 0,
  );
  for (const [fg, bg] of TEXT_PAIRS) {
    const a = parseOklch(chosen[theme][fg] ?? "");
    const b = parseOklch(chosen[theme][bg] ?? "");
    const ratio = a && b ? contrastRatio(a, b) : 0;
    check(`${theme}: ${fg} sur ${bg} = ${ratio.toFixed(2)}:1 (AA 4.5)`, ratio >= 4.5);
  }
}

done();
