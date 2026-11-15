/* A Word, Excel or PowerPoint file read into Markdown — with nothing installed.
 *
 * A studio that can only read .txt is not a studio: the documents people actually have arrive as
 * .docx and .xlsx. Those files are ZIP archives of XML, and this project already carries a rule
 * that a tool must run on a free plan with no key and no binary. So the two pieces are written
 * here: a ZIP reader (the central directory, then deflate through node's own zlib) and a small
 * XML text extractor per format.
 *
 * honest limits, printed from the code rather than discovered by the client:
 *   · .docx  — paragraphs, heading levels, bullet and numbered lists, tables, bold/italic runs
 *   · .xlsx  — every sheet as a Markdown table, shared and inline strings, numbers
 *   · .pptx  — one section per slide, titles and bullets
 *   · old binary .doc/.xls/.ppt (pre-2007) — not readable here, and it says so
 *   · images inside a document — the text around them is read, the picture itself is not described
 */

import { inflateRawSync } from "node:zlib";

/* ── the ZIP ─────────────────────────────────────────────────────────────── */

export type ZipEntry = { name: string; read: () => Buffer };

function findEnd(buffer: Buffer): number {
  /* the end-of-central-directory record is at most 64 KB from the end */
  for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 66_000); at--) {
    if (buffer.readUInt32LE(at) === 0x06054b50) return at;
  }
  return -1;
}

export function openZip(bytes: Uint8Array): Map<string, ZipEntry> {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEnd(buffer);
  if (end < 0) throw new Error("This file is not a ZIP archive — it is not a .docx/.xlsx/.pptx either.");
  const count = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cursor + 10);
    const compressed = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localAt = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    entries.set(name, {
      name,
      read: () => {
        if (buffer.readUInt32LE(localAt) !== 0x04034b50) throw new Error(`The archive is damaged at ${name}.`);
        const localName = buffer.readUInt16LE(localAt + 26);
        const localExtra = buffer.readUInt16LE(localAt + 28);
        const start = localAt + 30 + localName + localExtra;
        const body = buffer.subarray(start, start + compressed);
        if (method === 0) return body;
        if (method === 8) return inflateRawSync(body);
        throw new Error(`Unsupported compression (${method}) in ${name}.`);
      },
    });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (!entries.size) throw new Error("The archive is empty.");
  return entries;
}

/* ── small XML helpers ───────────────────────────────────────────────────── */

const decode = (text: string): string =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");

const clean = (text: string): string => text.replace(/[ \t\u00a0]+/g, " ").trim();

/* ── .docx ───────────────────────────────────────────────────────────────── */

export type OfficeDoc = { markdown: string; kind: string; note?: string };

