import { inflateSync, inflateRawSync } from "node:zlib";

/* Text out of a PDF, on the server, with nothing installed.

   The study page should take the document people actually have — usually a PDF — not only a link.
   Parsing PDF properly is a lifetime of work; pulling the text out of it is not: the content of a
   page is a compressed stream, and inside it the text sits in (…) strings next to Tj/TJ operators.
   So: read the streams, inflate them with node's zlib (built in), and keep what is text.

   This is honest about its limits: it reads text-based PDFs (Word, Google Docs, LaTeX, browser
   print). A scan — a picture of a page — has no text to pull, and this says so instead of
   returning nonsense. */

/** ASCII85 (what many PDF writers put before the compression) — 5 characters to 4 bytes. */
function ascii85(bytes: Uint8Array): Uint8Array | null {
  const input = Buffer.from(bytes).toString("latin1");
  const body = input.replace(/^[\s\S]*?<~/, "").replace(/~>[\s\S]*$/, "").replace(/\s+/g, "");
  const out: number[] = [];
  let group: number[] = [];
  for (const char of body) {
    if (char === "z" && group.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    const code = char.charCodeAt(0) - 33;
    if (code < 0 || code > 84) continue;
    group.push(code);
    if (group.length === 5) {
      let value = 0;
      for (const digit of group) value = value * 85 + digit;
      out.push((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
      group = [];
    }
  }
  if (group.length > 1) {
    const take = group.length;
    while (group.length < 5) group.push(84);
    let value = 0;
    for (const digit of group) value = value * 85 + digit;
    const bytesOut = [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
    out.push(...bytesOut.slice(0, take - 1));
  }
  return out.length ? new Uint8Array(out) : null;
}

/** The filters named in the object header, in the order they were applied. */
function filtersIn(header: string): string[] {
  const array = /\/Filter\s*\[([^\]]*)\]/.exec(header)?.[1];
  const single = /\/Filter\s*\/(\w+)/.exec(header)?.[1];
  const names = array ? (array.match(/\/(\w+)/g) ?? []).map((name) => name.slice(1)) : single ? [single] : [];
  return names.length ? names : ["FlateDecode"];
}

function decodeStream(bytes: Uint8Array, header: string): Uint8Array | null {
  let current: Uint8Array | null = bytes;
  for (const filter of filtersIn(header)) {
    if (!current) return null;
    try {
      if (filter === "FlateDecode" || filter === "Fl") {
        try {
          current = inflateSync(current);
        } catch {
          /* some writers leave the zlib wrapper off */
          current = inflateRawSync(current);
        }
      } else if (filter === "ASCII85Decode" || filter === "A85") {
        current = ascii85(current);
      } else if (filter === "ASCIIHexDecode" || filter === "AHx") {
        const hex = Buffer.from(current).toString("latin1").replace(/[^0-9A-Fa-f]/g, "");
        const pairs: number[] = [];
        for (let index = 0; index + 1 < hex.length; index += 2) pairs.push(parseInt(hex.slice(index, index + 2), 16));
        current = new Uint8Array(pairs);
      } else {
        /* an image codec (JPX, DCT, CCITT) is never text */
        return null;
      }
    } catch {
      return null;
    }
  }
  return current;
}

function unescapePdfText(raw: string): string {
  return raw
    .replace(/\\([nrtbf])/g, (_, code: string) => ({ n: "\n", r: "\r", t: "\t", b: "", f: "" })[code] ?? " ")
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) => String.fromCharCode(parseInt(octal, 8)))
    .replace(/\\(.)/g, "$1");
}

/** The text of one decoded content stream: the (…) and <…> strings that feed Tj / TJ / ' / ". */
function textOfStream(content: string): string {
  const pieces: string[] = [];
  /* strings inside BT … ET blocks, in order, plus the line breaks that Td, TD and the quote operator imply */
  const blocks = content.match(/BT[\s\S]*?ET/g) ?? [content];
  for (const block of blocks) {
    let line = "";
    const tokens = block.match(/\((?:\\[\s\S]|[^()\\])*\)|<[0-9A-Fa-f\s]+>|T[dD]|T\*|Tj|TJ|'/g) ?? [];
    for (const token of tokens) {
      if (token === "Td" || token === "TD" || token === "T*") {
        if (line.trim()) pieces.push(line.trim());
        line = "";
      } else if (token.startsWith("(")) {
        line += unescapePdfText(token.slice(1, -1));
      } else if (token.startsWith("<") && token.length > 2 && /^[0-9A-Fa-f\s]+$/.test(token.slice(1, -1))) {
        const hex = token.slice(1, -1).replace(/\s+/g, "");
        let text = "";
        for (let index = 0; index + 1 < hex.length; index += 2) {
          const code = parseInt(hex.slice(index, index + 2), 16);
          if (code >= 32 || code === 10) text += String.fromCharCode(code);
        }
        line += text;
      }
    }
    if (line.trim()) pieces.push(line.trim());
  }
  return pieces.join("\n");
}

export type PdfText = { ok: true; text: string; pages: number; chars: number; note: string } | { ok: false; error: string };

export function pdfText(bytes: Uint8Array): PdfText {
  const latin = Buffer.from(bytes).toString("latin1");
  if (!latin.startsWith("%PDF")) return { ok: false, error: "That file is not a PDF." };
  if (/\/Encrypt\b/.test(latin)) {
    return { ok: false, error: "This PDF is protected (a password or an owner lock), so its text cannot be read. Open it, export/print it to a new PDF, and try again." };
  }
  const pages = Math.max(1, (latin.match(/\/Type\s*\/Page\b/g) ?? []).length);

  const chunks: string[] = [];
  const streamPattern = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(latin)) !== null) {
    const start = match.index + match[0].length;
    const end = latin.indexOf("endstream", start);
    if (end === -1) break;
    const header = latin.slice(Math.max(0, match.index - 900), match.index);
    const raw = bytes.subarray(start, end);
    const decoded = decodeStream(raw, header);
    if (!decoded) continue;
    const content = Buffer.from(decoded).toString("latin1");
    if (!/(Tj|TJ)/.test(content)) continue;
    const text = textOfStream(content);
    if (text.trim()) chunks.push(text);
    streamPattern.lastIndex = end + 9;
  }

  const text = chunks
    .join("\n\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 120_000);

  if (text.length < 200) {
    return {
      ok: false,
      error:
        "No readable text in that PDF — it is probably a scan (pictures of pages). Zin does not run OCR; paste the text, or use a PDF your word processor exported.",
    };
  }
  return {
    ok: true,
    text,
    pages,
    chars: text.length,
    note: "Text pulled from the PDF's own content streams; layout, tables and footnotes arrive as plain lines, and a scan has no text at all.",
  };
}
