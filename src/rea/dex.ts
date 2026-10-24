import { Reader, hex } from "./bytes";

/* Dalvik executables (Android's classes.dex) without baksmali: the header, the string table, the
   type table and the class list — plus the API-ish strings that matter when you triage an APK. */

export type DexReport = {
  facts: { key: string; value: string }[];
  details: { title: string; lines: string[] }[];
};

const NO_INDEX = 0xffffffff;

export function parseDex(bytes: Uint8Array): DexReport | null {
  if (bytes.length < 0x70) return null;
  const reader = new Reader(bytes);
  const magic = reader.utf8(0, 8);
  if (!/^dex\n\d{3}\0$/.test(magic)) return null;
  const version = magic.slice(4, 7);

  const checksum = reader.u32(8, true);
  const fileSize = reader.u32(32, true);
  const headerSize = reader.u32(36, true);
  const endian = reader.u32(40, true);
  const stringIdsSize = reader.u32(56, true);
  const stringIdsOff = reader.u32(60, true);
  const typeIdsSize = reader.u32(64, true);
  const typeIdsOff = reader.u32(68, true);
  const protoIdsSize = reader.u32(72, true);
  const fieldIdsSize = reader.u32(80, true);
  const methodIdsSize = reader.u32(88, true);
  const classDefsSize = reader.u32(96, true);
  const classDefsOff = reader.u32(100, true);
  const dataSize = reader.u32(104, true);
  const dataOff = reader.u32(108, true);

  const uleb = (at: number): { value: number; next: number } => {
    let value = 0;
    let shift = 0;
    let cursor = at;
    for (let index = 0; index < 5 && cursor < bytes.length; index++) {
      const byte = reader.u8(cursor++);
      value |= (byte & 0x7f) << shift;
      if (!(byte & 0x80)) break;
      shift += 7;
    }
    return { value: value >>> 0, next: cursor };
  };

  const stringAt = (index: number): string => {
    if (index >= stringIdsSize || stringIdsOff === 0) return "";
    const offset = reader.u32(stringIdsOff + index * 4, true);
    const { next } = uleb(offset);
    let end = next;
    while (end < bytes.length && bytes[end] !== 0) end++;
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(next, Math.min(end, next + 300)));
  };

  const typeAt = (index: number): string => {
    if (index >= typeIdsSize) return "";
    const stringIndex = reader.u32(typeIdsOff + index * 4, true);
    return stringAt(stringIndex);
  };

  const classes: string[] = [];
  for (let index = 0; index < Math.min(classDefsSize, 3000); index++) {
    const at = classDefsOff + index * 32;
    if (at + 32 > bytes.length) break;
    const typeIndex = reader.u32(at, true);
    if (typeIndex === NO_INDEX) continue;
    const descriptor = typeAt(typeIndex);
    /* a class definition always points at an L…; descriptor, never at a plain string */
    if (!/^L.+;$/.test(descriptor)) continue;
    classes.push(demangle(descriptor));
  }

  const allStrings: string[] = [];
  for (let index = 0; index < Math.min(stringIdsSize, 60_000); index++) allStrings.push(stringAt(index));

  const interesting = allStrings.filter((text) =>
    /https?:\/\/|firebase|amazonaws|api[._-]?key|secret|token|password|supabase|stripe|admob|com\.google\.android\.gms|javax\.crypto|Ljava\/net\/URL|Runtime;->exec|ProcessBuilder|su\b|/i.test(
      text,
    ),
  );

  const native = allStrings.filter((text) => /\.so$/.test(text) || /loadLibrary/.test(text)).slice(0, 20);
  const apis = allStrings.filter((text) => /^L(android|java|javax|kotlin|okhttp3|retrofit2|com\/squareup)\//.test(text)).slice(0, 25);

  return {
    facts: [
      { key: "Version", value: `DEX ${version}` },
      { key: "File size (header)", value: `${fileSize.toLocaleString("en-US")} bytes` },
      { key: "Header", value: `${headerSize} bytes · ${endian === 0x12345678 ? "little endian" : `endian 0x${hex(endian, 8)}`}` },
      { key: "Checksum", value: `adler32 0x${hex(checksum, 8).toLowerCase()}` },
      { key: "Strings", value: stringIdsSize.toLocaleString("en-US") },
      { key: "Types", value: typeIdsSize.toLocaleString("en-US") },
      { key: "Methods", value: methodIdsSize.toLocaleString("en-US") },
      { key: "Fields", value: fieldIdsSize.toLocaleString("en-US") },
      { key: "Prototypes", value: protoIdsSize.toLocaleString("en-US") },
      { key: "Classes", value: classDefsSize.toLocaleString("en-US") },
      { key: "Data section", value: `${dataSize.toLocaleString("en-US")} bytes @ 0x${hex(dataOff, 6).toLowerCase()}` },
    ],
    details: [
      { title: "Classes (baksmali would write these out)", lines: classes.length ? classes.map((name) => `  ${name}`) : ["  no class definitions"] },
      { title: "Android / Java APIs referenced", lines: apis.length ? apis.map((name) => `  ${demangle(name)}`) : ["  none recognised"] },
      { title: "Native libraries", lines: native.length ? native.map((name) => `  ${name}`) : ["  no .so loaded from this dex"] },
      {
        title: "Worth a look",
        lines: interesting.length ? interesting.slice(0, 40).map((text) => `  ${text}`) : ["  no URLs, keys or shell calls in the string table"],
      },
      {
        title: "Next step",
        lines: [
          "  Full decompile on your machine: `apktool d app.apk` then `jadx -d out app.apk`.",
          "  Grep the result for: firebase, https://, apiKey, exec(, loadLibrary.",
        ],
      },
    ],
  };
}

/** Lcom/example/Foo; → com.example.Foo */
function demangle(descriptor: string): string {
  if (!descriptor) return "";
  const trimmed = descriptor.replace(/^L/, "").replace(/;$/, "").replace(/\//g, ".");
  return trimmed || descriptor;
}