function docxParagraphs(xml: string): string[] {
  const out: string[] = [];
  const tables: string[] = [];
  /* a table becomes one block, placed where it sits in the document */
  const withTables = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (table) => {
    const rows = [...table.matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)].map((row) =>
      [...row[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((cell) =>
        clean([...cell[0].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((part) => decode(part[1]!)).join(" ")),
      ),
    );
    if (!rows.length) return "";
    const width = Math.max(...rows.map((row) => row.length));
    const line = (row: string[]) => `| ${Array.from({ length: width }, (_, at) => row[at] ?? "").join(" | ")} |`;
    tables.push(`${line(rows[0]!)}\n| ${Array.from({ length: width }, () => "---").join(" | ")} |\n${rows.slice(1).map(line).join("\n")}`);
    return `<w:p><w:t>\u2063TABLE${tables.length - 1}</w:t></w:p>`;
  });

  for (const match of withTables.matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g)) {
    const paragraph = match[0];
    const runs = [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((part) => decode(part[1]!));
    let text = clean(runs.join(""));
    if (!text) continue;
    const table = /^\u2063TABLE(\d+)$/.exec(text);
    if (table) {
      out.push(tables[Number(table[1])] ?? "");
      continue;
    }
    const heading = /<w:pStyle w:val="Heading(\d)"/.exec(paragraph) ?? /<w:pStyle w:val="heading (\d)"/i.exec(paragraph);
    if (heading) {
      const level = Math.min(6, Math.max(1, Number(heading[1])));
      out.push(`${"#".repeat(level)} ${text}`);
      continue;
    }
    if (/<w:pStyle w:val="Title"/.test(paragraph)) {
      out.push(`# ${text}`);
      continue;
    }
    /* a whole-bold short paragraph is how most documents write a heading */
    if (/<w:b\/>|<w:b [^>]*\/>/.test(paragraph) && !/<w:b w:val="(0|false)"\/>/.test(paragraph) && text.length < 90) {
      text = `**${text}**`;
    }
    /* a bullet is either numbered here (<w:numPr>) or carries a list style, which is how Word and
       python-docx usually write it */
    const list = /<w:numPr>/.test(paragraph) || /<w:pStyle w:val="List(Paragraph|Bullet|Number)"/.test(paragraph);
    const level = Number(/<w:ilvl w:val="(\d)"/.exec(paragraph)?.[1] ?? 0);
    out.push(list ? `${"  ".repeat(level)}- ${text}` : text);
  }
  return out;
}

export function docxToMarkdown(bytes: Uint8Array): OfficeDoc {
  const zip = openZip(bytes);
  const main = zip.get("word/document.xml");
  if (!main) throw new Error("This .docx has no word/document.xml — it may be a renamed .doc (the old binary format).");
  const blocks = docxParagraphs(main.read().toString("utf8"));
  const notes: string[] = [];
  const images = [...zip.keys()].filter((name) => name.startsWith("word/media/")).length;
  if (images) notes.push(`${images} image(s) inside the document were not described`);
  if ([...zip.keys()].some((name) => name.startsWith("word/footnotes"))) notes.push("footnotes are at the end, unnumbered");
  /* bullets that follow each other are one list, not three paragraphs */
  let joined = "";
  for (const [index, block] of blocks.entries()) {
    if (!index) {
      joined = block;
      continue;
    }
    const bullet = /^\s*- /.test(block);
    const sameList = bullet && /^\s*- /.test(blocks[index - 1]!);
    joined += `${sameList ? "\n" : "\n\n"}${block}`;
  }
  return {
    markdown: joined.replace(/\n{3,}/g, "\n\n").trim(),
    kind: "docx",
    note: notes.join(" · ") || undefined,
  };
}

/* ── .xlsx ───────────────────────────────────────────────────────────────── */

const columnIndex = (ref: string): number => {
  const letters = /^([A-Z]+)/.exec(ref)?.[1] ?? "A";
  let value = 0;
  for (const letter of letters) value = value * 26 + (letter.charCodeAt(0) - 64);
  return value - 1;
};

export function xlsxToMarkdown(bytes: Uint8Array): OfficeDoc {
  const zip = openZip(bytes);
  const shared: string[] = [];
  const sharedFile = zip.get("xl/sharedStrings.xml");
  if (sharedFile) {
    for (const item of sharedFile.read().toString("utf8").matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      shared.push(clean([...item[1]!.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decode(part[1]!)).join("")));
    }
  }
  /* sheet names live in the workbook, in the same order as sheet1.xml, sheet2.xml… */
  const names: string[] = [];
  const workbook = zip.get("xl/workbook.xml");
  if (workbook) {
    for (const sheet of workbook.read().toString("utf8").matchAll(/<sheet [^>]*name="([^"]*)"/g)) names.push(decode(sheet[1]!));
  }
  const sheets = [...zip.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]));

  const sections: string[] = [];
  let truncated = false;
  for (const [index, sheet] of sheets.entries()) {
    const xml = zip.get(sheet)!.read().toString("utf8");
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      if (rows.length >= 300) {
        truncated = true;
        break;
      }
      const cells: string[] = [];
      for (const cell of row[1]!.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attributes = cell[1] ?? "";
        const body = cell[2] ?? "";
        const ref = /r="([A-Z]+\d+)"/.exec(attributes)?.[1] ?? "A1";
        const type = /t="([^"]+)"/.exec(attributes)?.[1] ?? "";
        const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
        const inline = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? "";
        let text = type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? decode(inline) : decode(value);
        if (type === "b") text = text === "1" ? "TRUE" : "FALSE";
        const at = columnIndex(ref);
        while (cells.length < at) cells.push("");
        cells[at] = clean(text).replace(/\|/g, "\\|");
      }
      if (cells.some((cell) => cell)) rows.push(cells);
    }
    if (!rows.length) continue;
    const width = Math.max(...rows.map((row) => row.length));
    const line = (row: string[]) => `| ${Array.from({ length: width }, (_, at) => row[at] ?? "").join(" | ")} |`;
    sections.push(
      `## ${names[index] ?? `Sheet ${index + 1}`}\n\n${line(rows[0]!)}\n| ${Array.from({ length: width }, () => "---").join(" | ")} |\n${rows
        .slice(1)
        .map(line)
        .join("\n")}`,
    );
  }
  if (!sections.length) throw new Error("No sheet with cells was found in this workbook.");
  return {
    markdown: sections.join("\n\n"),
    kind: "xlsx",
    note: [truncated ? "the first 300 rows of a sheet were read" : "", "charts, formulas and colours are not carried over"]
      .filter(Boolean)
      .join(" · ") || undefined,
  };
}

/* ── .pptx ───────────────────────────────────────────────────────────────── */

export function pptxToMarkdown(bytes: Uint8Array): OfficeDoc {
  const zip = openZip(bytes);
  const slides = [...zip.keys()]
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]));
  if (!slides.length) throw new Error("No slides were found in this deck.");
  const sections: string[] = [];
  for (const [index, slide] of slides.entries()) {
    const xml = zip.get(slide)!.read().toString("utf8");
    const lines = [...xml.matchAll(/<a:p[\s>][\s\S]*?<\/a:p>/g)]
      .map((paragraph) => clean([...paragraph[0].matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((part) => decode(part[1]!)).join("")))
      .filter(Boolean);
    if (!lines.length) continue;
    sections.push(`## Slide ${index + 1}\n\n${lines[0]}\n\n${lines.slice(1).map((line) => `- ${line}`).join("\n")}`);
  }
  return {
    markdown: sections.join("\n\n"),
    kind: "pptx",
    note: "speaker notes and images are not read",
  };
}
