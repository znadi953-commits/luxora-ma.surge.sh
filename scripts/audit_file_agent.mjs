/* ZIN Convert — real HTTP gate.
 *
 * Default: every advertised conversion plus negative controls against the local dev server.
 *   node scripts/audit_file_agent.mjs
 * Production-safe smoke (one route per engine + all legacy modernisations, under the public cap):
 *   BASE_URL=https://luxora-studio-blush.vercel.app SMOKE=1 node scripts/audit_file_agent.mjs
 *
 * This does not grep for success strings. It POSTs files, checks the named function, reopens the
 * returned bytes with independent readers, and verifies that bad inputs are refused.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DOMMatrix, GlobalFonts, ImageData, PDFDocument, Path2D } from "@napi-rs/canvas";
import JSZip from "jszip";
import { Document as OxideDocument } from "office-oxide";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import * as XLSX from "xlsx";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const SMOKE = process.env.SMOKE === "1";
const OUT = process.env.AUDIT_OUT || "/tmp/file-agent-http-audit";
let passed = 0;
let failed = 0;
const failures = [];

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

async function api(pathname, options = {}) {
  return fetch(`${BASE}${pathname}`, { cache: "no-store", ...options });
}

function form(file, target) {
  const body = new FormData();
  if (file) body.append("file", new Blob([new Uint8Array(file.bytes)]), file.name);
  if (target) body.append("target", target);
  return body;
}

function pdfWithText(blank = false) {
  const family = "ZIN audit Arabic";
  if (!GlobalFonts.has(family)) GlobalFonts.registerFromPath(path.join(ROOT, "public/fonts/plex-arabic-bold.ttf"), family);
  const document = new PDFDocument({ title: "ZIN Convert audit fixture" });
  const count = blank ? 1 : 2;
  for (let index = 0; index < count; index += 1) {
    const context = document.beginPage(595.28, 841.89);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 595.28, 841.89);
    context.fillStyle = "#1a1c1d";
    if (!blank) {
      context.font = `22px "${family}"`;
      context.fillText(`Page ${index + 1} — الجفاف بالمغرب`, 48, 100);
      context.font = `16px "${family}"`;
      context.fillText("Rover has six wheels and two motors.", 48, 148);
      context.fillText("Second paragraph with a verifiable value: 42.", 48, 180);
    } else {
      context.fillRect(60, 60, 240, 120);
    }
    document.endPage();
  }
  return document.close();
}

async function fixtures() {
  const directory = path.join(ROOT, "scripts/fixtures/file-agent");
  const png = await sharp({ create: { width: 320, height: 180, channels: 4, background: { r: 30, g: 90, b: 160, alpha: 1 } } })
    .png()
    .toBuffer();
  const entries = {
    png,
    jpg: await sharp(png).jpeg().toBuffer(),
    webp: await sharp(png).webp().toBuffer(),
    svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#1e5aa0"/><text x="30" y="95" fill="white" font-size="24">Rover 6</text></svg>'),
    pdf: pdfWithText(),
    docx: await readFile(path.join(directory, "modern.docx")),
    xlsx: await readFile(path.join(directory, "modern.xlsx")),
    pptx: await readFile(path.join(directory, "modern.pptx")),
    doc: await readFile(path.join(directory, "legacy.doc")),
    xls: await readFile(path.join(directory, "legacy.xls")),
    ppt: await readFile(path.join(directory, "legacy.ppt")),
    txt: Buffer.from("الجفاف بالمغرب\nDeuxième ligne avec du texte français.\n\nA verifiable value: 42.\n"),
    md: Buffer.from("# Rover\n\n- six wheels\n- **two motors**\n\nA verifiable value: 42.\n"),
    csv: Buffer.from("name,value\nRover,6\nMotor,2\n"),
    json: Buffer.from(JSON.stringify([{ name: "Rover", value: 6 }, { name: "Motor", value: 2 }])),
  };
  return entries;
}

async function validateOutput(route, response, bytes, input) {
  const extension = response.headers.get("x-file-agent-output");
  check(`${route.from} → ${route.to}: named function`, response.headers.get("x-file-agent-tool") === route.tool, response.headers.get("x-file-agent-tool") || "missing");
  check(`${route.from} → ${route.to}: not renamed input`, !bytes.equals(input));
  check(`${route.from} → ${route.to}: non-empty output`, bytes.length > 20, `${bytes.length} bytes`);
  const pages = Number(response.headers.get("x-file-agent-pages") || 0);

  if (extension === "zip") {
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
    check(`${route.from} → ${route.to}: real ZIP entries`, names.length > 0 && (!pages || names.length === pages), names.join(", "));
    for (const name of names) {
      const content = await zip.file(name).async("nodebuffer");
      if (/\.(png|jpg|webp)$/i.test(name)) {
        const metadata = await sharp(content).metadata();
        check(`${route.from} → ${route.to}: ZIP image ${name}`, Boolean(metadata.width && metadata.height));
      } else if (/\.csv$/i.test(name)) {
        const workbook = XLSX.read(content.toString("utf8"), { type: "string" });
        check(`${route.from} → ${route.to}: ZIP CSV ${name}`, workbook.SheetNames.length > 0 && content.length > 0);
      } else {
        check(`${route.from} → ${route.to}: expected ZIP member ${name}`, false);
      }
    }
    return;
  }

  check(`${route.from} → ${route.to}: target extension`, extension === route.to, extension || "missing");
  if (route.to === "pdf") {
    const document = await getDocument({ data: new Uint8Array(bytes), disableWorker: true }).promise;
    check(`${route.from} → ${route.to}: PDF reopens`, document.numPages > 0 && (!pages || pages === document.numPages), `${document.numPages} page(s)`);
    if (!["png", "jpg", "webp", "svg"].includes(route.from)) {
      const page = await document.getPage(1);
      const content = await page.getTextContent();
      check(`${route.from} → ${route.to}: selectable PDF text`, content.items.some((item) => item.str?.trim()));
    }
    await document.destroy();
  } else if (["docx", "xlsx", "pptx"].includes(route.to)) {
    const document = OxideDocument.fromBytes(bytes, route.to);
    const text = document.plainText();
    check(`${route.from} → ${route.to}: Office reopens`, document.format === route.to && text.trim().length > 0, `${text.length} characters`);
    document.close();
  } else if (["png", "jpg", "webp"].includes(route.to)) {
    const metadata = await sharp(bytes).metadata();
    check(`${route.from} → ${route.to}: image reopens`, Boolean(metadata.width && metadata.height), `${metadata.width}×${metadata.height}`);
    check(`${route.from} → ${route.to}: image codec`, metadata.format === (route.to === "jpg" ? "jpeg" : route.to), metadata.format || "unknown");
  } else if (route.to === "json") {
    const value = JSON.parse(bytes.toString("utf8"));
    check(`${route.from} → ${route.to}: JSON parses`, Boolean(value && (Array.isArray(value) || typeof value === "object")));
  } else if (route.to === "html") {
    const html = bytes.toString("utf8");
    check(`${route.from} → ${route.to}: autonomous safe HTML`, html.startsWith("<!doctype html>") && html.includes('charset="utf-8"') && !/<script/i.test(html));
  } else if (["txt", "md", "csv"].includes(route.to)) {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    check(`${route.from} → ${route.to}: UTF-8 content`, text.trim().length > 0);
    if (route.from === "pdf" && route.to === "md" && pages > 1) {
      check("PDF → MD: computed page headings", text.includes("## Page 1") && text.includes(`## Page ${pages}`));
    }
    if (route.to === "csv") {
      const workbook = XLSX.read(text, { type: "string" });
      check(`${route.from} → ${route.to}: CSV reopens`, workbook.SheetNames.length > 0);
    }
  } else {
    check(`${route.from} → ${route.to}: known output`, false, extension || "unknown");
  }
}

async function expectRefusal(label, file, target, expectedCode) {
  const response = await api("/api/file-agent/convert", { method: "POST", body: form(file, target) });
  const data = await response.json().catch(() => ({}));
  check(label, !response.ok && data.code === expectedCode, `HTTP ${response.status}, ${data.code || "no code"}`);
}

async function temporaryConversionDirs() {
  return new Set((await readdir(tmpdir())).filter((name) => name.startsWith("zin-convert-")));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const tempBefore = await temporaryConversionDirs();
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const files = await fixtures();

  for (const [lang, marker] of [["fr", "Un fichier entre."], ["en", "A file goes in."], ["ar", "ملف يدخل."]]) {
    const response = await api("/convert", { headers: { cookie: `zin_lang=${lang}` } });
    const html = await response.text();
    check(`/convert ${lang}: public page`, response.status === 200 && html.includes("zcv-page") && html.includes(marker), `HTTP ${response.status}`);
    check(`/convert ${lang}: localized metadata`, html.includes(`data-lang="${lang}"`) && html.includes(`dir="${lang === "ar" ? "rtl" : "ltr"}"`));
  }
  const directory = await api("/directory");
  check("/convert is discoverable in /directory", directory.status === 200 && (await directory.text()).includes('href="/convert"'));
  const sitemap = await api("/sitemap.xml");
  check("/convert is discoverable in sitemap.xml", sitemap.status === 200 && (await sitemap.text()).includes("/convert</loc>"));

  const registryResponse = await api("/api/file-agent/convert");
  const registry = await registryResponse.json();
  check("API registry is public and deterministic", registryResponse.status === 200 && registry.engine === "deterministic" && registry.model === false);
  check("API registry has the expected closed list", Array.isArray(registry.conversions) && registry.conversions.length === 72 && registry.inputFormats.length === 15);
  const keys = new Set(registry.conversions.map((route) => `${route.from}:${route.to}`));
  check("API registry has no duplicate route", keys.size === registry.conversions.length);
  check("legacy Office is input-only", registry.conversions.every((route) => !["doc", "xls", "ppt"].includes(route.to)) && registry.outputFormats.every((format) => !["doc", "xls", "ppt"].includes(format)));
  check("bitmap vectorisation is not advertised", registry.conversions.every((route) => !(["png", "jpg", "webp"].includes(route.from) && route.to === "svg")));

  let routes = registry.conversions;
  if (SMOKE) {
    const selected = new Map();
    for (const route of routes) if (!selected.has(route.tool)) selected.set(route.tool, route);
    routes = [...selected.values()];
    for (const route of registry.conversions) {
      if (["xls:xlsx", "ppt:pptx"].includes(`${route.from}:${route.to}`) && !routes.some((entry) => `${entry.from}:${entry.to}` === `${route.from}:${route.to}`)) routes.push(route);
    }
  }

  for (const route of routes) {
    const input = files[route.from];
    if (!input) {
      check(`${route.from} → ${route.to}: fixture exists`, false);
      continue;
    }
    const response = await api("/api/file-agent/convert", {
      method: "POST",
      body: form({ name: `fixture.${route.from}`, bytes: input }, route.to),
    });
    if (!response.ok) {
      const error = await response.text();
      check(`${route.from} → ${route.to}: conversion`, false, `HTTP ${response.status} ${error.slice(0, 160)}`);
      continue;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const extension = response.headers.get("x-file-agent-output") || route.to;
    await writeFile(path.join(OUT, `${route.from}-to-${route.to}.${extension}`), bytes);
    try {
      await validateOutput(route, response, bytes, input);
      console.log(`     ${route.from} → ${route.to}: ${bytes.length} bytes via ${route.tool}`);
    } catch (error) {
      check(`${route.from} → ${route.to}: output validation`, false, error.message);
    }
  }

  await expectRefusal("renamed bytes are not DOCX", { name: "fake.docx", bytes: Buffer.from("this is not a ZIP") }, "txt", "invalid_file");
  await expectRefusal("DOCX → legacy DOC is refused", { name: "fixture.docx", bytes: files.docx }, "doc", "invalid_target");
  await expectRefusal("PNG → SVG vectorisation is refused", { name: "fixture.png", bytes: files.png }, "svg", "invalid_target");
  await expectRefusal("nested JSON does not pretend to be a table", { name: "nested.json", bytes: Buffer.from('{"a":{"b":1}}') }, "csv", "flat_json_required");
  await expectRefusal("scanned PDF does not invent text", { name: "scan.pdf", bytes: pdfWithText(true) }, "txt", "no_text");

  const scannedImage = await api("/api/file-agent/convert", { method: "POST", body: form({ name: "scan.pdf", bytes: pdfWithText(true) }, "png") });
  check("scanned PDF can still be rendered", scannedImage.status === 200 && scannedImage.headers.get("x-file-agent-tool") === "pdfjsRaster", `HTTP ${scannedImage.status}`);
  await scannedImage.arrayBuffer();

  if (!SMOKE) {
    const jpegAlias = await api("/api/file-agent/convert", { method: "POST", body: form({ name: "fixture.jpeg", bytes: files.jpg }, "png") });
    check(".jpeg alias executes the real raster engine", jpegAlias.status === 200 && jpegAlias.headers.get("x-file-agent-tool") === "sharpRaster");
    await jpegAlias.arrayBuffer();
    const markdownAlias = await api("/api/file-agent/convert", { method: "POST", body: form({ name: "fixture.markdown", bytes: files.md }, "html") });
    check(".markdown alias executes the real markup engine", markdownAlias.status === 200 && markdownAlias.headers.get("x-file-agent-tool") === "structuredTextMarkup");
    await markdownAlias.arrayBuffer();
    const hostile = await api("/api/file-agent/convert", { method: "POST", body: form({ name: "hostile.md", bytes: Buffer.from("# Safe\n\n<script>alert(1)</script><b>visible</b>") }, "html") });
    const hostileHtml = await hostile.text();
    check("Markdown HTML is sanitised", hostile.status === 200 && !/<script/i.test(hostileHtml) && hostileHtml.includes("<b>visible</b>"));

    await expectRefusal("unknown extension is refused", { name: "fixture.exe", bytes: Buffer.from("MZ") }, "txt", "invalid_file");
    await expectRefusal("HTML is not silently added as input", { name: "fixture.html", bytes: Buffer.from("<p>hello</p>") }, "txt", "invalid_file");
    await expectRefusal("invalid JSON is refused", { name: "fixture.json", bytes: Buffer.from("{broken") }, "txt", "invalid_file");
    await expectRefusal("missing target is refused", { name: "fixture.txt", bytes: files.txt }, "", "invalid_target");
    await expectRefusal("oversized input is refused", { name: "huge.txt", bytes: Buffer.alloc(registry.limits.fileBytes + 1, 65) }, "html", "too_large");
  }

  const tempAfter = await temporaryConversionDirs();
  const leakedTemp = [...tempAfter].filter((name) => !tempBefore.has(name));
  check("Office temporary directories are removed", leakedTemp.length === 0, leakedTemp.join(", "));

  const summary = { base: BASE, mode: SMOKE ? "smoke" : "full", advertised: registry.conversions.length, executed: routes.length, passed, failed, failures, outputs: OUT };
  await writeFile(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
