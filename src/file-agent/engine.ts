import "server-only";

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  DOMMatrix,
  GlobalFonts,
  ImageData,
  PDFDocument as CanvasPdfDocument,
  Path2D,
  createCanvas,
  loadImage,
} from "@napi-rs/canvas";
import { decodeHTML } from "entities";
import { Document as DocxDocument, AlignmentType, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { marked } from "marked";
import { Document as OxideDocument, PptxWriter } from "office-oxide";
import sanitizeHtml from "sanitize-html";
import sharp from "sharp";
import * as XLSX from "xlsx";

import {
  FORMATS,
  MAX_DOCUMENT_PAGES,
  MAX_FILE_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_OUTPUT_BYTES,
  MAX_PDF_RENDER_PAGES,
  MAX_TEXT_CHARS,
  getConversion,
  safeBaseName,
  type ConversionNote,
  type ConversionSpec,
  type ConversionTool,
  type FormatId,
  type InputFormatId,
} from "./formats";

/* The deterministic conversion engine. No chat route, model, price or generated content is used.
 * Every public route in formats.ts resolves to one of the named handlers at the bottom of this file. */

export type ConversionErrorCode =
  | "invalid_file"
  | "invalid_target"
  | "too_large"
  | "too_many_pages"
  | "too_many_pixels"
  | "no_text"
  | "flat_json_required"
  | "output_too_large"
  | "conversion_failed";

export class ConversionError extends Error {
  constructor(
    public code: ConversionErrorCode,
    public status = 422,
  ) {
    super(code);
    this.name = "ConversionError";
  }
}

function fail(code: ConversionErrorCode, status = 422): never {
  throw new ConversionError(code, status);
}

export type ConversionInput = {
  name: string;
  bytes: Uint8Array;
  from: InputFormatId;
  to: FormatId;
};

export type ConversionResult = {
  bytes: Buffer;
  mime: string;
  extension: string;
  filename: string;
  tool: ConversionTool;
  note: ConversionNote;
  pages?: number;
};

type Context = ConversionInput & { route: ConversionSpec };
type Handler = (context: Context) => Promise<ConversionResult>;

const UTF8 = new TextDecoder("utf-8", { fatal: true });
const RTL = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const A4 = { width: 595.28, height: 841.89 } as const;

function decodeText(bytes: Uint8Array): string {
  try {
    return UTF8.decode(bytes);
  } catch {
    return fail("invalid_file");
  }
}

function assertText(text: string): string {
  const clean = text.replace(/^\uFEFF/, "").replace(/\u0000/g, "");
  if (!clean.trim()) fail("no_text");
  if (clean.length > MAX_TEXT_CHARS) fail("too_large", 413);
  return clean;
}

function assertImagePixels(width: number | undefined, height: number | undefined): void {
  if (!width || !height || width < 1 || height < 1) fail("invalid_file");
  if (width * height > MAX_IMAGE_PIXELS) fail("too_many_pixels", 413);
}

/** Reject renamed bytes before a parser is called. The parser still performs its own validation. */
export function assertFileSignature(bytes: Uint8Array, from: InputFormatId): void {
  if (bytes.length === 0) fail("invalid_file");
  if (bytes.length > MAX_FILE_BYTES) fail("too_large", 413);
  const data = Buffer.from(bytes);
  const starts = (values: number[]) => values.every((value, index) => data[index] === value);
  switch (from) {
    case "png":
      if (!starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) fail("invalid_file");
      break;
    case "jpg":
      if (!starts([0xff, 0xd8, 0xff])) fail("invalid_file");
      break;
    case "webp":
      if (data.subarray(0, 4).toString("ascii") !== "RIFF" || data.subarray(8, 12).toString("ascii") !== "WEBP") fail("invalid_file");
      break;
    case "svg": {
      const text = decodeText(bytes);
      if (!/<svg[\s>]/i.test(text) || /<!DOCTYPE|<!ENTITY/i.test(text)) fail("invalid_file");
      break;
    }
    case "pdf":
      if (!data.subarray(0, 1024).includes(Buffer.from("%PDF-"))) fail("invalid_file");
      break;
    case "docx":
    case "xlsx":
    case "pptx":
      if (!starts([0x50, 0x4b, 0x03, 0x04])) fail("invalid_file");
      break;
    case "doc":
    case "xls":
    case "ppt":
      if (!starts([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) fail("invalid_file");
      break;
    case "txt":
    case "md":
    case "csv":
      decodeText(bytes);
      break;
    case "json":
      try {
        JSON.parse(decodeText(bytes));
      } catch {
        fail("invalid_file");
      }
      break;
  }
}

function output(
  context: Context,
  bytes: Buffer | Uint8Array,
  extension: string = context.to,
  note: ConversionNote = context.route.note,
  pages?: number,
): ConversionResult {
  const buffer = Buffer.from(bytes);
  if (!buffer.length) fail("conversion_failed", 500);
  if (buffer.length > MAX_OUTPUT_BYTES) fail("output_too_large", 413);
  return {
    bytes: buffer,
    mime: extension === "zip" ? "application/zip" : FORMATS[context.to].mime,
    extension,
    filename: `${safeBaseName(context.name)}.${extension}`,
    tool: context.route.tool,
    note,
    pages,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[character];
  });
}

const HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "br",
    "hr",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "blockquote",
    "pre",
    "code",
    "ul",
    "ol",
    "li",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "a",
    "span",
    "div",
    "section",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    "*": ["dir", "lang"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  disallowedTagsMode: "discard",
};

function cleanFragment(fragment: string): string {
  return sanitizeHtml(fragment, HTML_OPTIONS);
}

function htmlDocument(fragment: string, title: string): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><style>
:root{color-scheme:light dark}body{max-width:900px;margin:40px auto;padding:0 24px;font:16px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif}table{border-collapse:collapse;width:100%;margin:1em 0}th,td{border:1px solid #8886;padding:.45em .6em;text-align:start;vertical-align:top}pre{white-space:pre-wrap;overflow-wrap:anywhere}code{font-family:ui-monospace,monospace}img{max-width:100%}h1,h2,h3{line-height:1.25}
</style></head><body dir="auto">${cleanFragment(fragment)}</body></html>`;
}

function textToHtml(text: string, title: string): string {
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`);
  return htmlDocument(paragraphs.join("\n"), title);
}

async function markdownHtml(markdown: string): Promise<string> {
  return cleanFragment(await marked.parse(markdown));
}

async function markdownToText(markdown: string): Promise<string> {
  const html = await markdownHtml(markdown);
  const withBreaks = html
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(?:p|div|h[1-6]|li|tr|blockquote|pre|section)>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t");
  return decodeHTML(sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} }))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function plainJson(bytes: Uint8Array): { value: unknown; text: string } {
  try {
    const value = JSON.parse(decodeText(bytes)) as unknown;
    return { value, text: JSON.stringify(value, null, 2) };
  } catch {
    return fail("invalid_file");
  }
}

