import { Reader, entropy, hex } from "./bytes";

/* Format parsers for the RE lab: ELF, PE, Mach-O, WebAssembly, ZIP/APK/JAR and the common
   images. Each one returns plain rows (label → value) and its own detail lines, so the page can
   print a header table the way `readelf`/`objdump`/`dumpbin` would. */

export type FormatReport = {
  format: string;
  /** short facts for the header table */
  facts: { key: string; value: string }[];
  /** longer lines, printed under the format's own heading */
  details: string[];
  /** machine-readable bits the UI can use (arch, sections…) */
  sections: { name: string; offset: number; size: number; entropy?: number }[];
};

const MACHINES: Record<number, string> = {
  0: "No machine",
  2: "SPARC",
  3: "x86 (i386)",
  8: "MIPS",
  20: "PowerPC",
  21: "PowerPC64",
  40: "ARM (32-bit)",
  42: "SuperH",
  50: "IA-64",
  62: "x86-64",
  183: "AArch64 (ARM64)",
  243: "RISC-V",
  247: "BPF",
  258: "LoongArch",
};

const ELF_TYPES: Record<number, string> = {
  0: "NONE",
  1: "REL (relocatable object)",
  2: "EXEC (executable)",
  3: "DYN (shared object / PIE)",
  4: "CORE (core dump)",
};

const ELF_SECTION_TYPES: Record<number, string> = {
  0: "NULL",
  1: "PROGBITS",
  2: "SYMTAB",
  3: "STRTAB",
  4: "RELA",
  8: "NOBITS",
  9: "REL",
  11: "DYNSYM",
  14: "INIT_ARRAY",
  15: "FINI_ARRAY",
};

const PE_MACHINES: Record<number, string> = {
  0x014c: "x86 (i386)",
  0x01c0: "ARM",
  0x01c4: "ARMv7 (Thumb-2)",
  0x8664: "x86-64",
  0xaa64: "AArch64 (ARM64)",
  0x0200: "IA-64",
  0x5032: "RISC-V 32",
  0x5064: "RISC-V 64",
};

const PE_SUBSYSTEMS: Record<number, string> = {
  1: "Native",
  2: "Windows GUI",
  3: "Windows console",
  5: "OS/2 console",
  9: "Windows CE GUI",
  10: "EFI application",
  11: "EFI boot service driver",
  13: "EFI runtime driver",
  14: "Xbox",
  16: "Windows boot application",
};

const PE_CHARACTERISTICS: [number, string][] = [
  [0x0001, "relocations stripped"],
  [0x0002, "executable"],
  [0x0020, "large address aware"],
  [0x0100, "32-bit machine"],
  [0x2000, "DLL"],
];

const PE_DLL_FLAGS: [number, string][] = [
  [0x0020, "high entropy VA"],
  [0x0040, "dynamic base (ASLR)"],
  [0x0100, "NX compatible (DEP)"],
  [0x0400, "no SEH"],
  [0x4000, "control-flow guard"],
];

