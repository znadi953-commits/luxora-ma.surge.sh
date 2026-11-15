import { assertPublicHost, ToolError, UA } from "@/tools/util";
import type { Line, ToolRun } from "@/tools/types";

import { entropy, entropyBar, entropyMap, entropyVerdict, hashes, hexdump, strings } from "./bytes";
import { parseDex } from "./dex";
import { embeddedFiles, identify, runRea } from "./engine";
import { parsePcap } from "./pcap";
import { analyseJavaScript } from "./javascript";

/* The RE lab shell — REA's tool families, rewritten so they run inside a Vercel function on bytes
   we already hold: no GDB, no Frida, no Rizin, nothing to install, nothing executed.
   Commands take a link (or text, for the JavaScript and IOC ones) and print what the bytes say. */

export const MAX_UPLOAD = 4_000_000;
export const MAX_FETCH = 12_000_000;

export type ReaCommand = {
  id: string;
  usage: string;
  what: string;
  group: "Identify" | "Bytes" | "Formats" | "Code" | "Traffic";
  sample: string;
};

export const REA_TOOLS: ReaCommand[] = [
  { id: "inspect", usage: "inspect <link>", what: "the full report: what it is, hashes, sections, strings, entropy, hidden files", group: "Identify", sample: "inspect https://raw.githubusercontent.com/git/git/master/README.md" },
  { id: "hash", usage: "hash <link>", what: "md5, sha1, sha256, sha512 — paste the sha256 into VirusTotal", group: "Identify", sample: "hash https://example.com/favicon.ico" },
  { id: "strings", usage: "strings <link> [min]", what: "printable runs, ASCII and UTF-16 — the strings(1) REA wraps", group: "Bytes", sample: "strings https://example.com" },
  { id: "entropy", usage: "entropy <link>", what: "where the file is compressed, encrypted or packed, block by block", group: "Bytes", sample: "entropy https://example.com/favicon.ico" },
  { id: "hex", usage: "hex <link> [offset] [length]", what: "hexdump with offsets, so you can line it up with a hex editor", group: "Bytes", sample: "hex https://example.com 0 256" },
  { id: "headers", usage: "headers <link>", what: "ELF / PE / Mach-O / WASM structure: sections, segments, imports, exports", group: "Formats", sample: "headers https://example.com/app.bin" },
  { id: "archive", usage: "archive <link>", what: "ZIP / JAR / APK / DOCX inventory, manifest, signature, data appended after the end", group: "Formats", sample: "archive https://example.com/app.apk" },
  { id: "dex", usage: "dex <link>", what: "Dalvik header, string table, classes, native libraries and keys from classes.dex", group: "Formats", sample: "dex https://example.com/classes.dex" },
  { id: "js", usage: "js <link | code>", what: "bundle analysis: minified? obfuscated? libraries, hosts, secrets, decoded strings", group: "Code", sample: "js https://unpkg.com/react@18/umd/react.production.min.js" },
  { id: "iocs", usage: "iocs <link | text>", what: "every URL, host, IP e-mail, JWT, key and hash inside the text or file", group: "Code", sample: "iocs https://raw.githubusercontent.com/…/suspicious.js" },
  { id: "pcap", usage: "pcap <link>", what: "packet capture without Wireshark: conversations, talkers, DNS, HTTP hosts", group: "Traffic", sample: "pcap https://example.com/capture.pcap" },
  { id: "ls", usage: "ls", what: "list these commands", group: "Identify", sample: "ls" },
  { id: "help", usage: "help", what: "how the lab works", group: "Identify", sample: "help" },
];

export function reaHelp(): Line[] {
  return [
    { k: "title", text: "Zin RE lab — REA tools, running here" },
    { k: "sub", text: "Static analysis only: bytes in, answer out. Nothing is executed and nothing leaves the server." },
    { k: "sep" },
    ...REA_TOOLS.filter((tool) => tool.id !== "help" && tool.id !== "ls").map((tool) => ({ k: "kv" as const, key: tool.id.padEnd(9, " "), value: `${tool.what}  (${tool.usage})` })),
    { k: "sep" },
    { k: "text", text: "Upload a file on this page, or point the command at a link. Examples:" },
    { k: "text", text: "  inspect https://example.com/app.apk   ·   js https://unpkg.com/react@18/umd/react.production.min.js" },
    { k: "text", text: "The full REA kit (GDB, Frida, Rizin, Ghidra bridges) needs native binaries — the /tools kit page has the install lines for your own machine." },
  ];
}

