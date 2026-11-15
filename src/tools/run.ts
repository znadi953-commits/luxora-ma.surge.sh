import { isOpsCommand, runOps } from "@/ops/exec";
import { KIT, TOOLS, kitItem } from "./catalog";
import { runCrawl } from "./crawl";
import { runDomain } from "./domain";
import { runHost } from "./host";
import { runHttp } from "./http";
import { runMedia } from "./media";
import { runSherlock } from "./sherlock";
import type { Line, ToolRun } from "./types";

/* The shell: turns "sherlock nadihot" into a tool run. Everything here is free and keyless —
   each runner is one or two public requests, so the whole page costs nothing to serve. */

export const HELP_TEXT: Line[] = [
  { k: "text", text: "Zin Linux Tools — 7 hosted tools, 15 projects in the local kit." },
  { k: "sep" },
  { k: "kv", key: "sherlock <username>", value: "where a handle exists, across 22 sites" },
  { k: "kv", key: "domain <domain>", value: "DNS, subdomains from certificate logs, mail, web, archive" },
  { k: "kv", key: "crawl <url>", value: "what a scraper reads on one page: links, images, contacts" },
  { k: "kv", key: "http <url>", value: "redirects, headers, cookies, security audit, certificate" },
  { k: "kv", key: "media <url>", value: "title, author, duration, thumbnail + the yt-dlp command" },
  { k: "kv", key: "host <host>", value: "DNS and web ports, timed" },
  { k: "kv", key: "run", value: "JavaScript sandbox in the browser (open-interpreter style)" },
  { k: "kv", key: "nmap -p 22,80 host", value: "a REAL TCP port scan, with -sV for the banner" },
  { k: "kv", key: "dig host MX", value: "real DNS records (A, AAAA, MX, TXT, NS, CNAME, SOA, CAA)" },
  { k: "kv", key: "openssl s_client -connect host:443", value: "a REAL TLS handshake and the certificate's days left" },
  { k: "kv", key: "curl -I https://…", value: "one real request: status, headers, redirects" },
  { k: "kv", key: "whois domain", value: "registrar, registered and expiry dates (RDAP)" },
  { k: "kv", key: "nc -zv host 5432 · ping -c 4 host", value: "one port, and reachability in milliseconds" },
  { k: "kv", key: "sha256sum text · base64 · jq .key · grep", value: "text work, and pipes between the text filters" },
  { k: "kv", key: "kit [name]", value: "install notes for ComfyUI, LocalAI, Metasploit, nmap…" },
  { k: "kv", key: "ls", value: "list the tools" },
  { k: "kv", key: "clear", value: "empty the screen" },
  { k: "sep" },
  { k: "text", text: "Example: sherlock nadihot   ·   domain vercel.com   ·   http https://github.com" },
];

export function listTools(): Line[] {
  const lines: Line[] = [
    { k: "title", text: "ls /opt/zin/tools" },
    { k: "sub", text: `${TOOLS.filter((tool) => tool.hosted).length} hosted commands · ${KIT.length} projects in the local kit · all free` },
    { k: "sep" },
  ];
  let group = "";
  for (const tool of TOOLS) {
    if (tool.group !== group) {
      group = tool.group;
      lines.push({ k: "text", text: `-- ${group} --` });
    }
    lines.push({ k: "kv", key: tool.id.padEnd(9, " "), value: `${tool.blurb}  (${tool.usage})` });
  }
  lines.push({ k: "sep" });
  lines.push({ k: "text", text: "Type help for usage, or kit to see the local projects." });
  return lines;
}

