import type { Line } from "@/tools/types";

import { entropy, entropyBar, entropyMap, entropyVerdict, hashes, hex, hexBytes, hexdump, Reader, strings } from "./bytes";
import { parseDex } from "./dex";
import { parseElf, parseImage, parseMacho, parsePe, parsePyc, parseWasm, parseZip, type FormatReport } from "./formats";
import { parsePcap } from "./pcap";
import { analyseJavaScript } from "./javascript";

/* The RE lab's engine: identify a file, hash it, pull its strings, measure its entropy, dump
   its hex, parse its format headers, and — for JavaScript — find the libraries, hosts and
   secrets inside. Everything is static analysis on bytes we already hold: no execution, no
   network, nothing to install. REA (morluto/rea, MIT) is the model for what gets reported. */

export type ReaInput = {
  name: string;
  bytes: Uint8Array;
  /** where the bytes came from, for the report's first line */
  origin: string;
};

export type ReaOptions = {
  strings?: boolean;
  entropy?: boolean;
  hex?: boolean;
  hashes?: boolean;
  format?: boolean;
  js?: boolean;
  iocs?: boolean;
};

export const DEFAULT_OPTIONS: Required<ReaOptions> = {
  strings: true,
  entropy: true,
  hex: true,
  hashes: true,
  format: true,
  js: true,
  iocs: true,
};

export type ReaReport = {
  name: string;
  size: number;
  format: string;
  lines: Line[];
  /** 0–100: how interesting the file is for a reverse engineer (packing, secrets, oddities) */
  score: number;
  /** the one-line answer: what this file is */
  verdict: string;
};

/* ── identification ─────────────────────────────────────────────────────────────── */

type Magic = { offset: number; bytes: number[]; name: string; note?: string };

const MAGIC: Magic[] = [
  { offset: 0, bytes: [0x7f, 0x45, 0x4c, 0x46], name: "ELF binary (Linux)" },
  { offset: 0, bytes: [0x64, 0x65, 0x78, 0x0a], name: "Dalvik executable (classes.dex)" },
  { offset: 0, bytes: [0xd4, 0xc3, 0xb2, 0xa1], name: "pcap packet capture" },
  { offset: 0, bytes: [0xa1, 0xb2, 0xc3, 0xd4], name: "pcap packet capture (big endian)" },
  { offset: 0, bytes: [0x0a, 0x0d, 0x0d, 0x0a], name: "pcapng packet capture" },
  { offset: 0, bytes: [0x4d, 0x3c, 0xb2, 0xa1], name: "pcap packet capture (nanoseconds)" },
  { offset: 0, bytes: [0x4d, 0x5a], name: "PE / DOS executable (Windows)" },
  { offset: 0, bytes: [0xca, 0xfe, 0xba, 0xbe], name: "Mach-O universal binary (macOS)" },
  { offset: 0, bytes: [0xcf, 0xfa, 0xed, 0xfe], name: "Mach-O 64-bit (macOS, little endian)" },
  { offset: 0, bytes: [0xce, 0xfa, 0xed, 0xfe], name: "Mach-O 32-bit (macOS, little endian)" },
  { offset: 0, bytes: [0x00, 0x61, 0x73, 0x6d], name: "WebAssembly module" },
  { offset: 0, bytes: [0x50, 0x4b, 0x03, 0x04], name: "ZIP archive" },
  { offset: 0, bytes: [0x25, 0x50, 0x44, 0x46], name: "PDF document" },
  { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47], name: "PNG image" },
  { offset: 0, bytes: [0xff, 0xd8, 0xff], name: "JPEG image" },
  { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38], name: "GIF image" },
  { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46], name: "RIFF container (WAV, AVI, WebP)" },
  { offset: 0, bytes: [0x1f, 0x8b], name: "gzip stream" },
  { offset: 0, bytes: [0x42, 0x5a, 0x68], name: "bzip2 stream" },
  { offset: 0, bytes: [0xfd, 0x37, 0x7a, 0x58, 0x5a], name: "xz stream" },
  { offset: 0, bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], name: "7-Zip archive" },
  { offset: 0, bytes: [0x52, 0x61, 0x72, 0x21], name: "RAR archive" },
  { offset: 0, bytes: [0x4f, 0x67, 0x67, 0x53], name: "Ogg stream" },
  { offset: 0, bytes: [0x49, 0x44, 0x33], name: "MP3 audio (ID3)" },
  { offset: 0, bytes: [0x66, 0x74, 0x79, 0x70], name: "MP4 / MOV container", note: "at offset 4" },
  { offset: 0, bytes: [0xd0, 0xcf, 0x11, 0xe0], name: "OLE2 document (legacy Office, MSI)" },
  { offset: 0, bytes: [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65], name: "SQLite database" },
  { offset: 0, bytes: [0x28, 0xb5, 0x2f, 0xfd], name: "Apple zstd-compressed data" },
  { offset: 0, bytes: [0x57, 0x41, 0x56, 0x45], name: "WAVE audio" },
  { offset: 0, bytes: [0x7b, 0x5c, 0x72, 0x74, 0x66], name: "RTF document" },
  { offset: 0, bytes: [0xde, 0xc0, 0x17, 0x0b], name: "Java class / Mach-O fat (big endian)" },
  { offset: 0, bytes: [0x00, 0x00, 0x01, 0x00], name: "Windows icon / cursor" },
  { offset: 0, bytes: [0x49, 0x49, 0x2a, 0x00], name: "TIFF image (little endian)" },
  { offset: 0, bytes: [0x75, 0x73, 0x74, 0x61, 0x72], name: "tar archive", note: "at offset 257" },
];