type Row = Record<string, string | number | boolean | null>;

function isRow(value: unknown): value is Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every((entry) => entry === null || ["string", "number", "boolean"].includes(typeof entry));
}

function sheetName(value: string, used: Set<string>): string {
  const base = (value.replace(/[\\/*?:[\]]/g, " ").trim() || "Data").slice(0, 31);
  let name = base;
  let index = 2;
  while (used.has(name)) {
    const suffix = ` ${index++}`;
    name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(name);
  return name;
}

function jsonWorkbook(value: unknown): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const used = new Set<string>();
  const add = (name: string, rows: unknown) => {
    if (!Array.isArray(rows) || rows.length === 0 || !rows.every(isRow)) fail("flat_json_required");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName(name, used));
  };
  if (Array.isArray(value)) {
    add("Data", value);
  } else if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if (!entries.length) fail("flat_json_required");
    entries.forEach(([name, rows]) => add(name, rows));
  } else {
    fail("flat_json_required");
  }
  return workbook;
}

function workbookRows(workbook: XLSX.WorkBook): unknown[][] {
  const first = workbook.Sheets[workbook.SheetNames[0]];
  if (!first) fail("invalid_file");
  return XLSX.utils.sheet_to_json(first, { header: 1, raw: false, defval: "", blankrows: false }) as unknown[][];
}

function markdownTable(rows: unknown[][]): string {
  if (!rows.length) fail("no_text");
  const width = Math.max(...rows.map((row) => row.length), 1);
  const normalized = rows.map((row) => Array.from({ length: width }, (_, index) => String(row[index] ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ")));
  const separator = Array.from({ length: width }, () => "---");
  return [normalized[0], separator, ...normalized.slice(1)].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

function tableHtml(rows: unknown[][]): string {
  if (!rows.length) fail("no_text");
  const [head, ...body] = rows;
  const row = (values: unknown[], header = false) => {
    const tag = header ? "th" : "td";
    return `<tr>${values.map((value) => `<${tag}>${escapeHtml(String(value ?? ""))}</${tag}>`).join("")}</tr>`;
  };
  return `<table><thead>${row(head, true)}</thead><tbody>${body.map((entry) => row(entry)).join("")}</tbody></table>`;
}

async function extractPdfPages(bytes: Uint8Array): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const options = {
    data: new Uint8Array(bytes),
    disableWorker: true,
    isEvalSupported: false,
    cMapUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "cmaps")}${path.sep}`,
    cMapPacked: true,
    standardFontDataUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path.sep}`,
  } as unknown as Parameters<typeof getDocument>[0];
  const task = getDocument(options);
  const document = await task.promise;
  try {
    if (document.numPages > MAX_DOCUMENT_PAGES) fail("too_many_pages", 413);
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      let text = "";
      for (const raw of content.items) {
        const item = raw as { str?: string; hasEOL?: boolean };
        if (typeof item.str !== "string") continue;
        text += item.str;
        text += item.hasEOL ? "\n" : " ";
      }
      const extracted = text.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
      /* Skia and several PDF producers store Arabic presentation forms. Compatibility-normalise
         only when those forms are present, so PDF → TXT/DOCX/PPTX recovers logical Arabic letters. */
      pages.push(/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(extracted) ? extracted.normalize("NFKC") : extracted);
      page.cleanup();
    }
    if (!pages.some((page) => page.trim())) fail("no_text");
    const total = pages.reduce((sum, page) => sum + page.length, 0);
    if (total > MAX_TEXT_CHARS) fail("too_large", 413);
    return pages;
  } finally {
    await document.destroy();
  }
}

async function extractText(context: Context): Promise<string> {
  const { bytes, from } = context;
  if (from === "pdf") return assertText((await extractPdfPages(bytes)).join("\n\n"));
  if (["doc", "docx", "xls", "xlsx", "ppt", "pptx"].includes(from)) {
    const document = OxideDocument.fromBytes(bytes, from as "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx");
    try {
      return assertText(document.plainText());
    } finally {
      document.close();
    }
  }
  if (from === "json") return assertText(plainJson(bytes).text);
  if (from === "md") return assertText(await markdownToText(decodeText(bytes)));
  if (from === "txt" || from === "csv") return assertText(decodeText(bytes));
  return fail("invalid_target", 400);
}

let fontReady = false;
function ensurePdfFont(): string {
  if (!fontReady) {
    const family = "Zin Converter Arabic";
    if (!GlobalFonts.has(family)) {
      GlobalFonts.registerFromPath(path.join(process.cwd(), "public", "fonts", "plex-arabic-bold.ttf"), family);
    }
    fontReady = GlobalFonts.has(family);
  }
  return fontReady ? "Zin Converter Arabic" : "sans-serif";
}

type PdfLine = { text: string; rtl: boolean };

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): PdfLine[] {
  const lines: PdfLine[] = [];
  const push = (value: string) => lines.push({ text: value, rtl: RTL.test(value) });
  const paragraphs = text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      push("");
      continue;
    }
    const words = paragraph.trim().split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        push(line);
        line = "";
      }
      let piece = "";
      for (const character of word) {
        const next = `${piece}${character}`;
        if (piece && context.measureText(next).width > maxWidth) {
          push(piece);
          piece = character;
        } else {
          piece = next;
        }
      }
      line = piece;
    }
    if (line) push(line);
  }
  return lines;
}

