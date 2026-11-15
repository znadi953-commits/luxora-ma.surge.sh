import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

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
  page.on("response", (response) => { if (response.url().startsWith(BASE) && response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`); });
};
const status = (page, value) => page.waitForSelector(`.zco-status[data-status="${value}"]`, { timeout: 30000 });

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
check("desktop starts without cookies", (await context.cookies()).length === 0);
const page = await context.newPage();
watch(page);
await page.goto(`${BASE}/ceo`, { waitUntil: "domcontentloaded", timeout: 60000 });
check("French CEO console renders", (await page.locator("h1").textContent())?.replace(/\s+/g, " ").trim() === "Un CEO. Cinq départements. De vrais outils.");
check("five departments render", await page.locator(".zco-department").count() === 5);
check("42 real tool rows render", await page.locator(".zco-tools li").count() === 42);
check("01–42 numbering is computed", (await page.locator(".zco-number").first().textContent()) === "01" && (await page.locator(".zco-number").last().textContent()) === "42");
check("all call counters start at zero", (await page.locator(".zco-call-count").allTextContents()).every((value) => value.trim() === "0"));

await page.locator(".zco-goal textarea").fill("Convert a DOC file to DOCX");
await page.locator(".zco-controls select").selectOption("make");
await page.locator(".zco-dry input").check();
await page.locator("button.zco-run").click();
await status(page, "interrupted");
check("manual dry run reaches real approval", await page.locator(".zco-approval").isVisible());
check("MAKE and manual routing are visible", (await page.locator(".zco-run-meta").textContent())?.includes("MAKE") && (await page.locator(".zco-run-meta").textContent())?.includes("manuel"));
const thread = await page.locator(".zco-run-meta code").textContent();
check("checkpoint ID is visible", /^[0-9a-f-]{36}$/.test(thread || ""), thread || "missing");
check("dry run executes real deterministic conversion discovery", await page.locator(".zco-nodes li").count() > 5 && await page.locator(".zco-calls li").count() === 1 && (await page.locator(".zco-calls").textContent())?.includes("conversion_routes.run"));
check("the real call increments the tool counter", (await page.locator(".zco-tools li").filter({ hasText: "conversion_routes" }).locator(".zco-call-count").textContent()) === "1");

await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector(".zco-restored", { timeout: 30000 });
await status(page, "interrupted");
check("reload restores the same parked checkpoint", (await page.locator(".zco-run-meta code").textContent()) === thread && await page.locator(".zco-approval").isVisible());
check("reload recomputes the same real call count", (await page.locator(".zco-tools li").filter({ hasText: "conversion_routes" }).locator(".zco-call-count").textContent()) === "1");
await page.getByRole("button", { name: "ship", exact: true }).click();
await status(page, "done");
check("ship resumes to done in the browser", (await page.locator(".zco-answer").textContent())?.includes("Dry run answer"));
check("resume routing is labelled", (await page.locator(".zco-run-meta").textContent())?.includes("reprise du checkpoint"));
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "/tmp/ceo-fr.png", fullPage: true, caret: "initial" });

await page.locator(".zco-secondary").click();
await page.locator(".zco-goal textarea").fill("Create an image");
await page.locator(".zco-controls select").selectOption("auto");
await page.locator(".zco-segment button").nth(1).click();
check("new run keeps dry mode explicit", await page.locator(".zco-dry input").isChecked());
await page.locator("button.zco-run").click();
await status(page, "done");
check("auto dry routing selects DESIGN by keywords", (await page.locator(".zco-run-meta").textContent())?.includes("DESIGN") && (await page.locator(".zco-run-meta").textContent())?.includes("mots-cles"));
check("selected department card reflects the executed route", await page.locator('.zco-department[data-active="true"]').count() === 1 && (await page.locator('.zco-department[data-active="true"]').textContent())?.includes("DESIGN"));

await page.locator('.lang-switch button[lang="ar"]:visible').first().click();
await page.waitForFunction(() => document.querySelector("main")?.getAttribute("lang") === "ar" && document.querySelector("main")?.getAttribute("dir") === "rtl");
check("Arabic CEO UI is localized and RTL", (await page.locator("h1").textContent())?.includes("مدير تنفيذي واحد"));
check("Arabic still shows 42 real tools", await page.locator(".zco-tools li").count() === 42);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "/tmp/ceo-ar.png", fullPage: true, caret: "initial" });
await context.close();

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
const mobilePage = await mobile.newPage();
watch(mobilePage);
await mobilePage.goto(`${BASE}/ceo`, { waitUntil: "domcontentloaded", timeout: 60000 });
check("mobile renders all departments and tools", await mobilePage.locator(".zco-department").count() === 5 && await mobilePage.locator(".zco-tools li").count() === 42);
const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("mobile has no horizontal overflow", overflow <= 1, `${overflow}px`);
check("mobile CEO action remains reachable", await mobilePage.locator("button.zco-run").isVisible());
await mobilePage.screenshot({ path: "/tmp/ceo-mobile.png", fullPage: true, caret: "initial" });
await mobile.close();
await browser.close();

check("no browser, console or same-origin HTTP errors", errors.length === 0, errors.slice(0, 4).join(" | "));
const summary = { base: BASE, passed, failed, failures, errors, threadId: thread };
await writeFile("/tmp/ceo-browser-summary.json", JSON.stringify(summary, null, 2));
console.log("\n" + JSON.stringify(summary, null, 2));
if (failed) process.exit(1);
