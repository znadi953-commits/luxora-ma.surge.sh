import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

/* Clean-browser gate: the assertions observe the rendered control plane and actual network calls. */

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const errors = [];
let passed = 0;
let failed = 0;
const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) { passed += 1; console.log(`ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { failed += 1; failures.push(`${name}${detail ? ` — ${detail}` : ""}`); console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};
const watch = (page) => {
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
  page.on("response", (response) => {
    if (response.url().startsWith(BASE) && response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
  });
};
const waitForChecks = (page) => page.waitForFunction(() => document.querySelectorAll('.zsy-check[data-ok="true"]').length === 9, null, { timeout: 30000 });

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
check("desktop starts with no cookies", (await context.cookies()).length === 0);
const page = await context.newPage();
watch(page);
await page.goto(`${BASE}/system`, { waitUntil: "domcontentloaded", timeout: 60000 });
await waitForChecks(page);
check("clean browser opens the console", (await page.locator("h1").textContent())?.replace(/\s+/g, " ").trim() === "Le système entier, sans théâtre d’agents.");
check("all nine checks ran green in the browser", await page.locator('.zsy-check[data-ok="true"]').count() === 9);
check("all twelve repository-backed capabilities render", await page.locator(".zsy-card").count() === 12);
check("each capability states its limit", await page.locator(".zsy-card .zsy-limit").count() === 12);
check("each capability exposes source paths", await page.locator(".zsy-card .zsy-sources").count() === 12);
const runBefore = await page.locator(".zsy-run-summary code").textContent();
check("the executed run ID is visible", /^sys_[0-9a-f-]{36}$/.test(runBefore || ""), runBefore || "missing");
await page.locator(".zsy-button").click();
await page.waitForFunction((previous) => {
  const value = document.querySelector(".zsy-run-summary code")?.textContent;
  return Boolean(value && value !== previous && !document.querySelector(".zsy-button")?.disabled);
}, runBefore, { timeout: 30000 });
const runAfter = await page.locator(".zsy-run-summary code").textContent();
check("Run again performs a new execution", runAfter !== runBefore, `${runBefore} → ${runAfter}`);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "/tmp/agentic-system-fr.png", fullPage: true, caret: "initial" });

await page.locator('.lang-switch button[lang="en"]:visible').first().click();
await page.waitForFunction(() => document.querySelector("main")?.getAttribute("lang") === "en");
await waitForChecks(page);
check("language switch re-renders English server copy", (await page.locator("h1").textContent())?.replace(/\s+/g, " ").trim() === "The whole system, without agent theatre.");
await page.locator('.lang-switch button[lang="ar"]:visible').first().click();
await page.waitForFunction(() => document.querySelector("main")?.getAttribute("lang") === "ar" && document.querySelector("main")?.getAttribute("dir") === "rtl");
await waitForChecks(page);
check("Arabic re-renders localized RTL content", (await page.locator("h1").textContent())?.includes("النظام كامل"));
check("Arabic still executes all checks", await page.locator('.zsy-check[data-ok="true"]').count() === 9);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "/tmp/agentic-system-ar.png", fullPage: true, caret: "initial" });
await context.close();

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "fr-FR" });
const mobilePage = await mobile.newPage();
watch(mobilePage);
await mobilePage.goto(`${BASE}/system`, { waitUntil: "domcontentloaded", timeout: 60000 });
await waitForChecks(mobilePage);
check("mobile executes the real check path", await mobilePage.locator('.zsy-check[data-ok="true"]').count() === 9);
const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("mobile has no horizontal overflow", overflow <= 1, `${overflow}px`);
await mobilePage.locator(".zsy-button").scrollIntoViewIfNeeded();
check("mobile run control remains reachable", await mobilePage.locator(".zsy-button").isVisible());
await mobilePage.evaluate(() => window.scrollTo(0, 0));
await mobilePage.screenshot({ path: "/tmp/agentic-system-mobile.png", fullPage: true, caret: "initial" });
await mobile.close();
await browser.close();

check("no browser, console or same-origin HTTP errors", errors.length === 0, errors.slice(0, 4).join(" | "));
const summary = { base: BASE, passed, failed, failures, errors, runs: [runBefore, runAfter] };
await writeFile("/tmp/agentic-system-browser-summary.json", JSON.stringify(summary, null, 2));
console.log("\n" + JSON.stringify(summary, null, 2));
if (failed) process.exit(1);