/** A real Skia PDF: embedded font, selectable text, computed wrapping and computed page numbers. */
function textToPdf(text: string, title: string): { bytes: Buffer; pages: number } {
  const family = ensurePdfFont();
  const margin = 48;
  const fontSize = 14;
  const lineHeight = 22;
  const footerHeight = 30;
  const maxWidth = A4.width - margin * 2;
  const measure = createCanvas(16, 16).getContext("2d") as unknown as CanvasRenderingContext2D;
  measure.font = `${fontSize}px "${family}"`;
  const wrapped = wrapText(measure, assertText(text), maxWidth);
  const linesPerPage = Math.max(1, Math.floor((A4.height - margin * 2 - footerHeight) / lineHeight));
  const pages: PdfLine[][] = [];
  for (let index = 0; index < wrapped.length; index += linesPerPage) pages.push(wrapped.slice(index, index + linesPerPage));
  if (!pages.length) pages.push([]);
  if (pages.length > MAX_DOCUMENT_PAGES) fail("too_many_pages", 413);

  const document = new CanvasPdfDocument({ title, producer: "ZIN Convert — canvasTextPdf" });
  pages.forEach((lines, pageIndex) => {
    const context = document.beginPage(A4.width, A4.height) as unknown as CanvasRenderingContext2D;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, A4.width, A4.height);
    context.fillStyle = "#17191a";
    context.font = `${fontSize}px "${family}"`;
    lines.forEach((line, lineIndex) => {
      context.direction = line.rtl ? "rtl" : "ltr";
      context.textAlign = line.rtl ? "right" : "left";
      context.fillText(line.text, line.rtl ? A4.width - margin : margin, margin + fontSize + lineIndex * lineHeight, maxWidth);
    });
    context.direction = "ltr";
    context.textAlign = "center";
    context.fillStyle = "#686d70";
    context.font = `10px "${family}"`;
    context.fillText(`${pageIndex + 1} / ${pages.length}`, A4.width / 2, A4.height - 18);
    document.endPage();
  });
  return { bytes: document.close(), pages: pages.length };
}

