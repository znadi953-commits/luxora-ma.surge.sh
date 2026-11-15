/* Binary helpers shared by the RE (reverse-engineering) analysers: a byte reader that never
   throws, hashes (Web Crypto for SHA, a small MD5 for completeness), printable-string
   extraction, Shannon entropy and a hexdump. Pure TypeScript, no native tools — so the whole
   lab runs inside a Vercel function. */

export class Reader {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  offset = 0;

  constructor(bytes: Uint8Array, offset = 0) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.offset = offset;
  }

  get size(): number {
    return this.bytes.byteLength;
  }

  has(count: number): boolean {
    return this.offset + count <= this.size;
  }

  u8(at = this.offset): number {
    if (at < 0 || at >= this.size) return 0;
    return this.bytes[at];
  }

  u16(at = this.offset, little = true): number {
    if (at + 2 > this.size) return 0;
    return this.view.getUint16(at, little);
  }

  u32(at = this.offset, little = true): number {
    if (at + 4 > this.size) return 0;
    return this.view.getUint32(at, little);
  }

  u64(at = this.offset, little = true): number {
    if (at + 8 > this.size) return 0;
    const value = this.view.getBigUint64(at, little);
    // files bigger than 2^53 do not exist here
    return Number(value > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : value);
  }

  i32(at = this.offset, little = true): number {
    if (at + 4 > this.size) return 0;
    return this.view.getInt32(at, little);
  }

  ascii(at: number, length: number): string {
    const end = Math.min(at + length, this.size);
    let text = "";
    for (let index = Math.max(0, at); index < end; index++) {
      const byte = this.bytes[index];
      text += byte >= 32 && byte < 127 ? String.fromCharCode(byte) : byte === 0 ? "" : ".";
    }
    return text;
  }

  utf8(at: number, length: number): string {
    const end = Math.min(at + length, this.size);
    if (at < 0 || end <= at) return "";
    return new TextDecoder("utf-8", { fatal: false }).decode(this.bytes.subarray(at, end));
  }

  cstring(at: number, max = 256): string {
    let text = "";
    for (let index = at; index < Math.min(at + max, this.size); index++) {
      const byte = this.bytes[index];
      if (byte === 0) break;
      text += byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".";
    }
    return text;
  }

  slice(at: number, length: number): Uint8Array {
    return this.bytes.subarray(Math.max(0, at), Math.min(at + length, this.size));
  }

  find(needle: Uint8Array, from = 0, limit = this.size): number {
    outer: for (let index = Math.max(0, from); index + needle.length <= Math.min(limit, this.size); index++) {
      for (let inner = 0; inner < needle.length; inner++) {
        if (this.bytes[index + inner] !== needle[inner]) continue outer;
      }
      return index;
    }
    return -1;
  }

  findAll(needle: Uint8Array, limit = 50): number[] {
    const hits: number[] = [];
    let at = 0;
    while (hits.length < limit) {
      const found = this.find(needle, at);
      if (found < 0) break;
      hits.push(found);
      at = found + Math.max(1, needle.length);
    }
    return hits;
  }
}

export function hex(value: number, width = 2): string {
  return value.toString(16).toUpperCase().padStart(width, "0");
}

export function hexBytes(bytes: Uint8Array, limit = 32): string {
  const shown = Array.from(bytes.subarray(0, limit), (byte) => hex(byte));
  return shown.join(" ") + (bytes.length > limit ? " …" : "");
}

export function hexdump(bytes: Uint8Array, limit = 256, base = 0): string[] {
  const lines: string[] = [];
  for (let offset = 0; offset < Math.min(bytes.length, limit); offset += 16) {
    const chunk = bytes.subarray(offset, Math.min(offset + 16, bytes.length, limit));
    const bytesPart = Array.from(chunk, (byte) => hex(byte)).join(" ").padEnd(47, " ");
    const asciiPart = Array.from(chunk, (byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".")).join("");
    lines.push(`${hex(base + offset, 8).toLowerCase()}  ${bytesPart}  |${asciiPart}|`);
  }
  return lines;
}

/* ── hashes ─────────────────────────────────────────────────────────────────────── */

