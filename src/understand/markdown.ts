/* Anything a person has → Markdown. One function, no key, no binary, no cloud.
 *
 * The studio's rule is that a tool must really work on a free plan. So this file leans on what is
 * already here (the PDF text reader in src/study/pdf.ts, node's own zlib) and on small parsers
 * written beside it (src/understand/office.ts). Nothing is sent to a service; the bytes never
 * leave the request.
 *
 * What it reads:
 *   .docx .xlsx .pptx   real Word / Excel / PowerPoint (Office 2007 and later)
 *   .pdf                text-based PDFs — the same reader /study uses
 *   .html .htm          the page's own headings, lists, links, tables
 *   .csv .tsv           a Markdown table
 *   .json .md .txt      as it is (JSON gets a fenced block)
 *   .doc .xls .ppt      the old binary formats: not readable here, and it says so plainly
 */

import { pdfText } from "@/study/pdf";

import { docxToMarkdown, pptxToMarkdown, xlsxToMarkdown } from "./office";

export type ReadResult = {
  markdown: string;
  kind: string;
  chars: number;
  /** what was left out, said before the client asks */
  note?: string;
  /** the first line, so a list can show what the document was about */
  title?: string;
};

const TEXTUAL = /\.(txt|md|markdown|log|json|yml|yaml|sql|ts|tsx|js|jsx|py|css|xml|srt|vtt|ini)$/i;

const decodeText = (bytes: Uint8Array): string => {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  /* UTF-8 unless the bytes say otherwise; a UTF-16 file starts with FF FE or FE FF */
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString("utf16le");
  if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.from(buffer.subarray(2));
    swapped.swap16();
    return swapped.toString("utf16le");
  }
  return buffer.toString("utf8");
};

function csvToMarkdown(text: string, delimiter?: string): string {
  const body = text.replace(/\r\n?/g, "\n").trim();
  const firstLine = body.split("\n")[0] ?? "";
  const cut = delimiter ?? (firstLine.includes("\t") ? "\t" : firstLine.split(",").length >= firstLine.split(";").length ? "," : ";");
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  for (let at = 0; at < body.length; at++) {
    const char = body[at]!;
    if (quoted) {
      if (char === '"' && body[at + 1] === '"') {
        cell += '"';
        at++;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === cut) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell);
  rows.push(row);
  const clean = rows.filter((line) => line.some((value) => value.trim())).slice(0, 400);
  if (!clean.length) throw new Error("The table is empty.");
  const width = Math.max(...clean.map((line) => line.length));
  const line = (values: string[]) =>
    `| ${Array.from({ length: width }, (_, at) => (values[at] ?? "").trim().replace(/\|/g, "\\|")).join(" | ")} |`;
  return `${line(clean[0]!)}\n| ${Array.from({ length: width }, () => "---").join(" | ")} |\n${clean.slice(1).map(line).join("\n")}`;
}

function htmlToMarkdown(html: string): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|tr|h[1-6]|blockquote|pre)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<h([1-6])[^>]*>/gi, (_, level: string) => `${"#".repeat(Number(level))} `)
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) => `[${text.replace(/<[^>]+>/g, "")}](${href})`)
    .replace(/<(strong|b)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "_$2_")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<[^>]+>/g, "");
  return body
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

/** Is this a ZIP-based Office file? The bytes know, whatever the name says. */
function officeKind(bytes: Uint8Array): "docx" | "xlsx" | "pptx" | null {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return null;
  const probe = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).subarray(0, 4_000).toString("latin1");
  if (probe.includes("word/")) return "docx";
  if (probe.includes("xl/")) return "xlsx";
  if (probe.includes("ppt/")) return "pptx";
  return null;
}