function peTime(seconds: number): string {
  if (!seconds || seconds < 315532800) return `${seconds} (not set)`;
  return new Date(seconds * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function flags(value: number, table: [number, string][]): string {
  const on = table.filter(([bit]) => (value & bit) === bit).map(([, label]) => label);
  return on.length ? on.join(", ") : "none";
}

/* ── ELF ───────────────────────────────────────────────────────────────────────── */

export function parseElf(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 64 || bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) return null;
  const reader = new Reader(bytes);
  const klass = reader.u8(4) === 2 ? 64 : 32;
  const little = reader.u8(5) !== 2;
  const type = reader.u16(16, little);
  const machine = reader.u16(18, little);
  const version = reader.u32(20, little);
  const entry = klass === 64 ? reader.u64(24, little) : reader.u32(24, little);
  const phoff = klass === 64 ? reader.u64(32, little) : reader.u32(28, little);
  const shoff = klass === 64 ? reader.u64(40, little) : reader.u32(32, little);
  const flagsValue = reader.u32(klass === 64 ? 48 : 36, little);
  const phentsize = reader.u16(klass === 64 ? 54 : 42, little);
  const phnum = reader.u16(klass === 64 ? 56 : 44, little);
  const shentsize = reader.u16(klass === 64 ? 58 : 46, little);
  const shnum = reader.u16(klass === 64 ? 60 : 48, little);
  const shstrndx = reader.u16(klass === 64 ? 62 : 50, little);

  const sections: FormatReport["sections"] = [];
  const details: string[] = [];
  const headerSize = klass === 64 ? 64 : 52;

  /* Section headers first (their names live in the section-header string table). */
  type RawSection = { nameOffset: number; type: number; address: number; offset: number; size: number; flagsValue: number };
  const raw: RawSection[] = [];
  for (let index = 0; index < Math.min(shnum, 96); index++) {
    const at = shoff + index * shentsize;
    if (at + headerSize > bytes.length) break;
    raw.push({
      nameOffset: reader.u32(at, little),
      type: reader.u32(at + 4, little),
      flagsValue: klass === 64 ? reader.u64(at + 8, little) : reader.u32(at + 8, little),
      address: klass === 64 ? reader.u64(at + 16, little) : reader.u32(at + 12, little),
      offset: klass === 64 ? reader.u64(at + 24, little) : reader.u32(at + 16, little),
      size: klass === 64 ? reader.u64(at + 32, little) : reader.u32(at + 20, little),
    });
  }
  const namesAt = raw[shstrndx]?.offset ?? 0;
  const namesSize = raw[shstrndx]?.size ?? 0;
  const names = namesAt && namesSize ? reader.slice(namesAt, namesSize) : new Uint8Array();
  const nameReader = new Reader(names);

  if (raw.length) {
    details.push("Sections (readelf -S)");
    details.push("  Nr  Name                 Type        Address            Size        Entropy");
    raw.forEach((section, index) => {
      const name = names.length ? nameReader.cstring(section.nameOffset, 64) || "—" : `#${index}`;
      const body = section.offset && section.size ? reader.slice(section.offset, section.size) : new Uint8Array();
      const bodyEntropy = body.length ? entropy(body) : 0;
      details.push(
        `  ${String(index).padStart(2, " ")}  ${name.padEnd(20, " ")} ${(ELF_SECTION_TYPES[section.type] ?? `0x${hex(section.type)}`).padEnd(11, " ")} 0x${hex(section.address, 8).toLowerCase().padEnd(12, " ")} 0x${hex(section.size, 6).toLowerCase().padEnd(9, " ")} ${bodyEntropy ? bodyEntropy.toFixed(2) : "—"}`,
      );
      if (section.size) sections.push({ name, offset: section.offset, size: section.size, entropy: bodyEntropy });
    });
  }

  /* Program headers tell you what actually gets mapped at run time. */
  const segments: string[] = [];
  const SEGMENT_TYPES: Record<number, string> = { 1: "LOAD", 2: "DYNAMIC", 3: "INTERP", 4: "NOTE", 6: "PHDR", 7: "TLS", 0x6474e551: "GNU_STACK", 0x6474e552: "GNU_RELRO" };
  for (let index = 0; index < Math.min(phnum, 32); index++) {
    const at = phoff + index * phentsize;
    if (at + 8 > bytes.length) break;
    const kind = reader.u32(at, little);
    const offset = klass === 64 ? reader.u64(at + 8, little) : reader.u32(at + 4, little);
    const vaddr = klass === 64 ? reader.u64(at + 16, little) : reader.u32(at + 8, little);
    const size = klass === 64 ? reader.u64(at + 32, little) : reader.u32(at + 16, little);
    segments.push(`  ${(SEGMENT_TYPES[kind] ?? `0x${hex(kind)}`).padEnd(10, " ")} offset 0x${hex(offset, 6).toLowerCase()}  vaddr 0x${hex(vaddr, 8).toLowerCase()}  size 0x${hex(size, 6).toLowerCase()}`);
  }
  if (segments.length) {
    details.push("", "Segments (readelf -l)");
    details.push(...segments);
  }

  const interpreter = (() => {
    for (let index = 0; index < Math.min(phnum, 32); index++) {
      const at = phoff + index * phentsize;
      if (reader.u32(at, little) !== 3) continue;
      const offset = klass === 64 ? reader.u64(at + 8, little) : reader.u32(at + 4, little);
      return reader.cstring(offset, 200);
    }
    return "";
  })();

  return {
    format: `ELF ${klass}-bit`,
    facts: [
      { key: "Class", value: `ELF${klass} · ${little ? "little" : "big"} endian` },
      { key: "Type", value: `${ELF_TYPES[type] ?? `0x${hex(type)}`}` },
      { key: "Machine", value: MACHINES[machine] ?? `0x${hex(machine, 4)}` },
      { key: "Entry point", value: `0x${hex(entry, 8).toLowerCase()}` },
      { key: "ABI version", value: String(version) },
      { key: "Sections / segments", value: `${shnum} / ${phnum}` },
      ...(interpreter ? [{ key: "Interpreter", value: interpreter }] : []),
      ...(flagsValue ? [{ key: "Flags", value: `0x${hex(flagsValue, 4)}` }] : []),
      ...(bytes.length > 4 && reader.u8(4) === 1 ? [{ key: "Error", value: "not a valid ELF class" }] : []),
    ],
    details,
    sections,
  };
}

/* ── PE ────────────────────────────────────────────────────────────────────────── */

export function parsePe(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 0x40 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) return null;
  const reader = new Reader(bytes);
  const peAt = reader.u32(0x3c, true);
  if (peAt + 24 > bytes.length || reader.u32(peAt, true) !== 0x00004550) return null;

  const machine = reader.u16(peAt + 4, true);
  const sectionCount = reader.u16(peAt + 6, true);
  const stamp = reader.u32(peAt + 8, true);
  const characteristics = reader.u16(peAt + 22, true);
  const optionalAt = peAt + 24;
  const optionalMagic = reader.u16(optionalAt, true);
  const pe32Plus = optionalMagic === 0x20b;
  const entry = reader.u32(optionalAt + 16, true);
  const imageBase = pe32Plus ? reader.u64(optionalAt + 24, true) : reader.u32(optionalAt + 28, true);
  const subsystem = reader.u16(optionalAt + 68, true);
  const dllCharacteristics = reader.u16(optionalAt + 70, true);
  const sectionTableAt = optionalAt + reader.u16(peAt + 20, true);

  const details: string[] = ["Sections (objdump -h)"];
  details.push("  Name        VirtAddr     VirtSize     RawSize      Entropy");
  const sections: FormatReport["sections"] = [];
  const suspicious: string[] = [];
  for (let index = 0; index < Math.min(sectionCount, 64); index++) {
    const at = sectionTableAt + index * 40;
    if (at + 40 > bytes.length) break;
    const name = reader.ascii(at, 8).replace(/\0/g, "").trim() || `#${index}`;
    const virtualSize = reader.u32(at + 8, true);
    const virtualAddress = reader.u32(at + 12, true);
    const rawSize = reader.u32(at + 16, true);
    const rawPointer = reader.u32(at + 20, true);
    const body = rawPointer && rawSize ? reader.slice(rawPointer, rawSize) : new Uint8Array();
    const value = body.length ? entropy(body) : 0;
    details.push(
      `  ${name.padEnd(11, " ")} 0x${hex(virtualAddress, 8).toLowerCase()}  0x${hex(virtualSize, 6).toLowerCase()}   0x${hex(rawSize, 6).toLowerCase()}    ${value ? value.toFixed(2) : "—"}`,
    );
    if (rawSize) sections.push({ name, offset: rawPointer, size: rawSize, entropy: value });
    if (value > 7.4 && !/rsrc|reloc/i.test(name)) suspicious.push(`${name} (entropy ${value.toFixed(2)} — packed or encrypted)`);
  }

  if (suspicious.length) {
    details.push("", "High-entropy sections — a packer or an encrypted payload:");
    details.push(...suspicious.map((line) => `  ! ${line}`));
  }

  /* Imports: the tell for most malware samples and for "which runtime is this?" */
  const importRows: string[] = [];
  const readRva = (rva: number): number => {
    for (let index = 0; index < sections.length; index++) {
      const at = sectionTableAt + index * 40;
      const virtualAddress = reader.u32(at + 12, true);
      const virtualSize = reader.u32(at + 8, true) || reader.u32(at + 16, true);
      if (rva >= virtualAddress && rva < virtualAddress + virtualSize) return reader.u32(at + 20, true) + (rva - virtualAddress);
    }
    return 0;
  };
  const importDirRva = reader.u32(optionalAt + (pe32Plus ? 112 : 96) + 8, true);
  if (importDirRva) {
    let at = readRva(importDirRva);
    for (let index = 0; at && index < 32; index++, at += 20) {
      const nameRva = reader.u32(at + 12, true);
      if (!nameRva) break;
      const nameAt = readRva(nameRva);
      const dll = nameAt ? reader.cstring(nameAt, 64) : "";
      if (!dll) break;
      const thunkRva = reader.u32(at, true);
      const thunkAt = readRva(thunkRva);
      const functions: string[] = [];
      for (let slot = 0; thunkAt && slot < 12; slot++) {
        const value = pe32Plus ? reader.u64(thunkAt + slot * 8, true) : reader.u32(thunkAt + slot * 4, true);
        if (!value) break;
        if (value & (pe32Plus ? 0x8000000000000000 : 0x80000000)) continue;
        const hintAt = readRva(value);
        const fn = hintAt ? reader.cstring(hintAt + 2, 64) : "";
        if (fn) functions.push(fn);
      }
      importRows.push(`  ${dll.padEnd(24, " ")} ${functions.join(", ")}${functions.length === 12 ? ", …" : ""}`);
    }
  }
  if (importRows.length) {
    details.push("", "Imports (objdump -p)");
    details.push(...importRows);
  }

  const overlayAt = sections.reduce((end, section) => Math.max(end, section.offset + section.size), 0);
  const overlay = overlayAt > 0 && bytes.length > overlayAt ? bytes.length - overlayAt : 0;

  return {
    format: `PE ${pe32Plus ? "PE32+" : "PE32"}`,
    facts: [
      { key: "Machine", value: PE_MACHINES[machine] ?? `0x${hex(machine, 4)}` },
      { key: "Type", value: characteristics & 0x2000 ? "DLL" : "executable" },
      { key: "Subsystem", value: PE_SUBSYSTEMS[subsystem] ?? `0x${hex(subsystem, 4)}` },
      { key: "Compiled", value: peTime(stamp) },
      { key: "Entry point", value: `0x${hex(entry, 8).toLowerCase()} (RVA)` },
      { key: "Image base", value: `0x${hex(imageBase, 8).toLowerCase()}` },
      { key: "Sections", value: String(sectionCount) },
      { key: "Characteristics", value: flags(characteristics, PE_CHARACTERISTICS) },
      { key: "DLL flags", value: flags(dllCharacteristics, PE_DLL_FLAGS) },
      ...(importRows.length ? [{ key: "Imported DLLs", value: String(importRows.length) }] : []),
      ...(overlay ? [{ key: "Overlay", value: `${overlay.toLocaleString("en-US")} bytes after the last section (an installer, or an appended payload)` }] : []),
    ],
    details,
    sections,
  };
}

