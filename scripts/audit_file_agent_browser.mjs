/* Clean-Chromium interaction gate for /convert. No session, no pre-existing cookies.
 *   node scripts/audit_file_agent_browser.mjs
 *   BASE_URL=https://luxora-studio-blush.vercel.app node scripts/audit_file_agent_browser.mjs
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import { Document as OxideDocument } from "office-oxide";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
let passed = 0;
let failed = 0;
const failures = [];
const consoleErrors = [];
const badResponses = [];

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`ok   ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    failures.push(label);
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function convertAndDownload(page, fixture, target, expectedTool) {
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await page.locator(".zcv-file-name").waitFor({ state: "visible" });
  await page.locator(".zcv-target").filter({ hasText: target }).first().waitFor({ state: "visible" });
  await page.locator(".zcv-target").filter({ hasText: target }).first().click();
  await page.locator('.zcv-converter button[type="submit"]').click();
  await page.locator(".zcv-result").waitFor({ state: "visible", timeout: 60_000 });
  check(`${fixture.name} → ${target}: result card`, (await page.locator(".zcv-result").innerText()).includes(`${expectedTool}()`));
  const event = page.waitForEvent("download");
  await page.locator(".zcv-result a[download]").click();
  const download = await event;
  const filename = download.suggestedFilename();
  const bytes = await readFile(await download.path());
  check(`${fixture.name} → ${target}: real download`, bytes.length > 20 && filename.toLowerCase().endsWith(`.${target.toLowerCase()}`), `${filename}, ${bytes.length} bytes`);
  return bytes;
}

async function main() {
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
  const page = await context.newPage();
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("response", (response) => { if (response.url().startsWith(BASE) && response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });

  await page.goto(`${BASE}/convert`, { waitUntil: "domcontentloaded" });
  await page.locator(".zcv-page").waitFor();
  check("clean browser opens /convert without login", new URL(page.url()).pathname === "/convert" && (await context.cookies()).length === 0, page.url());
  check("French SSR and hydration", await page.locator('.zcv-page[lang="fr"][dir="ltr"]').count() === 1);
  await page.waitForFunction(() => document.querySelectorAll(".zcv-matrix-row:not(.zcv-matrix-head)").length === 15);
  check("15 matrix rows", await page.locator(".zcv-matrix-row:not(.zcv-matrix-head)").count() === 15);
  await page.screenshot({ path: "/tmp/file-agent-browser-fr.png", fullPage: true, caret: "initial" });

  const docx = await convertAndDownload(page, { name: "browser.txt", mimeType: "text/plain", buffer: Buffer.from("ZIN-BROWSER-42\nDeuxième ligne.\n") }, "DOCX", "docxTextDocument");
  const word = OxideDocument.fromBytes(docx, "docx");
  check("TXT → DOCX browser content", word.format === "docx" && word.plainText().includes("ZIN-BROWSER-42"));
  word.close();
  await page.locator(".zcv-result .zcv-quiet").click();

  const legacyBytes = await readFile(path.join(ROOT, "scripts/fixtures/file-agent/legacy.doc"));
  const modern = await convertAndDownload(page, { name: "legacy.doc", mimeType: "application/msword", buffer: legacyBytes }, "DOCX", "officeOxideModern");
  const converted = OxideDocument.fromBytes(modern, "docx");
  check("legacy DOC → DOCX browser content", converted.format === "docx" && converted.plainText().includes("Synthetic Constructicon"));
  converted.close();
  await page.locator(".zcv-result .zcv-quiet").click();

  await page.locator('.lang-switch button[lang="en"]:visible').first().click();
  await page.waitForFunction(() => document.querySelector(".zcv-page")?.getAttribute("lang") === "en");
  check("English switch updates the tool", (await page.locator(".zcv-head h1").innerText()).includes("A file goes in."));
  await page.locator('.lang-switch button[lang="ar"]:visible').first().click();
  await page.waitForFunction(() => document.querySelector(".zcv-page")?.getAttribute("dir") === "rtl");
  check("Arabic switch applies RTL", await page.locator('.zcv-page[lang="ar"][dir="rtl"]').count() === 1);
  await page.waitForFunction(() => document.title.includes("تحويل"));
  check("Arabic metadata follows the switch", (await page.title()).includes("تحويل"));

  const pdf = await convertAndDownload(page, { name: "arabic.txt", mimeType: "text/plain", buffer: Buffer.from("الجفاف بالمغرب — ZIN-ARABIC-42\nالسطر الثاني مع نص عربي.\n") }, "PDF", "canvasTextPdf");
  const document = await getDocument({ data: new Uint8Array(pdf), disableWorker: true }).promise;
  const first = await document.getPage(1);
  const content = await first.getTextContent();
  const text = content.items.map((item) => item.str).join(" ");
  check("Arabic TXT → PDF is selectable", document.numPages > 0 && text.includes("ZIN-ARABIC-42"), text.slice(0, 100));
  await document.destroy();
  const roundtripBody = new FormData();
  roundtripBody.append("file", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "arabic.pdf");
  roundtripBody.append("target", "txt");
  const roundtrip = await fetch(`${BASE}/api/file-agent/convert`, { method: "POST", body: roundtripBody });
  const logicalArabic = await roundtrip.text();
  check("Arabic PDF → TXT recovers logical letters", roundtrip.status === 200 && logicalArabic.includes("الجفاف") && logicalArabic.includes("المغرب"), logicalArabic.slice(0, 100));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(120);
  await page.screenshot({ path: "/tmp/file-agent-browser-ar.png", fullPage: true, caret: "initial" });
  await context.close();

  const mobile = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, locale: "fr-FR" });
  const phone = await mobile.newPage();
  phone.on("pageerror", (error) => consoleErrors.push(error.message));
  phone.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  phone.on("response", (response) => { if (response.url().startsWith(BASE) && response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`); });
  await phone.goto(`${BASE}/convert`, { waitUntil: "domcontentloaded" });
  await phone.locator(".zcv-page").waitFor();
  check("mobile starts without cookies", (await mobile.cookies()).length === 0);
  const png = await sharp({ create: { width: 120, height: 80, channels: 4, background: { r: 20, g: 120, b: 90, alpha: 1 } } }).png().toBuffer();
  const webp = await convertAndDownload(phone, { name: "mobile.png", mimeType: "image/png", buffer: png }, "WEBP", "sharpRaster");
  const metadata = await sharp(webp).metadata();
  check("mobile PNG → WEBP content", metadata.format === "webp" && metadata.width === 120 && metadata.height === 80);
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("mobile has no horizontal overflow", overflow <= 1, `${overflow}px`);
  await phone.evaluate(() => window.scrollTo(0, 0));
  await phone.waitForTimeout(120);
  await phone.screenshot({ path: "/tmp/file-agent-browser-mobile.png", fullPage: true, caret: "initial" });
  await mobile.close();

  check("no browser page/console error", consoleErrors.length === 0, consoleErrors.join(" | ").slice(0, 500));
  check("no same-origin HTTP error", badResponses.length === 0, badResponses.join(" | ").slice(0, 500));
  const summary = { base: BASE, passed, failed, failures, consoleErrors, badResponses, screenshots: ["/tmp/file-agent-browser-fr.png", "/tmp/file-agent-browser-ar.png", "/tmp/file-agent-browser-mobile.png"] };
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => browser.close());