function textChunks(text: string, maximum = 900): string[] {
  const paragraphs = assertText(text).split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };
  for (const paragraph of paragraphs) {
    let rest = paragraph.trim();
    while (rest.length > maximum) {
      push();
      let cut = rest.lastIndexOf(" ", maximum);
      if (cut < Math.floor(maximum / 2)) cut = maximum;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (!rest) continue;
    if (current && current.length + rest.length + 2 > maximum) push();
    current += `${current ? "\n\n" : ""}${rest}`;
  }
  push();
  if (!chunks.length) fail("no_text");
  if (chunks.length > MAX_DOCUMENT_PAGES) fail("too_many_pages", 413);
  return chunks;
}

async function sharpRaster(context: Context): Promise<ConversionResult> {
  let pipeline = sharp(context.bytes, { density: 144, limitInputPixels: MAX_IMAGE_PIXELS }).rotate();
  const metadata = await pipeline.metadata();
  assertImagePixels(metadata.width, metadata.height);
  let bytes: Buffer;
  if (context.to === "png") bytes = await pipeline.png().toBuffer();
  else if (context.to === "jpg") bytes = await pipeline.flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  else if (context.to === "webp") bytes = await pipeline.webp({ quality: 90 }).toBuffer();
  else return fail("invalid_target", 400);
  return output(context, bytes);
}