/* ── Mach-O ────────────────────────────────────────────────────────────────────── */

const MACHO_CPUS: Record<number, string> = {
  7: "x86",
  0x01000007: "x86-64",
  12: "ARM",
  0x0100000c: "ARM64",
  0x0200000c: "ARM64e",
  18: "PowerPC",
  0x01000012: "PowerPC64",
};

const MACHO_FILE_TYPES: Record<number, string> = {
  1: "object",
  2: "execute",
  3: "fixed VM library",
  4: "core",
  5: "preload",
  6: "dynamic library (dylib)",
  7: "dynamic linker",
  8: "bundle",
  9: "dylib stub",
  11: "kext bundle",
};

export function parseMacho(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 28) return null;
  const reader = new Reader(bytes);
  const magicBig = reader.u32(0, false);
  const magicLittle = reader.u32(0, true);

  /* FAT: a container of thin slices, big-endian header */
  if (magicBig === 0xcafebabe || magicBig === 0xcafebabf) {
    const count = reader.u32(4, false);
    const details: string[] = ["Universal binary — slices:"];
    const facts: { key: string; value: string }[] = [{ key: "Architectures", value: String(count) }];
    for (let index = 0; index < Math.min(count, 12); index++) {
      const at = 8 + index * (magicBig === 0xcafebabf ? 32 : 20);
      const cpu = reader.u32(at, false);
      const offset = magicBig === 0xcafebabf ? reader.u64(at + 8, false) : reader.u32(at + 8, false);
      const size = magicBig === 0xcafebabf ? reader.u64(at + 16, false) : reader.u32(at + 12, false);
      details.push(`  ${(MACHO_CPUS[cpu] ?? `0x${hex(cpu, 8)}`).padEnd(10, " ")} offset 0x${hex(offset, 6).toLowerCase()}  size 0x${hex(size, 6).toLowerCase()}`);
    }
    return { format: "Mach-O universal", facts, details, sections: [] };
  }

  const is64 = magicLittle === 0xfeedfacf || magicBig === 0xfeedfacf || magicLittle === 0xcffaedfe;
  const isMachO =
    [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe].includes(magicLittle) || [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe].includes(magicBig);
  if (!isMachO) return null;
  const little = magicLittle === 0xfeedface || magicLittle === 0xfeedfacf;

  const cpu = reader.u32(4, little);
  const subCpu = reader.u32(8, little);
  const fileType = reader.u32(12, little);
  const commandCount = reader.u32(16, little);
  const commandsSize = reader.u32(20, little);
  const flagsValue = reader.u32(24, little);

  /* Walk the load commands for the interesting ones: segments and the dylib list. */
  const details: string[] = ["Load commands"];
  let at = is64 ? 32 : 28;
  const sections: FormatReport["sections"] = [];
  let dylibs = 0;
  for (let index = 0; index < Math.min(commandCount, 200) && at + 8 < bytes.length; index++) {
    const command = reader.u32(at, little);
    const size = reader.u32(at + 4, little);
    if (size < 8) break;
    if (command === 0x1 || command === 0x19) {
      const name = reader.cstring(at + 8, 16);
      const vmSize = is64 ? reader.u64(at + (command === 0x19 ? 32 : 24), little) : reader.u32(at + (command === 0x19 ? 28 : 20), little);
      const fileOffset = is64 ? reader.u64(at + (command === 0x19 ? 40 : 32), little) : reader.u32(at + (command === 0x19 ? 32 : 24), little);
      const fileSize = is64 ? reader.u64(at + (command === 0x19 ? 48 : 40), little) : reader.u32(at + (command === 0x19 ? 36 : 28), little);
      details.push(`  ${(command === 0x19 ? "SEGMENT_64" : "SEGMENT").padEnd(12, " ")} ${name.padEnd(16, " ")} vm 0x${hex(vmSize, 6).toLowerCase()}  file 0x${hex(fileOffset, 6).toLowerCase()} +0x${hex(fileSize, 6).toLowerCase()}`);
      if (fileSize) sections.push({ name, offset: fileOffset, size: fileSize, entropy: entropy(reader.slice(fileOffset, fileSize)) });
      if (name === "__TEXT" && command === 0x19) {
        /* the entry point lives in the LC_MAIN command, not here */
      }
    } else if (command === 0xc) {
      const nameAt = reader.u32(at + 8, little);
      const dylibName = reader.cstring(at + nameAt, 120);
      if (dylibName) {
        dylibs++;
        if (dylibs <= 12) details.push(`  LOAD_DYLIB   ${dylibName}`);
      }
    }
    at += size;
  }
  if (dylibs > 12) details.push(`  … and ${dylibs - 12} more dylibs`);

  return {
    format: `Mach-O ${is64 ? "64" : "32"}-bit`,
    facts: [
      { key: "CPU", value: `${MACHO_CPUS[cpu] ?? `0x${hex(cpu, 8)}`} (subtype 0x${hex(subCpu)})` },
      { key: "File type", value: MACHO_FILE_TYPES[fileType] ?? `0x${hex(fileType)}` },
      { key: "Load commands", value: `${commandCount} (${commandsSize} bytes)` },
      { key: "Flags", value: `0x${hex(flagsValue, 8)}` },
      ...(dylibs ? [{ key: "Linked dylibs", value: String(dylibs) }] : []),
      { key: "Endianness", value: little ? "little" : "big" },
    ],
    details,
    sections,
  };
}

