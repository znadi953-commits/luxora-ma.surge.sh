/* ZIN Convert — the closed conversion list shared by the page, the API and the audit.
 *
 * A target appears in the interface only when a row here names the deterministic function that
 * implements it. There is deliberately no "any format to any format" option and no model involved.
 */

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 40 * 1024 * 1024;
export const MAX_TEXT_CHARS = 1_000_000;
export const MAX_DOCUMENT_PAGES = 100;
export const MAX_PDF_RENDER_PAGES = 40;
export const MAX_IMAGE_PIXELS = 40_000_000;

export const INPUT_FORMAT_IDS = [
  "png",
  "jpg",
  "webp",
  "svg",
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "doc",
  "xls",
  "ppt",
  "txt",
  "md",
  "csv",
  "json",
] as const;

export const FORMAT_IDS = [...INPUT_FORMAT_IDS, "html"] as const;
export type InputFormatId = (typeof INPUT_FORMAT_IDS)[number];
export type FormatId = (typeof FORMAT_IDS)[number];
export type FormatKind = "image" | "pdf" | "office" | "text" | "data";

export type FormatInfo = {
  id: FormatId;
  label: string;
  extensions: readonly string[];
  mime: string;
  kind: FormatKind;
};

export const FORMATS: Record<FormatId, FormatInfo> = {
  png: { id: "png", label: "PNG", extensions: ["png"], mime: "image/png", kind: "image" },
  jpg: { id: "jpg", label: "JPG", extensions: ["jpg", "jpeg"], mime: "image/jpeg", kind: "image" },
  webp: { id: "webp", label: "WEBP", extensions: ["webp"], mime: "image/webp", kind: "image" },
  svg: { id: "svg", label: "SVG", extensions: ["svg"], mime: "image/svg+xml", kind: "image" },
  pdf: { id: "pdf", label: "PDF", extensions: ["pdf"], mime: "application/pdf", kind: "pdf" },
  docx: { id: "docx", label: "DOCX", extensions: ["docx"], mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "office" },
  xlsx: { id: "xlsx", label: "XLSX", extensions: ["xlsx"], mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "office" },
  pptx: { id: "pptx", label: "PPTX", extensions: ["pptx"], mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "office" },
  doc: { id: "doc", label: "DOC", extensions: ["doc"], mime: "application/msword", kind: "office" },
  xls: { id: "xls", label: "XLS", extensions: ["xls"], mime: "application/vnd.ms-excel", kind: "office" },
  ppt: { id: "ppt", label: "PPT", extensions: ["ppt"], mime: "application/vnd.ms-powerpoint", kind: "office" },
  txt: { id: "txt", label: "TXT", extensions: ["txt"], mime: "text/plain;charset=utf-8", kind: "text" },
  md: { id: "md", label: "MD", extensions: ["md", "markdown"], mime: "text/markdown;charset=utf-8", kind: "text" },
  csv: { id: "csv", label: "CSV", extensions: ["csv"], mime: "text/csv;charset=utf-8", kind: "data" },
  json: { id: "json", label: "JSON", extensions: ["json"], mime: "application/json;charset=utf-8", kind: "data" },
  html: { id: "html", label: "HTML", extensions: ["html"], mime: "text/html;charset=utf-8", kind: "text" },
};

export const CONVERSION_TOOLS = [
  "sharpRaster",
  "canvasImagePdf",
  "pdfjsRaster",
  "pdfjsText",
  "officeOxideModern",
  "officeOxideText",
  "sheetjsWorkbook",
  "canvasTextPdf",
  "docxTextDocument",
  "officeOxideTextPresentation",
  "structuredTextMarkup",
] as const;

export type ConversionTool = (typeof CONVERSION_TOOLS)[number];

export const CONVERSION_NOTES = [
  "raster",
  "svgRaster",
  "imagePdf",
  "pdfImages",
  "pdfImagesZip",
  "pdfText",
  "officeModern",
  "officeText",
  "workbook",
  "workbookZip",
  "textPdf",
  "docx",
  "pptx",
  "markup",
  "jsonText",
] as const;

export type ConversionNote = (typeof CONVERSION_NOTES)[number];

export type ConversionSpec = {
  from: InputFormatId;
  to: FormatId;
  tool: ConversionTool;
  note: ConversionNote;
};

const route = (from: InputFormatId, to: FormatId, tool: ConversionTool, note: ConversionNote): ConversionSpec => ({ from, to, tool, note });

/* 72 routes. Legacy Office is accepted as INPUT only. Raster → SVG is intentionally absent:
 * embedding a bitmap in an SVG wrapper is not vectorisation and would be a dishonest conversion. */