async function canvasImagePdf(context: Context): Promise<ConversionResult> {
  const pipeline = sharp(context.bytes, { density: 144, limitInputPixels: MAX_IMAGE_PIXELS }).rotate();
  const metadata = await pipeline.metadata();
  assertImagePixels(metadata.width, metadata.height);
  const png = await pipeline.png().toBuffer();
  const image = await loadImage(png);
  assertImagePixels(image.width, image.height);
  const document = new CanvasPdfDocument({ title: safeBaseName(context.name), producer: "ZIN Convert — canvasImagePdf" });
    const page = document.beginPage(A4.width, A4.height) as unknown as CanvasRenderingContext2D;
  page.fillStyle = "#ffffff";
  page.fillRect(0, 0, A4.width, A4.height);
  const margin = 36;
  const scale = Math.min((A4.width - margin * 2) / image.width, (A4.height - margin * 2) / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image as unknown as CanvasImageSource, (A4.width - width) / 2, (A4.height - height) / 2, width, height);
  document.endPage();
  return output(context, document.close(), "pdf", context.route.note, 1);
}

async function pdfjsRaster(context: Context): Promise<ConversionResult> {
  if (context.to !== "png" && context.to !== "jpg" && context.to !== "webp") fail("invalid_target", 400);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const options = {
    data: new Uint8Array(context.bytes),
    disableWorker: true,
    isEvalSupported: false,
    cMapUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "cmaps")}${path.sep}`,
    cMapPacked: true,
    standardFontDataUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path.sep}`,
  } as unknown as Parameters<typeof getDocument>[0];
  const task = getDocument(options);
  const document = await task.promise;
  try {
    if (document.numPages > MAX_PDF_RENDER_PAGES) fail("too_many_pages", 413);
    const images: Buffer[] = [];
    const canvasFactory = {
      create(width: number, height: number) {
        const canvas = createCanvas(width, height);
        return { canvas, context: canvas.getContext("2d") };
      },
      reset(pair: { canvas: { width: number; height: number } }, width: number, height: number) {
        pair.canvas.width = width;
        pair.canvas.height = height;
      },
      destroy(pair: { canvas: { width: number; height: number } }) {
        pair.canvas.width = 0;
        pair.canvas.height = 0;
      },
    };
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 4096 / base.width, 4096 / base.height);
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const canvasContext = canvas.getContext("2d");
      canvasContext.fillStyle = "#ffffff";
      canvasContext.fillRect(0, 0, canvas.width, canvas.height);
      const render = { canvasContext: canvasContext as unknown as CanvasRenderingContext2D, viewport, canvasFactory } as unknown as Parameters<typeof page.render>[0];
      await page.render(render).promise;
      images.push(context.to === "png" ? canvas.toBuffer("image/png") : canvas.toBuffer(context.to === "jpg" ? "image/jpeg" : "image/webp", 90));
      page.cleanup();
    }
    if (images.length === 1) return output(context, images[0], context.to, context.route.note, 1);
    const zip = new JSZip();
    images.forEach((bytes, index) => zip.file(`page-${String(index + 1).padStart(3, "0")}.${context.to}`, bytes));
    return output(context, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }), "zip", "pdfImagesZip", images.length);
  } finally {
    await document.destroy();
  }
}

async function pdfjsText(context: Context): Promise<ConversionResult> {
  const pages = await extractPdfPages(context.bytes);
  if (context.to === "txt") return output(context, Buffer.from(pages.join("\n\n"), "utf8"), "txt", context.route.note, pages.length);
  if (context.to === "md") {
    const markdown = pages.map((page, index) => `## Page ${index + 1}\n\n${page}`).join("\n\n");
    return output(context, Buffer.from(markdown, "utf8"), "md", context.route.note, pages.length);
  }
  if (context.to === "html") {
    const sections = pages.map((page, index) => `<section><h2>Page ${index + 1}</h2><p>${escapeHtml(page).replace(/\n/g, "<br>")}</p></section>`).join("\n");
    return output(context, Buffer.from(htmlDocument(sections, safeBaseName(context.name)), "utf8"), "html", context.route.note, pages.length);
  }
  return fail("invalid_target", 400);
}