/* ── WebAssembly ───────────────────────────────────────────────────────────────── */

const WASM_SECTIONS: Record<number, string> = {
  0: "custom",
  1: "type",
  2: "import",
  3: "function",
  4: "table",
  5: "memory",
  6: "global",
  7: "export",
  8: "start",
  9: "element",
  10: "code",
  11: "data",
  12: "data count",
};

export function parseWasm(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 8 || bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) return null;
  const reader = new Reader(bytes);
  const version = reader.u32(4, true);
  const details: string[] = ["Sections"];
  const sections: FormatReport["sections"] = [];
  let at = 8;
  while (at < bytes.length) {
    const id = reader.u8(at++);
    /* LEB128 length */
    let length = 0;
    let shift = 0;
    for (let byte = 0; byte < 5; byte++) {
      const value = reader.u8(at++);
      length |= (value & 0x7f) << shift;
      shift += 7;
      if (!(value & 0x80)) break;
    }
    if (length <= 0 || at + length > bytes.length) break;
    const name = WASM_SECTIONS[id] ?? `id ${id}`;
    details.push(`  ${name.padEnd(12, " ")} ${length.toLocaleString("en-US")} bytes @ 0x${hex(at, 6).toLowerCase()}  entropy ${entropy(reader.slice(at, length)).toFixed(2)}`);
    sections.push({ name, offset: at, size: length, entropy: entropy(reader.slice(at, length)) });
    at += length;
  }
  return {
    format: "WebAssembly",
    facts: [
      { key: "Version", value: String(version) },
      { key: "Sections", value: String(sections.length) },
      { key: "Exports", value: sections.some((section) => section.name === "export") ? "yes" : "none found" },
    ],
    details,
    sections,
  };
}