export const CONVERSIONS: readonly ConversionSpec[] = [
  // PNG / JPG / WEBP — real raster re-encoding, or one computed PDF page.
  route("png", "jpg", "sharpRaster", "raster"),
  route("png", "webp", "sharpRaster", "raster"),
  route("png", "pdf", "canvasImagePdf", "imagePdf"),
  route("jpg", "png", "sharpRaster", "raster"),
  route("jpg", "webp", "sharpRaster", "raster"),
  route("jpg", "pdf", "canvasImagePdf", "imagePdf"),
  route("webp", "png", "sharpRaster", "raster"),
  route("webp", "jpg", "sharpRaster", "raster"),
  route("webp", "pdf", "canvasImagePdf", "imagePdf"),

  // SVG is rasterised. Scripts, animation and interactivity do not survive.
  route("svg", "png", "sharpRaster", "svgRaster"),
  route("svg", "jpg", "sharpRaster", "svgRaster"),
  route("svg", "webp", "sharpRaster", "svgRaster"),
  route("svg", "pdf", "canvasImagePdf", "svgRaster"),

  // PDF — rendered pages, or extraction of an existing text layer. Never OCR.
  route("pdf", "png", "pdfjsRaster", "pdfImages"),
  route("pdf", "jpg", "pdfjsRaster", "pdfImages"),
  route("pdf", "webp", "pdfjsRaster", "pdfImages"),
  route("pdf", "txt", "pdfjsText", "pdfText"),
  route("pdf", "md", "pdfjsText", "pdfText"),
  route("pdf", "html", "pdfjsText", "pdfText"),
  route("pdf", "docx", "docxTextDocument", "docx"),
  route("pdf", "pptx", "officeOxideTextPresentation", "pptx"),

  // Word — old binary DOC can become modern DOCX; the reverse is not advertised.
  route("doc", "docx", "officeOxideModern", "officeModern"),
  route("doc", "txt", "officeOxideText", "officeText"),
  route("doc", "md", "officeOxideText", "officeText"),
  route("doc", "html", "officeOxideText", "officeText"),
  route("doc", "pdf", "canvasTextPdf", "textPdf"),
  route("docx", "txt", "officeOxideText", "officeText"),
  route("docx", "md", "officeOxideText", "officeText"),
  route("docx", "html", "officeOxideText", "officeText"),
  route("docx", "pdf", "canvasTextPdf", "textPdf"),

  // Excel — values can be exported; a multi-sheet CSV result is a ZIP of real CSV files.
  route("xls", "xlsx", "officeOxideModern", "officeModern"),
  route("xls", "csv", "sheetjsWorkbook", "workbook"),
  route("xls", "json", "sheetjsWorkbook", "workbook"),
  route("xls", "txt", "officeOxideText", "officeText"),
  route("xls", "md", "officeOxideText", "officeText"),
  route("xls", "html", "officeOxideText", "officeText"),
  route("xls", "pdf", "canvasTextPdf", "textPdf"),
  route("xlsx", "csv", "sheetjsWorkbook", "workbook"),
  route("xlsx", "json", "sheetjsWorkbook", "workbook"),
  route("xlsx", "txt", "officeOxideText", "officeText"),
  route("xlsx", "md", "officeOxideText", "officeText"),
  route("xlsx", "html", "officeOxideText", "officeText"),
  route("xlsx", "pdf", "canvasTextPdf", "textPdf"),

  // PowerPoint — text is extracted or rebuilt; the original visual design is not promised.
  route("ppt", "pptx", "officeOxideModern", "officeModern"),
  route("ppt", "txt", "officeOxideText", "officeText"),
  route("ppt", "md", "officeOxideText", "officeText"),
  route("ppt", "html", "officeOxideText", "officeText"),
  route("ppt", "pdf", "canvasTextPdf", "textPdf"),
  route("pptx", "txt", "officeOxideText", "officeText"),
  route("pptx", "md", "officeOxideText", "officeText"),
  route("pptx", "html", "officeOxideText", "officeText"),
  route("pptx", "pdf", "canvasTextPdf", "textPdf"),

  // Plain text and Markdown — new documents, not renamed input bytes.
  route("txt", "html", "structuredTextMarkup", "markup"),
  route("txt", "pdf", "canvasTextPdf", "textPdf"),
  route("txt", "docx", "docxTextDocument", "docx"),
  route("txt", "pptx", "officeOxideTextPresentation", "pptx"),
  route("md", "txt", "structuredTextMarkup", "markup"),
  route("md", "html", "structuredTextMarkup", "markup"),
  route("md", "pdf", "canvasTextPdf", "textPdf"),
  route("md", "docx", "docxTextDocument", "docx"),
  route("md", "pptx", "officeOxideTextPresentation", "pptx"),

  // CSV — a workbook, JSON records, a real table, or a repaginated PDF.
  route("csv", "xlsx", "sheetjsWorkbook", "workbook"),
  route("csv", "json", "sheetjsWorkbook", "workbook"),
  route("csv", "md", "structuredTextMarkup", "markup"),
  route("csv", "html", "structuredTextMarkup", "markup"),
  route("csv", "pdf", "canvasTextPdf", "textPdf"),

  // JSON is parsed and validated before any output is produced.
  route("json", "xlsx", "sheetjsWorkbook", "workbook"),
  route("json", "csv", "sheetjsWorkbook", "workbook"),
  route("json", "txt", "structuredTextMarkup", "jsonText"),
  route("json", "md", "structuredTextMarkup", "markup"),
  route("json", "html", "structuredTextMarkup", "markup"),
  route("json", "pdf", "canvasTextPdf", "textPdf"),
] as const;

export const OUTPUT_FORMAT_IDS: FormatId[] = [...new Set(CONVERSIONS.map((entry) => entry.to))];

export function targetsFor(from: InputFormatId): ConversionSpec[] {
  return CONVERSIONS.filter((entry) => entry.from === from);
}

export function getConversion(from: FormatId, to: FormatId): ConversionSpec | undefined {
  return CONVERSIONS.find((entry) => entry.from === from && entry.to === to);
}

export function formatFromName(name: string): InputFormatId | null {
  const extension = name.toLowerCase().split(".").pop() ?? "";
  return INPUT_FORMAT_IDS.find((id) => FORMATS[id].extensions.includes(extension)) ?? null;
}

export const ACCEPT_EXTENSIONS = INPUT_FORMAT_IDS.flatMap((id) => FORMATS[id].extensions.map((extension) => `.${extension}`)).join(",");

export function safeBaseName(name: string): string {
  const withoutExtension = name.replace(/\.[^.]+$/, "");
  const cleaned = withoutExtension
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f/\\]+/g, " ")
    .replace(/[^\p{L}\p{N} _.-]+/gu, "")
    .trim()
    .slice(0, 80);
  return cleaned || "zin-convert";
}