async function officeOxideModern(context: Context): Promise<ConversionResult> {
  if (!["docx", "xlsx", "pptx"].includes(context.to)) fail("invalid_target", 400);
  const directory = await mkdtemp(path.join(tmpdir(), "zin-convert-"));
  const destination = path.join(directory, `converted.${context.to}`);
  let document: OxideDocument | undefined;
  try {
    document = OxideDocument.fromBytes(context.bytes, context.from as "doc" | "xls" | "ppt");
    document.saveAs(destination);
    return output(context, await readFile(destination));
  } finally {
    document?.close();
    await rm(directory, { recursive: true, force: true });
  }
}

async function officeOxideText(context: Context): Promise<ConversionResult> {
  const document = OxideDocument.fromBytes(context.bytes, context.from as "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx");
  try {
    if (context.to === "txt") return output(context, Buffer.from(assertText(document.plainText()), "utf8"));
    if (context.to === "md") return output(context, Buffer.from(assertText(document.toMarkdown()), "utf8"));
    if (context.to === "html") return output(context, Buffer.from(htmlDocument(assertText(document.toHtml()), safeBaseName(context.name)), "utf8"));
    return fail("invalid_target", 400);
  } finally {
    document.close();
  }
}

async function sheetjsWorkbook(context: Context): Promise<ConversionResult> {
  let workbook: XLSX.WorkBook;
  if (context.from === "json") workbook = jsonWorkbook(plainJson(context.bytes).value);
  else if (context.from === "csv") workbook = XLSX.read(decodeText(context.bytes), { type: "string" });
  else if (context.from === "xls" || context.from === "xlsx") workbook = XLSX.read(Buffer.from(context.bytes), { type: "buffer", cellDates: false });
  else return fail("invalid_target", 400);
  if (!workbook.SheetNames.length) fail("invalid_file");

  if (context.to === "xlsx") {
    const bytes = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return output(context, bytes, "xlsx", context.route.note, workbook.SheetNames.length);
  }
  if (context.to === "json") {
    const sheets = workbook.SheetNames.map((name) => [name, XLSX.utils.sheet_to_json(workbook.Sheets[name], { defval: "" })] as const);
    const value = sheets.length === 1 ? sheets[0][1] : Object.fromEntries(sheets);
    return output(context, Buffer.from(JSON.stringify(value, null, 2), "utf8"), "json", context.route.note, sheets.length);
  }
  if (context.to === "csv") {
    const sheets = workbook.SheetNames.map((name) => ({ name, csv: XLSX.utils.sheet_to_csv(workbook.Sheets[name], { blankrows: false }) }));
    if (sheets.length === 1) return output(context, Buffer.from(sheets[0].csv, "utf8"), "csv", context.route.note, 1);
    const zip = new JSZip();
    const used = new Set<string>();
    sheets.forEach((sheet) => zip.file(`${sheetName(sheet.name, used)}.csv`, sheet.csv));
    return output(context, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }), "zip", "workbookZip", sheets.length);
  }
  return fail("invalid_target", 400);
}

async function canvasTextPdf(context: Context): Promise<ConversionResult> {
  if (context.to !== "pdf") fail("invalid_target", 400);
  const result = textToPdf(await extractText(context), safeBaseName(context.name));
  return output(context, result.bytes, "pdf", context.route.note, result.pages);
}

async function docxTextDocument(context: Context): Promise<ConversionResult> {
  if (context.to !== "docx") fail("invalid_target", 400);
  const text = await extractText(context);
  const paragraphs = text.replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const rtl = RTL.test(line);
    return new Paragraph({
      bidirectional: rtl,
      alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 100 },
      children: line ? [new TextRun({ text: line, font: "Arial", size: 22, rightToLeft: rtl })] : [],
    });
  });
  const document = new DocxDocument({
    creator: "ZIN Convert",
    title: safeBaseName(context.name),
    description: "Text rebuilt by docxTextDocument; original layout is not preserved.",
    sections: [{ properties: {}, children: paragraphs }],
  });
  return output(context, await Packer.toBuffer(document));
}