/* ── ZIP family (ZIP, APK, JAR, DOCX, XPI…) ────────────────────────────────────── */

export function parseZip(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 22) return null;
  const reader = new Reader(bytes);
  const EOCD = new Uint8Array([0x50, 0x4b, 0x05, 0x06]);
  const at = reader.find(EOCD, Math.max(0, bytes.length - 66000));
  if (at < 0) return null;
  const entries = reader.u16(at + 10, true);
  const directorySize = reader.u32(at + 12, true);
  const directoryAt = reader.u32(at + 16, true);
  const commentLength = reader.u16(at + 20, true);
  const trailing = Math.max(0, bytes.length - (at + 22 + commentLength));

  const details: string[] = ["Central directory (unzip -l)"];
  const sections: FormatReport["sections"] = [];
  const names: string[] = [];
  let cursor = directoryAt;
  for (let index = 0; index < Math.min(entries, 400) && cursor + 46 <= bytes.length; index++) {
    if (reader.u32(cursor, true) !== 0x02014b50) break;
    const method = reader.u16(cursor + 10, true);
    const compressed = reader.u32(cursor + 20, true);
    const uncompressed = reader.u32(cursor + 24, true);
    const nameLength = reader.u16(cursor + 28, true);
    const extraLength = reader.u16(cursor + 30, true);
    const commentLen = reader.u16(cursor + 32, true);
    const localAt = reader.u32(cursor + 42, true);
    const name = reader.utf8(cursor + 46, nameLength);
    names.push(name);
    details.push(`  ${(compressed / 1024).toFixed(1).padStart(9, " ")} KB  ${(uncompressed / 1024).toFixed(1).padStart(9, " ")} KB  ${method === 8 ? "deflate" : method === 0 ? "store  " : `m${method}`}  ${name}`);
    sections.push({ name, offset: localAt, size: compressed });
    cursor += 46 + nameLength + extraLength + commentLen;
  }

  const looksApk = names.some((name) => name === "AndroidManifest.xml" || /^classes\d*\.dex$/.test(name) || name.startsWith("res/xml/")) && names.some((name) => name === "AndroidManifest.xml" || /^classes\d*\.dex$/.test(name));
  const looksJar = names.some((name) => name === "META-INF/MANIFEST.MF");
  const looksOffice = names.some((name) => name.startsWith("word/") || name.startsWith("xl/") || name.startsWith("ppt/"));
  const signature = names.find((name) => /^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name));

  return {
    format: looksApk ? "ZIP · Android APK" : looksJar ? "ZIP · Java JAR" : looksOffice ? "ZIP · Office document" : "ZIP archive",
    facts: [
      { key: "Entries", value: String(entries) },
      { key: "Central directory", value: `${directorySize.toLocaleString("en-US")} bytes @ 0x${hex(directoryAt, 6).toLowerCase()}` },
      { key: "Archive comment", value: commentLength ? `${commentLength} bytes` : "none" },
      ...(trailing > 0 ? [{ key: "Data after archive", value: `${trailing.toLocaleString("en-US")} bytes appended after the end of the ZIP — the container holds a second file` }] : []),
      ...(looksApk
        ? [{
            key: "Android",
            value: `${names.includes("AndroidManifest.xml") ? "AndroidManifest.xml present" : "no binary AndroidManifest.xml"} · ${names.filter((name) => /^classes\d*\.dex$/.test(name)).length} dex file(s)`,
          }]
        : []),
      ...(looksJar ? [{ key: "Java", value: "META-INF/MANIFEST.MF present" }] : []),
      ...(signature ? [{ key: "Signature", value: signature }] : []),
    ],
    details,
    sections,
  };
}