export function toMarkdown(name: string, bytes: Uint8Array): ReadResult {
  const lower = name.toLowerCase();
  const zipKind = officeKind(bytes);

  if (zipKind === "docx") return finish(docxToMarkdown(bytes));
  if (zipKind === "xlsx") return finish(xlsxToMarkdown(bytes));
  if (zipKind === "pptx") return finish(pptxToMarkdown(bytes));

  /* a ZIP that is not Office: a .pages/.odt/.epub also starts with PK */
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && /\.(odt|pages|epub|zip|numbers|key)$/i.test(lower)) {
    throw new Error("This is a package (.odt/.pages/.epub/.zip), not a Word, Excel or PowerPoint file. Export it as .docx or .pdf first.");
  }

  if (lower.endsWith(".pdf") || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    const pdf = pdfText(bytes);
    if (!pdf.ok) throw new Error(pdf.error);
    if (pdf.chars < 40) throw new Error("This PDF has almost no text in it — it looks like a scan (a picture of pages). Nothing can be read out of it without an OCR engine, and there is no free one here.");
    return finish({ markdown: pdf.text.replace(/\n{3,}/g, "\n\n").trim(), kind: "pdf", note: `${pdf.pages} page(s) · ${pdf.note}` });
  }

  if (lower.endsWith(".csv")) return finish({ markdown: csvToMarkdown(decodeText(bytes)), kind: "csv" });
  if (lower.endsWith(".tsv")) return finish({ markdown: csvToMarkdown(decodeText(bytes), "\t"), kind: "tsv" });
  if (/\.(html|htm)$/i.test(lower)) return finish({ markdown: htmlToMarkdown(decodeText(bytes)), kind: "html" });
  if (lower.endsWith(".json")) {
    const text = decodeText(bytes);
    try {
      const pretty = JSON.stringify(JSON.parse(text), null, 2);
      return finish({ markdown: `\`\`\`json\n${pretty.slice(0, 60_000)}\n\`\`\``, kind: "json" });
    } catch {
      return finish({ markdown: `\`\`\`json\n${text.slice(0, 60_000)}\n\`\`\``, kind: "json", note: "the file is not valid JSON; it is shown as it is" });
    }
  }
  if (TEXTUAL.test(lower)) {
    const text = decodeText(bytes);
    return finish({ markdown: text.replace(/\r\n?/g, "\n").trim(), kind: (/\.[a-z0-9]+$/i.exec(lower)?.[0] ?? "text").slice(1) });
  }

  if (/\.(doc|xls|ppt)$/i.test(lower)) {
    throw new Error("This is the old binary Office format (.doc/.xls/.ppt), which has no XML inside to read. Open it and save it as .docx/.xlsx/.pptx — or export a PDF — and it will read.");
  }

  /* last resort: it may be text with an odd name */
  const text = decodeText(bytes);
  const printable = [...text.slice(0, 2_000)].filter((char) => char === "\n" || char === "\t" || char >= " ").length;
  if (printable / Math.max(1, text.slice(0, 2_000).length) > 0.92) return finish({ markdown: text.slice(0, 200_000).trim(), kind: "text" });
  throw new Error("This file is not text, and it is not a .docx/.xlsx/.pptx/.pdf. Nothing here can read it.");
}

function finish(doc: { markdown: string; kind: string; note?: string }): ReadResult {
  const markdown = doc.markdown.trim();
  if (markdown.length < 2) throw new Error("The document was read, but there is no text in it.");
  const title =
    /^#{1,6}\s+(.+)$/m.exec(markdown)?.[1]?.slice(0, 120) ??
    /* a table's first header cell is a fair name for a CSV */
    (/^\|\s*([^|]+?)\s*\|/m.exec(markdown)?.[1]?.slice(0, 120)) ??
    markdown.split("\n").find((line) => line.trim() && !line.startsWith("|"))?.slice(0, 120) ??
    "";
  return { markdown, kind: doc.kind, chars: markdown.length, note: doc.note, title: title.replace(/[*_`]/g, "").trim() };
}

/** Crawl-ready text for the chat: no Markdown noise, just what the model needs to answer. */
export function plainText(markdown: string, limit = 60_000): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\|?[-: ]{3,}\|/g, "")
    .replace(/\|/g, " ")
    .replace(/[*_`>]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, limit);
}