export function reaList(): Line[] {
  const lines: Line[] = [
    { k: "title", text: "ls /opt/zin/re" },
    { k: "sub", text: `${REA_TOOLS.filter((tool) => !["help", "ls"].includes(tool.id)).length} hosted commands · static analysis · all free` },
    { k: "sep" },
  ];
  let group = "";
  for (const tool of REA_TOOLS) {
    if (tool.group !== group) {
      group = tool.group;
      lines.push({ k: "text", text: `-- ${group} --` });
    }
    lines.push({ k: "kv", key: tool.id.padEnd(9, " "), value: `${tool.what}  (${tool.usage})` });
  }
  lines.push({ k: "sep" });
  lines.push({ k: "text", text: "Type help, or upload a file above and press Analyse." });
  return lines;
}

/* ── getting bytes ──────────────────────────────────────────────────────────────── */

export type Loaded = { name: string; bytes: Uint8Array; origin: string; contentType: string };

export async function loadFromUrl(input: string, maxBytes = MAX_FETCH): Promise<Loaded> {
  const raw = input.trim().replace(/^<|>$/g, "");
  if (!raw) throw new ToolError("Give me a link — for example https://example.com/app.apk");
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? new URL(raw) : new URL(`https://${raw}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ToolError("Only http:// and https:// links work here.");
  await assertPublicHost(url);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
      headers: { "user-agent": UA, accept: "*/*" },
    });
    if (!response.ok) throw new ToolError(`That link answered ${response.status} ${response.statusText}.`);
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > maxBytes) throw new ToolError(`That file is ${(declared / 1e6).toFixed(1)} MB — the limit is ${(maxBytes / 1e6).toFixed(0)} MB.`);
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.length > maxBytes) throw new ToolError(`That file is ${(buffer.length / 1e6).toFixed(1)} MB — the limit is ${(maxBytes / 1e6).toFixed(0)} MB.`);
    if (!buffer.length) throw new ToolError("That link returned an empty file.");
    const name = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || url.hostname);
    return { name, bytes: buffer, origin: url.hostname, contentType: response.headers.get("content-type") ?? "" };
  } catch (error) {
    if (error instanceof ToolError) throw error;
    if (error instanceof Error && error.name === "AbortError") throw new ToolError("That link took longer than 25 s to answer.");
    throw new ToolError(`I could not download that: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(timer);
  }
}

/* ── the commands ──────────────────────────────────────────────────────────────── */

function textOf(loaded: Loaded): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(loaded.bytes);
}

function looksLikeLink(arg: string): boolean {
  return /^https?:\/\//i.test(arg) || /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(arg);
}