/* ── images (dimensions + what hides after the end) ────────────────────────────── */

export function parseImage(bytes: Uint8Array): FormatReport | null {
  const reader = new Reader(bytes);
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = reader.u32(16, false);
    const height = reader.u32(20, false);
    const IEND = new Uint8Array([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
    const end = reader.find(IEND);
    const trailing = end >= 0 ? bytes.length - (end + 8) : 0;
    return {
      format: "PNG image",
      facts: [
        { key: "Size", value: `${width} × ${height} px` },
        { key: "Bit depth", value: `colour type ${reader.u8(25)}` },
        { key: "Trailing data", value: trailing > 0 ? `${trailing} bytes after IEND — something is appended (steganography or a payload)` : "none" },
      ],
      details: trailing > 0 ? ["Bytes after IEND:", ...Array.from(reader.slice(end + 8, Math.min(trailing, 128)), (byte) => hex(byte)).join(" ").split("  ")] : [],
      sections: [],
    };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    let width = 0;
    let height = 0;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) {
        at++;
        continue;
      }
      const marker = bytes[at + 1];
      const length = reader.u16(at + 2, false);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        height = reader.u16(at + 5, false);
        width = reader.u16(at + 7, false);
        break;
      }
      at += 2 + length;
    }
    /* Metadata that travels with the picture: comments and EXIF, both easy places to hide text. */
    const comments: string[] = [];
    let exif = false;
    let scan = 2;
    while (scan + 4 < bytes.length) {
      if (bytes[scan] !== 0xff) break;
      const marker = bytes[scan + 1];
      const length = reader.u16(scan + 2, false);
      if (length < 2 || scan + 2 + length > bytes.length) break;
      if (marker === 0xe1 && reader.ascii(scan + 4, 4) === "Exif") exif = true;
      if (marker === 0xfe) comments.push(reader.utf8(scan + 4, Math.min(length - 2, 200)));
      if (marker === 0xda) break; /* start of scan — the pixels begin */
      scan += 2 + length;
    }
    const EOI = new Uint8Array([0xff, 0xd9]);
    const hits = reader.findAll(EOI, 8);
    const end = hits.length ? hits[hits.length - 1] : -1;
    const trailing = end >= 0 ? bytes.length - (end + 2) : 0;
    return {
      format: "JPEG image",
      facts: [
        { key: "Size", value: width && height ? `${width} × ${height} px` : "unknown (no frame header found)" },
        { key: "Metadata", value: [exif ? "EXIF present" : "", comments.length ? `${comments.length} comment(s)` : "", exif || comments.length ? "" : "none"].filter(Boolean).join(" · ") },
        { key: "Trailing data", value: trailing > 0 ? `${trailing} bytes after the end marker — a second file is appended` : "none" },
      ],
      details: comments.length ? ["JPEG comments (COM marker)", ...comments.map((text) => `  ${text}`)] : [],
      sections: [],
    };
  }
  if (bytes.length > 10 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return {
      format: "GIF image",
      facts: [
        { key: "Version", value: reader.ascii(3, 3) },
        { key: "Size", value: `${reader.u16(6, true)} × ${reader.u16(8, true)} px` },
      ],
      details: [],
      sections: [],
    };
  }
  return null;
}