export function identify(bytes: Uint8Array, fileName = ""): { name: string; note?: string; offset: number } {
  for (const magic of MAGIC) {
    const at = magic.note === "at offset 4" ? 4 : magic.note === "at offset 257" ? 257 : magic.offset;
    if (bytes.length >= at + magic.bytes.length && magic.bytes.every((byte, index) => bytes[at + index] === byte)) {
      return { name: magic.name, note: magic.note, offset: at };
    }
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x05 && bytes[3] === 0x06) return { name: "ZIP archive (empty)", offset: 0 };
  /* Text? Then say which kind. */
  const sample = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096));
  const printable = sample.replace(/[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]/g, "").length;
  if (sample.length && printable / sample.length < 0.05) {
    const trimmed = sample.trim();
    /* The file name is the surest hint; the content heuristics are the fallback. */
    const byName = extensionKind(fileName);
    if (trimmed.startsWith("#!") && /python/i.test(trimmed.slice(0, 80))) return { name: "Python script (UTF-8 text)", offset: 0 };
    if (trimmed.startsWith("#!") && /node/i.test(trimmed.slice(0, 80))) return { name: "Node.js script (UTF-8 text)", offset: 0 };
    if (trimmed.startsWith("#!")) return { name: "Shell script (UTF-8 text)", offset: 0 };
    if (byName && byName !== "Text (UTF-8)") return { name: byName, offset: 0 };
    if (trimmed.startsWith("<?xml")) return { name: "XML document (UTF-8 text)", offset: 0 };
    if (/^[[{]/.test(trimmed) && /^\s*[\[{]\s*["{\[]/.test(trimmed)) return { name: "JSON document (UTF-8 text)", offset: 0 };
    if (/^<(!doctype|html)/i.test(trimmed)) return { name: "HTML document (UTF-8 text)", offset: 0 };
    if (/^(import |export |const |let |function |var |\/\*)/.test(trimmed) || /=>\s*\{/.test(trimmed)) return { name: "JavaScript source (UTF-8 text)", offset: 0 };
    return { name: byName ?? "Text (UTF-8)", offset: 0 };
  }
  return { name: "unknown data", offset: 0 };
}

/** When the bytes are plain text, the file name usually says exactly what it is. */
function extensionKind(fileName: string): string | null {
  const extension = (/\.([a-z0-9]+)$/i.exec(fileName)?.[1] ?? "").toLowerCase();
  const table: Record<string, string> = {
    js: "JavaScript source (UTF-8 text)",
    mjs: "JavaScript module (UTF-8 text)",
    cjs: "JavaScript module (UTF-8 text)",
    jsx: "React/JSX source (UTF-8 text)",
    ts: "TypeScript source (UTF-8 text)",
    tsx: "React/TSX source (UTF-8 text)",
    json: "JSON document (UTF-8 text)",
    html: "HTML document (UTF-8 text)",
    htm: "HTML document (UTF-8 text)",
    xml: "XML document (UTF-8 text)",
    svg: "SVG image (UTF-8 text)",
    css: "Stylesheet (UTF-8 text)",
    map: "Source map (JSON, UTF-8 text)",
    sh: "Shell script (UTF-8 text)",
    py: "Python script (UTF-8 text)",
    php: "PHP script (UTF-8 text)",
    yml: "YAML document (UTF-8 text)",
    yaml: "YAML document (UTF-8 text)",
    md: "Markdown document (UTF-8 text)",
    txt: "Text (UTF-8)",
    csv: "CSV table (UTF-8 text)",
    plist: "Apple plist (XML text)",
    pem: "PEM certificate or key (UTF-8 text)",
    crt: "Certificate (possibly PEM text)",
    pub: "Public key (possibly PEM text)",
    sql: "SQL script (UTF-8 text)",
  };
  return table[extension] ?? null;
}

/** Files appended inside a file: a ZIP inside a JPEG, an ELF inside a PDF, and so on. */
const EMBEDDED: { pattern: Uint8Array; name: string }[] = [
  { pattern: new Uint8Array([0x50, 0x4b, 0x03, 0x04]), name: "ZIP archive" },
  { pattern: new Uint8Array([0x25, 0x50, 0x44, 0x46]), name: "PDF document" },
  { pattern: new Uint8Array([0x7f, 0x45, 0x4c, 0x46]), name: "ELF binary" },
  { pattern: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), name: "JPEG image" },
  { pattern: new Uint8Array([0x1f, 0x8b, 0x08]), name: "gzip stream" },
  { pattern: new Uint8Array([0x00, 0x61, 0x73, 0x6d]), name: "WebAssembly module" },
];

export function embeddedFiles(bytes: Uint8Array, isZip = false): { offset: number; name: string }[] {
  const found: { offset: number; name: string }[] = [];
  for (const { pattern, name } of EMBEDDED) {
    /* Inside a ZIP every entry starts with PK\x03\x04 — that is the archive itself, not a stowaway. */
    if (isZip && name.startsWith("ZIP")) continue;
    const reader = new Reader(bytes);
    for (const offset of reader.findAll(pattern, 4)) {
      if (offset === 0) continue; /* that is the file itself */
      found.push({ offset, name });
      if (found.length >= 12) break;
    }
  }
  return found.sort((left, right) => left.offset - right.offset).slice(0, 12);
}

/** Only the parser whose signature actually matches the header runs — no EOCD guessing. */
function parseBySignature(bytes: Uint8Array, detected: string): FormatReport | null {
  if (/^ELF/.test(detected)) return parseElf(bytes);
  if (/PE \/ DOS|PE executable/i.test(detected)) return parsePe(bytes);
  if (/Mach-O/.test(detected)) return parseMacho(bytes);
  if (/WebAssembly/.test(detected)) return parseWasm(bytes);
  if (/^ZIP/.test(detected)) return parseZip(bytes);
  if (/Dalvik|classes\.dex/.test(detected)) {
    const report = parseDex(bytes);
    if (!report) return null;
    return { format: "Dalvik executable (classes.dex)", facts: report.facts, details: report.details.flatMap((detail) => [detail.title, ...detail.lines]), sections: [] };
  }
  if (/pcap/i.test(detected)) {
    const report = parsePcap(bytes);
    if (!report) return null;
    return { format: report.kind === "pcapng" ? "pcapng packet capture" : "pcap packet capture", facts: report.facts, details: report.details.flatMap((detail) => [detail.title, ...detail.lines]), sections: [] };
  }
  if (/PNG|JPEG|GIF|image/.test(detected)) return parseImage(bytes);
  /* Python bytecode has no printable signature, so it is matched by its magic number table. */
  const pyc = parsePyc(bytes);
  if (pyc) return pyc;
  return parseElf(bytes) ?? parsePe(bytes) ?? parseMacho(bytes) ?? parseWasm(bytes) ?? parseImage(bytes);
}

/* ── the report ────────────────────────────────────────────────────────────────── */

export async function runRea(input: ReaInput, options: ReaOptions = {}): Promise<ReaReport> {
  const settings = { ...DEFAULT_OPTIONS, ...options };
  const { bytes } = input;
  const started = Date.now();

  const identity = identify(bytes, input.name);
  const fmt: FormatReport | null = settings.format ? parseBySignature(bytes, identity.name) : null;
  const formatName = fmt?.format ?? identity.name;
  const isText = /text|script|source|document \(UTF-8/i.test(identity.name) || /JavaScript/.test(identity.name);
  const text = isText ? new TextDecoder("utf-8", { fatal: false }).decode(bytes) : "";

  const lines: Line[] = [
    { k: "title", text: `rea analyse ${input.name}` },
    { k: "sub", text: `${input.origin} · ${bytes.length.toLocaleString("en-US")} bytes · ${formatName}` },
    { k: "sep" },
    { k: "kv", key: "Detected", value: formatName },
    { k: "kv", key: "First bytes", value: hexBytes(bytes, 24) },
  ];

  const allEntropy = entropy(bytes);
  lines.push({ k: "kv", key: "Entropy", value: `${allEntropy.toFixed(3)} bits/byte — ${entropyVerdict(allEntropy)}` });

  let score = 10;
  const notes: string[] = [];

  /* Hashes */
  if (settings.hashes) {
    const rows = await hashes(bytes);
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: "Hashes" });
    for (const row of rows) lines.push({ k: "kv", key: row.name, value: row.value });
  }

  /* Format facts and their own detail block */
  if (fmt) {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `Structure (${fmt.format})` });
    for (const fact of fmt.facts) lines.push({ k: "kv", key: fact.key, value: fact.value });
    if (fmt.details.length) {
      lines.push({ k: "sep" });
      for (const detail of fmt.details) lines.push({ k: detail.startsWith("  !") ? "warn" : "text", text: detail });
    }
    const packed = fmt.sections.filter((section) => (section.entropy ?? 0) > 7.4);
    if (packed.length) {
      notes.push(`${packed.length} packed/encrypted section${packed.length === 1 ? "" : "s"}`);
      score += 20;
    }
  }

  /* Entropy map — where the compressed parts are, and nothing else. */
  if (settings.entropy && bytes.length > 512) {
    const map = entropyMap(bytes, Math.max(256, Math.ceil(bytes.length / 64)), 64);
    const hot = map.filter((block) => block.value >= 6.5);
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: "Entropy map (blocks of 8+ bits per byte are compressed or encrypted)" });
    if (hot.length) {
      const step = Math.max(1, Math.ceil(hot.length / 24));
      for (const block of hot.filter((_, index) => index % step === 0)) {
        lines.push({ k: block.value > 7.5 ? "warn" : "text", text: `  0x${hex(block.offset, 6).toLowerCase()}  ${block.value.toFixed(2)}  ${entropyBar(block.value)}` });
      }
      if (hot.length > 24) lines.push({ k: "text", text: `  … ${hot.length} high-entropy blocks in total (showing every ${step}${step === 1 ? "st" : "th"})` });
      score += hot.length > map.length / 2 ? 10 : 0;
    } else {
      lines.push({ k: "text", text: "  none — nothing in this file is packed, compressed or encrypted" });
    }
  }

  /* Embedded files: the classic "this JPEG is also a ZIP" trick */
  if (settings.iocs) {
    const inside = embeddedFiles(bytes, /^ZIP/.test(formatName));
    if (inside.length) {
      lines.push({ k: "sep" });
      lines.push({ k: "warn", text: `${inside.length} other file(s) start inside this one — look at them before trusting this file:` });
      for (const item of inside) lines.push({ k: "kv", key: `0x${hex(item.offset, 6).toLowerCase()}`, value: item.name });
      notes.push("files inside the file");
      score += 25;
    }
  }

  /* Strings */
  if (settings.strings) {
    const found = strings(bytes, 5, 300);
    const interesting = found.filter((row) =>
      /https?:\/\/|\.dll$|\.so$|\.exe$|password|passwd|token|secret|api[_-]?key|user(name)?|login|admin|debug|cmd\.exe|powershell|curl |wget |\/bin\/sh|\.php$|\.aspx?$|SELECT |INSERT |BEGIN /i.test(
        row.text,
      ),
    );
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `Strings (${found.length}${found.length >= 300 ? "+" : ""} printable runs, ${found.filter((row) => row.wide).length} UTF-16)` });
    if (interesting.length) {
      lines.push({ k: "ok", text: `${interesting.length} look worth reading first:` });
      for (const row of interesting.slice(0, 40)) {
        lines.push({ k: "kv", key: `0x${hex(row.offset, 6).toLowerCase()}${row.wide ? " w" : ""}`, value: row.text.slice(0, 140) });
      }
      if (interesting.some((row) => /password|passwd|token|secret|api[_-]?key/i.test(row.text))) {
        notes.push("credential-shaped strings");
        score += 20;
      }
    } else {
      lines.push({ k: "text", text: "  none of them mention URLs, credentials, shells or SQL" });
    }
    if (found.length && interesting.length < found.length) {
      lines.push({ k: "text", text: `  the other ${found.length - interesting.length} runs: ${found.filter((row) => !interesting.includes(row)).slice(0, 12).map((row) => row.text.slice(0, 24)).join(" · ")}${found.length > 12 ? " …" : ""}` });
    }
  }

  /* JavaScript, script or JSON-as-text */
  if (settings.js && text && /javascript|script|source|json|html|xml|text/i.test(identity.name)) {
    const looksJs = /function|=>|const |let |var |import |export |<\/script>|require\(/i.test(text);
    if (looksJs || /JavaScript/.test(identity.name)) {
      const js = analyseJavaScript(text);
      lines.push({ k: "sep" });
      lines.push({ k: "text", text: "Code inside" });
      for (const fact of js.facts) lines.push({ k: "kv", key: fact.key, value: fact.value });
      for (const detail of js.details) {
        if (!detail.lines.some((line) => line.trim() && line.trim() !== "none")) continue;
        lines.push({ k: "text", text: detail.title });
        for (const line of detail.lines) lines.push({ k: line.trim().startsWith("!") ? "warn" : "text", text: line });
      }
      if (js.iocs.secrets.length) {
        notes.push(`${js.iocs.secrets.length} secret(s) in the bundle`);
        score += 30;
      }
      if (js.iocs.urls.length > 10) score += 5;
    }
  }

  /* Hexdump last: it is the fallback when nothing else says anything */
  if (settings.hex && bytes.length) {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `First ${Math.min(bytes.length, 192)} bytes` });
    for (const row of hexdump(bytes, 192)) lines.push({ k: "text", text: row });
  }

  /* Verdict */
  const verdict = (() => {
    if (notes.length) return `${formatName} — worth a closer look: ${notes.join(", ")}.`;
    if (allEntropy > 7.5) return `${formatName}, packed or encrypted — unpack it before trusting its strings.`;
    if (fmt) return `${formatName} with ordinary structure — nothing packed, nothing hidden.`;
    if (isText) return `${formatName} — plain text, nothing binary about it.`;
    return `${formatName} — no recognised structure.`;
  })();

  lines.push({ k: "sep" });
  lines.push({ k: "ok", text: verdict });
  lines.push({ k: "foot", text: `— analysed in ${((Date.now() - started) / 1000).toFixed(2)} s · nothing was executed, nothing left this server` });

  return { name: input.name, size: bytes.length, format: formatName, lines, score: Math.min(100, score), verdict };
}

export { hashes };
