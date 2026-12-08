// Usage: node scripts/qa/shoot.mjs <outDir> <width> <path...>
// Set QA_STATE=<file> to reuse a saved Playwright storage state (signed-in session).
// Captures full-page screenshots of local routes for visual QA.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const [outDir, width, ...paths] = process.argv.slice(2);
const base = process.env.QA_BASE ?? "http://localhost:3000";
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...(process.env.QA_STATE ? { storageState: process.env.QA_STATE } : {}),  reducedMotion: "reduce", viewport: { width: Number(width), height: Number(width) < 600 ? 844 : 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
for (const p of paths) {
  const res = await page.goto(base + p, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForTimeout(400);
  const file = path.join(outDir, `${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}_${width}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(res?.status(), p, "→", file);
}
if (errors.length) console.log("ERRORS:\n" + [...new Set(errors)].join("\n"));
await browser.close();
