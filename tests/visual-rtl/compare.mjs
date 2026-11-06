import { readdir, mkdir, readFile, writeFile, rm, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(__dirname, "screenshots", "baseline");
const CURRENT = join(__dirname, "screenshots", "current");
const DIFF = join(__dirname, "screenshots", "diff");

const THRESHOLD = 0.1; // per-pixel color sensitivity
const MAX_DIFF_RATIO = 0.005; // 0.5% of pixels may change per page

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function loadPng(p) {
  return PNG.sync.read(await readFile(p));
}

async function main() {
  if (!(await exists(BASELINE))) {
    console.error(`No baseline dir at ${BASELINE}. Promote current/ first.`);
    process.exit(2);
  }
  await rm(DIFF, { recursive: true, force: true });
  await mkdir(DIFF, { recursive: true });

  const files = (await readdir(CURRENT)).filter((f) => f.endsWith(".png"));
  const regressions = [];

  for (const file of files) {
    const basePath = join(BASELINE, file);
    if (!(await exists(basePath))) {
      regressions.push(`${file}: no baseline (new page — promote to baseline)`);
      continue;
    }
    const a = await loadPng(basePath);
    const b = await loadPng(join(CURRENT, file));
    if (a.width !== b.width || a.height !== b.height) {
      regressions.push(`${file}: size changed ${a.width}x${a.height} -> ${b.width}x${b.height}`);
      continue;
    }
    const diff = new PNG({ width: a.width, height: a.height });
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
      threshold: THRESHOLD,
    });
    const ratio = changed / (a.width * a.height);
    if (ratio > MAX_DIFF_RATIO) {
      await writeFile(join(DIFF, file), PNG.sync.write(diff));
      regressions.push(
        `${file}: ${(ratio * 100).toFixed(3)}% pixels changed (> ${(MAX_DIFF_RATIO * 100).toFixed(2)}%)`,
      );
    } else {
      console.log(`ok  ${file}  (${(ratio * 100).toFixed(4)}%)`);
    }
  }

  if (regressions.length) {
    console.error("\nRTL visual regressions:");
    for (const r of regressions) console.error(" -", r);
    console.error(`\nDiff images written to ${DIFF}`);
    process.exit(1);
  }
  console.log("\nAll RTL snapshots match baseline.");
}

main();