/* ── Python bytecode ───────────────────────────────────────────────────────────── */

const PYC_MAGIC: Record<string, string> = {
  "cb0d0d0a": "3.12",
  "a70f0d0a": "3.11",
  "6f0d0d0a": "3.10",
  "610d0d0a": "3.9",
  "550d0d0a": "3.8",
  "420d0d0a": "3.7",
  "b30c0d0a": "3.6",
};

export function parsePyc(bytes: Uint8Array): FormatReport | null {
  if (bytes.length < 16) return null;
  const magic = Array.from(bytes.subarray(0, 4), (byte) => hex(byte)).join("").toLowerCase();
  const version = PYC_MAGIC[magic];
  if (!version) return null;
  const reader = new Reader(bytes);
  const flags = reader.u32(4, true);
  const stamp = reader.u32(8, true);
  const sourceSize = reader.u32(12, true);
  return {
    format: `Python ${version} bytecode`,
    facts: [
      { key: "Magic", value: magic },
      { key: "Python", value: version },
      { key: "Flags", value: flags & 1 ? "hash-based (PEP 552)" : "timestamp-based" },
      { key: "Compiled", value: flags & 1 ? "—" : peTime(stamp) },
      { key: "Source size", value: `${sourceSize.toLocaleString("en-US")} bytes` },
    ],
    details: ["Disassemble on your machine: `python -m dis` after decompiling, or use pycdc / uncompyle6."],
    sections: [],
  };
}