export async function runReaCommand(command: string, uploaded?: Loaded): Promise<ToolRun> {
  const started = Date.now();
  const line = command.trim().replace(/^\$\s*/, "");
  const [id = ""] = line.split(/\s+/);
  const rest = line.slice(id.length).trim();
  const verb = id.toLowerCase();

  const done = (title: string, lines: Line[]): ToolRun => ({ tool: `rea ${verb}`, title, ms: Date.now() - started, lines });

  if (!verb) return done("rea", reaHelp());
  if (verb === "help" || verb === "man" || verb === "?") return done("rea help", reaHelp());
  if (verb === "ls" || verb === "list" || verb === "tools") return done("rea ls", reaList());
  if (verb === "inspect" && uploaded && !rest) return done(`inspect ${uploaded.name}`, (await runRea(uploaded)).lines);

  if (!rest && !uploaded) {
    const known = REA_TOOLS.find((tool) => tool.id === verb);
    if (known) {
      return done(
        `${known.id}: needs a target`,
        [
          { k: "title", text: `rea ${known.id}` },
          { k: "err", text: `${known.id} needs a link${known.id === "js" || known.id === "iocs" ? " or some text" : ""} — or upload a file above.` },
          { k: "text", text: `Usage: ${known.usage}` },
          { k: "text", text: `Example: ${known.sample}` },
        ],
      );
    }
    return done("rea", [...reaHelp(), { k: "err", text: `"${verb}" is not one of mine.` }]);
  }

  const target = rest || uploaded?.name || "";
  const firstArg = firstToken(target);
  const inlineVerbs = ["js", "javascript", "bundle", "iocs", "ioc", "indicators"];
  if (inlineVerbs.includes(verb) && !looksLikeLink(firstArg) && !(uploaded && !rest)) {
    /* Pasted code, not a link: analyse it straight away. */
    return done(`rea ${verb} inline`, analyseInline(verb, rest, Date.now() - started));
  }
  let loaded: Loaded;
  try {
    loaded = uploaded && !rest ? uploaded : await loadFromUrl(firstArg);
  } catch (error) {
    return done(`rea ${verb}`, [
      { k: "title", text: `rea ${verb} ${firstArg}` },
      { k: "err", text: error instanceof Error ? error.message : String(error) },
      { k: "text", text: "Only public http(s) links are read, up to 12 MB." },
    ]);
  }

  try {
    if (verb === "inspect" || verb === "file" || verb === "analyse" || verb === "analyze") {
      const report = await runRea(loaded);
      return done(`inspect ${loaded.name}`, report.lines);
    }

    if (verb === "hash" || verb === "hashes" || verb === "md5" || verb === "sha256") {
      const rows = await hashes(loaded.bytes);
      return done(`hash ${loaded.name}`, [
        { k: "title", text: `rea hash ${loaded.name}` },
        { k: "sub", text: `${loaded.origin} · ${loaded.bytes.length.toLocaleString("en-US")} bytes` },
        { k: "sep" },
        ...rows.map((row) => ({ k: "kv" as const, key: row.name, value: row.value })),
        { k: "sep" },
        { k: "link", text: `Check the sha256 on VirusTotal → https://www.virustotal.com/gui/file/${rows.find((row) => row.name === "sha256")?.value ?? ""}`, href: `https://www.virustotal.com/gui/file/${rows.find((row) => row.name === "sha256")?.value ?? ""}` },
        { k: "text", text: "Identical bytes give identical hashes — that is how a sample is named in every report." },
      ]);
    }

    if (verb === "strings") {
      const min = Number(firstToken(rest.split(/\s+/).slice(1).join(" ")) || 4);
      const minimum = Number.isFinite(min) && min >= 3 && min <= 40 ? Math.floor(min) : 4;
      const found = strings(loaded.bytes, minimum, 400);
      return done(`strings ${loaded.name}`, [
        { k: "title", text: `rea strings ${loaded.name}` },
        { k: "sub", text: `minimum ${minimum} characters · ${found.length}${found.length >= 400 ? "+" : ""} runs · ${found.filter((row) => row.wide).length} UTF-16` },
        { k: "sep" },
        ...(found.length
          ? found.slice(0, 200).map((row) => ({ k: "kv" as const, key: `0x${row.offset.toString(16).padStart(6, "0")}${row.wide ? " w" : ""}`, value: row.text.slice(0, 160) }))
          : [{ k: "warn" as const, text: "no printable runs — the file is compressed, encrypted, or not text at all" }]),
        ...(found.length > 200 ? [{ k: "text" as const, text: `… ${found.length - 200} more runs` }] : []),
        { k: "sep" },
        { k: "text", text: "On your machine: `strings -n 6 file | grep -Ei 'pass|token|http|/bin/sh'`" },
      ]);
    }

    if (verb === "entropy" || verb === "packing") {
      const whole = entropy(loaded.bytes);
      const map = entropyMap(loaded.bytes, Math.max(256, Math.ceil(loaded.bytes.length / 64)), 64);
      const hot = map.filter((block) => block.value >= 6.5);
      return done(`entropy ${loaded.name}`, [
        { k: "title", text: `rea entropy ${loaded.name}` },
        { k: "sub", text: `${loaded.bytes.length.toLocaleString("en-US")} bytes · whole file ${whole.toFixed(3)} bits/byte — ${entropyVerdict(whole)}` },
        { k: "sep" },
        { k: "text", text: "Blocks of 8 bits per byte or more are compressed or encrypted:" },
        ...(hot.length
          ? hot.slice(0, 40).map((block) => ({ k: block.value > 7.5 ? ("warn" as const) : ("text" as const), text: `  0x${block.offset.toString(16).padStart(6, "0")}  ${block.value.toFixed(2)}  ${entropyBar(block.value)}` }))
          : [{ k: "ok" as const, text: "  none — nothing here is packed or encrypted" }]),
        ...(hot.length > 40 ? [{ k: "text" as const, text: `  … ${hot.length - 40} more high-entropy blocks` }] : []),
        { k: "sep" },
        { k: "text", text: whole > 7.5 ? "Above 7.5: assume packed (UPX, a crypter) or a media container. Unpack before reading strings." : "Below 6: normal code, text or tables. Strings and headers are worth reading." },
      ]);
    }

    if (verb === "hex" || verb === "hexdump" || verb === "xxd") {
      const [offsetText = "0", lengthText = "512"] = rest.split(/\s+/).slice(1);
      const offset = Math.max(0, Math.min(loaded.bytes.length, Number.parseInt(offsetText.replace(/^0x/i, ""), offsetText.startsWith("0x") ? 16 : 10) || 0));
      const length = Math.max(16, Math.min(4096, Number(lengthText) || 512));
      const slice = loaded.bytes.subarray(offset, offset + length);
      return done(`hex ${loaded.name}`, [
        { k: "title", text: `rea hex ${loaded.name}` },
        { k: "sub", text: `0x${offset.toString(16)} … 0x${(offset + slice.length).toString(16)} of ${loaded.bytes.length.toLocaleString("en-US")} bytes` },
        { k: "sep" },
        ...hexdump(slice, length, offset).map((row) => ({ k: "text" as const, text: row })),
        { k: "sep" },
        { k: "text", text: "Byte 0–3 tell you the format: 7F 45 4C 46 = ELF, 4D 5A = PE, 50 4B 03 04 = ZIP, 89 50 4E 47 = PNG." },
      ]);
    }

    if (verb === "headers" || verb === "elf" || verb === "pe" || verb === "macho" || verb === "wasm") {
      const report = await runRea(loaded, { strings: false, entropy: false, hex: true, hashes: false, js: false });
      const binary = /ELF|PE |Mach-O|WebAssembly|ZIP|Dalvik|pcap/i.test(report.format);
      return done(
        `headers ${loaded.name}`,
        binary
          ? report.lines
          : [
              ...report.lines.slice(0, 6),
              { k: "sep" },
              { k: "warn", text: `This is ${report.format} — there is no executable header to parse.` },
              { k: "text", text: "Try `inspect` for the full report, or `js` if it is a bundle, or `archive` if it is a package." },
              ...report.lines.slice(6, 12),
            ],
      );
    }

    if (verb === "archive" || verb === "zip" || verb === "apk" || verb === "jar") {
      const report = await runRea(loaded, { strings: true, entropy: false, hex: false, hashes: true, js: false });
      return done(`archive ${loaded.name}`, report.lines);
    }

    if (verb === "dex") {
      const report = parseDex(loaded.bytes);
      if (!report) {
        return done(`dex ${loaded.name}`, [
          { k: "title", text: `rea dex ${loaded.name}` },
          { k: "err", text: "that is not a classes.dex — the file must start with dex\\n035\\0 (or 037/038/039)." },
          { k: "text", text: "If it is an APK, run `inspect` or `archive` on the APK instead: the dex lives inside it." },
        ]);
      }
      return done(`dex ${loaded.name}`, [
        { k: "title", text: `rea dex ${loaded.name}` },
        { k: "sub", text: `${loaded.origin} · ${loaded.bytes.length.toLocaleString("en-US")} bytes` },
        { k: "sep" },
        ...report.facts.map((fact) => ({ k: "kv" as const, key: fact.key, value: fact.value })),
        { k: "sep" },
        ...report.details.flatMap((detail) => [{ k: "text" as const, text: detail.title }, ...detail.lines.map((text) => ({ k: "text" as const, text }))]),
      ]);
    }

    if (verb === "js" || verb === "javascript" || verb === "bundle") {
      const isUrl = true;
      const source = textOf(loaded);
      const report = analyseJavaScript(source);
      const label = isUrl ? loaded.name : "inline code";
      return done(`js ${label}`, [
        { k: "title", text: `rea js ${label}` },
        { k: "sub", text: isUrl ? `${loaded.origin} · ${loaded.bytes.length.toLocaleString("en-US")} bytes` : `${source.length.toLocaleString("en-US")} characters pasted` },
        { k: "sep" },
        ...report.facts.map((fact) => ({ k: "kv" as const, key: fact.key, value: fact.value })),
        ...report.details.flatMap((detail) => [
          { k: "sep" as const },
          { k: "text" as const, text: detail.title },
          ...detail.lines.map((text) => ({ k: text.trim().startsWith("!") ? ("warn" as const) : ("text" as const), text })),
        ]),
      ]);
    }

    if (verb === "iocs" || verb === "ioc" || verb === "indicators") {
      const isUrl = true;
      const source = textOf(loaded);
      const report = analyseJavaScript(source);
      const hashList = source.match(/\b[a-f0-9]{32}\b|\b[a-f0-9]{40}\b|\b[a-f0-9]{64}\b/gi) ?? [];
      const rows: Line[] = [
        { k: "title", text: `rea iocs ${isUrl ? loaded.name : "inline text"}` },
        { k: "sub", text: `${source.length.toLocaleString("en-US")} characters scanned` },
        { k: "sep" },
        { k: "text", text: `URLs (${report.iocs.urls.length})` },
        ...(report.iocs.urls.length ? report.iocs.urls.map((url) => ({ k: "text" as const, text: `  ${url}` })) : [{ k: "text" as const, text: "  none" }]),
        { k: "text", text: `IP addresses (${report.iocs.ips.length})` },
        ...(report.iocs.ips.length ? report.iocs.ips.map((ip) => ({ k: "text" as const, text: `  ${ip}` })) : [{ k: "text" as const, text: "  none" }]),
        { k: "text", text: `E-mails (${report.iocs.emails.length})` },
        ...(report.iocs.emails.length ? report.iocs.emails.map((mail) => ({ k: "text" as const, text: `  ${mail}` })) : [{ k: "text" as const, text: "  none" }]),
        { k: "text", text: `Hashes in the text (${hashList.length})` },
        ...(hashList.length ? [...new Set(hashList)].slice(0, 20).map((hash) => ({ k: "text" as const, text: `  ${hash}` })) : [{ k: "text" as const, text: "  none" }]),
        { k: "text", text: `Keys and secrets (${report.iocs.secrets.length})` },
        ...(report.iocs.secrets.length
          ? report.iocs.secrets.map((secret) => ({ k: "warn" as const, text: `  ! ${secret.kind}: ${secret.value}` }))
          : [{ k: "ok" as const, text: "  none found" }]),
        { k: "sep" },
        { k: "text", text: "Rotate anything real you find here — a key in a bundle is a key everyone has." },
      ];
      return done(`iocs ${isUrl ? loaded.name : "text"}`, rows);
    }

    if (verb === "pcap" || verb === "pcapng" || verb === "wireshark") {
      const report = parsePcap(loaded.bytes);
      if (!report) {
        return done(`pcap ${loaded.name}`, [
          { k: "title", text: `rea pcap ${loaded.name}` },
          { k: "err", text: "that is not a capture — the file must start with the pcap or pcapng magic." },
          { k: "text", text: "Make one on your machine: `tcpdump -i any -w capture.pcap -c 500` or export from Wireshark." },
        ]);
      }
      return done(`pcap ${loaded.name}`, [
        { k: "title", text: `rea pcap ${loaded.name}` },
        { k: "sub", text: `${loaded.origin} · ${loaded.bytes.length.toLocaleString("en-US")} bytes` },
        { k: "sep" },
        ...report.facts.map((fact) => ({ k: "kv" as const, key: fact.key, value: fact.value })),
        ...report.details.flatMap((detail) => [{ k: "sep" as const }, { k: "text" as const, text: detail.title }, ...detail.lines.map((text) => ({ k: "text" as const, text }))]),
        { k: "sep" },
        { k: "text", text: "Traffic is only summarised: nothing is decrypted, and payloads are never stored." },
      ]);
    }

    /* A bare link is the commonest thing to type: run the full report. */
    if (looksLikeLink(line)) {
      const report = await runRea(loaded);
      return done(`inspect ${loaded.name}`, report.lines);
    }

    const known = REA_TOOLS.find((tool) => tool.id === verb);
    return done(`rea ${verb}`, [
      { k: "title", text: `rea ${verb}` },
      { k: "err", text: known ? `${verb}: ${known.usage} needs a target.` : `${verb}: command not found.` },
      { k: "text", text: "Type ls for the list, help for how it works." },
    ]);
  } catch (error) {
    if (error instanceof ToolError) {
      return done(`rea ${verb}`, [
        { k: "title", text: `rea ${verb} ${loaded.name}` },
        { k: "err", text: error.message },
      ]);
    }
    return done(`rea ${verb}`, [
      { k: "title", text: `rea ${verb}` },
      { k: "err", text: error instanceof Error ? error.message : String(error) },
      { k: "text", text: "If the file is huge, try a smaller sample — the limit is 12 MB from a link, 4 MB from an upload." },
    ]);
  }
}