/** MD5 (RFC 1321) — Web Crypto has no MD5, and hashes are the first thing anyone checks. */
export function md5(input: Uint8Array): string {
  const shift = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16,
    23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const table = new Int32Array(64);
  for (let index = 0; index < 64; index++) table[index] = Math.floor(Math.abs(Math.sin(index + 1)) * 4294967296) | 0;

  const length = input.length;
  const withPadding = ((length + 8) >>> 6) + 1;
  const words = new Int32Array(withPadding * 16);
  for (let index = 0; index < length; index++) words[index >> 2] |= input[index] << ((index % 4) * 8);
  words[length >> 2] |= 0x80 << ((length % 4) * 8);
  words[withPadding * 16 - 2] = length * 8;

  let a = 0x67452301;
  let b = 0xefcdab89 | 0;
  let c = 0x98badcfe | 0;
  let d = 0x10325476;

  for (let block = 0; block < withPadding; block++) {
    const a0 = a;
    const b0 = b;
    const c0 = c;
    const d0 = d;
    for (let index = 0; index < 64; index++) {
      let f: number;
      let g: number;
      if (index < 16) {
        f = (b & c) | (~b & d);
        g = index;
      } else if (index < 32) {
        f = (d & b) | (~d & c);
        g = (5 * index + 1) % 16;
      } else if (index < 48) {
        f = b ^ c ^ d;
        g = (3 * index + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * index) % 16;
      }
      const temp = d;
      d = c;
      c = b;
      const sum = (a + f + table[index] + words[block * 16 + g]) | 0;
      b = (b + ((sum << shift[index]) | (sum >>> (32 - shift[index])))) | 0;
      a = temp;
    }
    a = (a + a0) | 0;
    b = (b + b0) | 0;
    c = (c + c0) | 0;
    d = (d + d0) | 0;
  }

  const out = new Uint8Array(16);
  [a, b, c, d].forEach((word, index) => {
    for (let byte = 0; byte < 4; byte++) out[index * 4 + byte] = (word >>> (byte * 8)) & 0xff;
  });
  return Array.from(out, (byte) => hex(byte)).join("").toLowerCase();
}

export type HashRow = { name: string; value: string };

export async function hashes(bytes: Uint8Array): Promise<HashRow[]> {
  const rows: HashRow[] = [{ name: "md5", value: md5(bytes) }];
  const algorithms: [string, string][] = [
    ["sha1", "SHA-1"],
    ["sha256", "SHA-256"],
    ["sha512", "SHA-512"],
  ];
  for (const [label, algorithm] of algorithms) {
    try {
      const digest = await crypto.subtle.digest(algorithm, bytes as unknown as ArrayBuffer);
      rows.push({ name: label, value: Array.from(new Uint8Array(digest), (byte) => hex(byte)).join("").toLowerCase() });
    } catch {
      /* an old runtime without this algorithm */
    }
  }
  return rows;
}

/* ── strings ───────────────────────────────────────────────────────────────────── */

export type FoundString = { offset: number; text: string; wide: boolean };

/** Printable runs: ASCII/UTF-8 (≥ `min` characters) and UTF-16LE ("wide") ones. */
export function strings(bytes: Uint8Array, min = 4, limit = 400): FoundString[] {
  const found: FoundString[] = [];
  let run = "";
  let start = 0;
  for (let index = 0; index < bytes.length; index++) {
    const byte = bytes[index];
    const printable = (byte >= 32 && byte < 127) || byte === 9;
    if (printable) {
      if (!run) start = index;
      run += String.fromCharCode(byte);
    } else {
      if (run.length >= min) found.push({ offset: start, text: run, wide: false });
      run = "";
      if (found.length > limit * 4) break;
    }
  }
  if (run.length >= min) found.push({ offset: start, text: run, wide: false });

  /* UTF-16LE: byte, 0, byte, 0 — Windows and .NET binaries are full of these */
  let wideRun = "";
  let wideStart = 0;
  for (let index = 0; index + 1 < bytes.length; index += 2) {
    const low = bytes[index];
    const high = bytes[index + 1];
    if (low >= 32 && low < 127 && high === 0) {
      if (!wideRun) wideStart = index;
      wideRun += String.fromCharCode(low);
    } else {
      if (wideRun.length >= min) found.push({ offset: wideStart, text: wideRun, wide: true });
      wideRun = "";
      if (found.length > limit * 6) break;
    }
  }
  if (wideRun.length >= min) found.push({ offset: wideStart, text: wideRun, wide: true });

  return found.sort((left, right) => left.offset - right.offset).slice(0, limit);
}

/* ── entropy ───────────────────────────────────────────────────────────────────── */

export function entropy(bytes: Uint8Array): number {
  if (!bytes.length) return 0;
  const counts = new Array<number>(256).fill(0);
  for (const byte of bytes) counts[byte]++;
  let value = 0;
  for (const count of counts) {
    if (!count) continue;
    const p = count / bytes.length;
    value -= p * Math.log2(p);
  }
  return value;
}

export type EntropyBlock = { offset: number; value: number };

/** Entropy per block — packed or encrypted regions stand out at ~7.9 bits per byte. */
export function entropyMap(bytes: Uint8Array, blockSize = 256, limit = 4096): EntropyBlock[] {
  const blocks: EntropyBlock[] = [];
  const count = Math.min(Math.ceil(bytes.length / blockSize), limit);
  for (let index = 0; index < count; index++) {
    const start = index * blockSize;
    blocks.push({ offset: start, value: entropy(bytes.subarray(start, start + blockSize)) });
  }
  return blocks;
}

export function entropyBar(value: number): string {
  const filled = Math.round((value / 8) * 24);
  return "█".repeat(filled) + "·".repeat(24 - filled);
}

/** A crude but honest verdict on what a high entropy means for a whole file. */
export function entropyVerdict(value: number): string {
  if (value < 3) return "mostly padding or plain text";
  if (value < 5) return "text, tables or code — a normal file";
  if (value < 6.8) return "mixed — some compressed or media data, some structure";
  if (value < 7.5) return "compressed, or compressed and encrypted (a normal archive or installer)";
  return "packed or encrypted — unpack it before you believe any string you see";
}