export function runKit(input: string): ToolRun {
  const started = Date.now();
  const arg = input.trim();
  const one = arg ? kitItem(arg) : undefined;

  if (one) {
    const lines: Line[] = [
      { k: "title", text: `kit ${one.id}` },
      { k: "sub", text: one.name },
      { k: "sep" },
      { k: "kv", key: "What", value: one.what },
      { k: "kv", key: "Runs", value: one.runs },
      { k: "kv", key: "Needs", value: one.needs },
      { k: "sep" },
      { k: "text", text: "Install" },
      { k: "ok", text: one.install },
      { k: "sep" },
      { k: "link", text: one.repo, href: one.repo },
    ];
    if (one.inside) lines.push({ k: "link", text: `In Zin instead → ${one.inside.label}`, href: one.inside.href });
    return { tool: "kit", title: `Local kit — ${one.name}`, ms: Date.now() - started, lines };
  }

  const lines: Line[] = [
    { k: "title", text: "kit" },
    { k: "sub", text: "The projects that need a GPU, your own machine, or your own hardware — with the install line and the Zin page that covers part of it." },
    { k: "sep" },
  ];
  for (const item of KIT) {
    lines.push({ k: "kv", key: item.id.padEnd(15, " "), value: `${item.name} — ${item.what.slice(0, 110)}${item.what.length > 110 ? "…" : ""}` });
  }
  lines.push({ k: "sep" });
  if (arg) lines.push({ k: "warn", text: `"${arg}" is not in the kit. Try one of: ${KIT.map((item) => item.id).join(", ")}` });
  lines.push({ k: "text", text: "kit <name> for the details and the install line — e.g. kit comfyui" });
  return { tool: "kit", title: "Local kit", ms: Date.now() - started, lines };
}

export type ShellResult = ToolRun & { clear?: boolean; needsClient?: "run" };

export async function runShell(raw: string): Promise<ShellResult> {
  const line = raw.trim().replace(/^\$\s*/, "");
  const [command = ""] = line.split(/\s+/);
  const arg = line.slice(command.length).trim();
  const id = command.toLowerCase();

  if (!id) return { tool: "none", title: "", ms: 0, lines: [] };
  if (id === "clear") return { tool: "clear", title: "", ms: 0, lines: [], clear: true };
  if (id === "help" || id === "?" || id === "--help" || id === "man") return { tool: "help", title: "help", ms: 0, lines: HELP_TEXT };
  if (id === "ls" || id === "tools" || id === "list") return { tool: "ls", title: "ls", ms: 0, lines: listTools() };
  if (id === "run" || id === "js" || id === "interpreter") return { tool: "run", title: "Script runner", ms: 0, lines: [], needsClient: "run" };
  /* T149: the real commands — nmap, dig, openssl s_client, curl, whois, nc, ping, hashes, jq and
     pipes between text filters — run for real before the curated ones are tried. Anything that
     needs root, installs software or attacks a third party comes back as an explanation with the
     exact line to run on your own machine. */
  if (isOpsCommand(line)) {
    const ops = await runOps(line);
    if (ops) return ops;
  }

  if (id === "kit") return runKit(arg);
  if (id === "sherlock") return runSherlock(arg);
  if (id === "domain" || id === "spiderfoot" || id === "dns") return runDomain(arg);
  if (id === "crawl" || id === "scrapy") return runCrawl(arg);
  if (id === "http" || id === "wireshark" || id === "headers") return runHttp(arg);
  if (id === "media" || id === "yt-dlp" || id === "ytdlp") return runMedia(arg);
  if (id === "host" || id === "nmap" || id === "ports") return runHost(arg);

  /* A bare link or domain is the most common thing people type: inspect it. */
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(line) || /^[\w-]+(\.[\w-]+)+\/?/.test(line)) {
    const run = await runHttp(line);
    return { ...run, lines: [{ k: "text", text: `(read as: http ${line})` }, ...run.lines] };
  }

  const guess = TOOLS.find((tool) => tool.name.toLowerCase().startsWith(id));
  return {
    tool: "unknown",
    title: id,
    ms: 0,
    lines: [
      { k: "err", text: `${id}: command not found.` },
      { k: "text", text: guess ? `Did you mean ${guess.id}?` : "Type help to see the commands." },
    ],
  };
}
