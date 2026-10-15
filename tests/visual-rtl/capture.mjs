import { chromium } from "playwright";
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PUBLIC_ROUTES } from "./routes.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "screenshots", "current");
const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const VIEWPORT = { width: 1280, height: 1800 };

async function run() {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || "/bin/chromium",
  });
  const context = await browser.newContext({ viewport: VIEWPORT, locale: "ar" });
  const page = await context.newPage();

  // Seed localStorage so the app boots in RTL immediately.
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.setItem("lang", "ar"));

  const failures = [];
  for (const route of PUBLIC_ROUTES) {
    const url = `${BASE_URL}${route.path}`;
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      // Hydrated in Arabic, then let animations settle.
      await page.waitForFunction(() => document.documentElement.dataset.i18nReady === "ar", null, {
        timeout: 30000,
      });
      await page.waitForTimeout(400);

      const dir = await page.evaluate(() => document.documentElement.dir);
      if (dir !== "rtl") {
        failures.push(`${route.name}: expected dir=rtl, got dir=${dir}`);
      }

      await page.screenshot({ path: join(OUT_DIR, `${route.name}.png`) });
      console.log(`captured ${route.name} (${route.path}) dir=${dir}`);
    } catch (err) {
      failures.push(`${route.name} (${route.path}): ${err.message}`);
    }
  }

  await browser.close();

  if (failures.length) {
    console.error("\nCapture problems:");
    for (const f of failures) console.error(" -", f);
    process.exit(1);
  }
}

run();