/** js / iocs on pasted text. Kept apart from the download path so a paste never touches the network. */
function analyseInline(verb: string, source: string, ms: number): Line[] {
  const report = analyseJavaScript(source);
  if (verb === "js" || verb === "javascript" || verb === "bundle") {
    return [
      { k: "title", text: "rea js (pasted code)" },
      { k: "sub", text: `${source.length.toLocaleString("en-US")} characters` },
      { k: "sep" },
      ...report.facts.map((fact) => ({ k: "kv" as const, key: fact.key, value: fact.value })),
      ...report.details.flatMap((detail) => [
        { k: "sep" as const },
        { k: "text" as const, text: detail.title },
        ...detail.lines.map((text) => ({ k: text.trim().startsWith("!") ? ("warn" as const) : ("text" as const), text })),
      ]),
      { k: "foot" as const, text: `— ${(ms / 1000).toFixed(2)} s · pasted text never leaves this request` },
    ];
  }
  const hashList = [...new Set(source.match(/\b[a-f0-9]{32}\b|\b[a-f0-9]{40}\b|\b[a-f0-9]{64}\b/gi) ?? [])].slice(0, 20);
  return [
    { k: "title", text: "rea iocs (pasted text)" },
    { k: "sub", text: `${source.length.toLocaleString("en-US")} characters scanned` },
    { k: "sep" },
    { k: "text", text: `URLs (${report.iocs.urls.length})` },
    ...(report.iocs.urls.length ? report.iocs.urls.map((url) => ({ k: "text" as const, text: `  ${url}` })) : [{ k: "text" as const, text: "  none" }]),
    { k: "text", text: `IP addresses (${report.iocs.ips.length})` },
    ...(report.iocs.ips.length ? report.iocs.ips.map((ip) => ({ k: "text" as const, text: `  ${ip}` })) : [{ k: "text" as const, text: "  none" }]),
    { k: "text", text: `E-mails (${report.iocs.emails.length})` },
    ...(report.iocs.emails.length ? report.iocs.emails.map((mail) => ({ k: "text" as const, text: `  ${mail}` })) : [{ k: "text" as const, text: "  none" }]),
    { k: "text", text: `Hashes in the text (${hashList.length})` },
    ...(hashList.length ? hashList.map((hash) => ({ k: "text" as const, text: `  ${hash}` })) : [{ k: "text" as const, text: "  none" }]),
    { k: "text", text: `Keys and secrets (${report.iocs.secrets.length})` },
    ...(report.iocs.secrets.length
      ? report.iocs.secrets.map((secret) => ({ k: "warn" as const, text: `  ! ${secret.kind}: ${secret.value}` }))
      : [{ k: "ok" as const, text: "  none found" }]),
  ];
}

function firstToken(text: string): string {
  return text.trim().split(/\s+/)[0] ?? "";
}

/** "This file is also a ZIP" — used by the page to tease the finding before a full run. */
export function quickPeek(bytes: Uint8Array): { format: string; inside: number; entropy: number } {
  return { format: identify(bytes).name, inside: embeddedFiles(bytes).length, entropy: entropy(bytes) };
}