async function officeOxideTextPresentation(context: Context): Promise<ConversionResult> {
  if (context.to !== "pptx") fail("invalid_target", 400);
  const chunks = textChunks(await extractText(context));
  const writer = new PptxWriter();
  try {
    writer.setPresentationSize(12_192_000, 6_858_000);
    chunks.forEach((chunk, index) => {
      const slide = writer.addSlide();
      writer.setSlideTitle(slide, `${safeBaseName(context.name)} — ${index + 1} / ${chunks.length}`);
      writer.addSlideText(slide, chunk);
    });
    return output(context, writer.toBytes(), "pptx", context.route.note, chunks.length);
  } finally {
    writer.close();
  }
}

async function structuredTextMarkup(context: Context): Promise<ConversionResult> {
  const title = safeBaseName(context.name);
  if (context.from === "md") {
    const markdown = decodeText(context.bytes);
    if (context.to === "txt") return output(context, Buffer.from(assertText(await markdownToText(markdown)), "utf8"));
    if (context.to === "html") return output(context, Buffer.from(htmlDocument(await markdownHtml(assertText(markdown)), title), "utf8"));
  }
  if (context.from === "txt" && context.to === "html") {
    return output(context, Buffer.from(textToHtml(assertText(decodeText(context.bytes)), title), "utf8"));
  }
  if (context.from === "csv") {
    const workbook = XLSX.read(assertText(decodeText(context.bytes)), { type: "string" });
    const rows = workbookRows(workbook);
    if (context.to === "md") return output(context, Buffer.from(markdownTable(rows), "utf8"));
    if (context.to === "html") return output(context, Buffer.from(htmlDocument(tableHtml(rows), title), "utf8"));
  }
  if (context.from === "json") {
    const parsed = plainJson(context.bytes);
    if (context.to === "txt") return output(context, Buffer.from(assertText(parsed.text), "utf8"));
    if (context.to === "md" || context.to === "html") {
      let table: unknown[][] | null = null;
      if (Array.isArray(parsed.value) && parsed.value.length && parsed.value.every(isRow)) {
        table = workbookRows(jsonWorkbook(parsed.value));
      }
      if (context.to === "md") {
        const markdown = table ? markdownTable(table) : `\`\`\`json\n${parsed.text}\n\`\`\``;
        return output(context, Buffer.from(markdown, "utf8"));
      }
      const fragment = table ? tableHtml(table) : `<pre>${escapeHtml(parsed.text)}</pre>`;
      return output(context, Buffer.from(htmlDocument(fragment, title), "utf8"));
    }
  }
  return fail("invalid_target", 400);
}

const ENGINE_HANDLERS: Record<ConversionTool, Handler> = {
  sharpRaster,
  canvasImagePdf,
  pdfjsRaster,
  pdfjsText,
  officeOxideModern,
  officeOxideText,
  sheetjsWorkbook,
  canvasTextPdf,
  docxTextDocument,
  officeOxideTextPresentation,
  structuredTextMarkup,
};

export async function convertFile(input: ConversionInput): Promise<ConversionResult> {
  const route = getConversion(input.from, input.to);
  if (!route) fail("invalid_target", 400);
  assertFileSignature(input.bytes, input.from);
  const handler = ENGINE_HANDLERS[route.tool];
  if (!handler) fail("invalid_target", 400);
  try {
    return await handler({ ...input, route });
  } catch (error) {
    if (error instanceof ConversionError) throw error;
    console.error(`[file-agent] ${route.from} → ${route.to} via ${route.tool}`, error);
    fail("conversion_failed", 422);
  }
}
