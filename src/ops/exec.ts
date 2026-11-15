/* THE OPS SHELL — real Linux-shaped commands, executed for real (T149).

   The /terminal page and the agent's linux_tools already spoke seven curated commands (domain, http,
   crawl, host…). What people kept typing was the other half of the sentence: `nmap -p 22,80 host`,
   `dig example.com MX`, `curl -I https://…`, `openssl s_client -connect host:443`, `whois`, `nc -zv`,
   `sha256sum`, `base64 -d`, `jq .field`. Those are not opinions — they are operations, and this
   module performs them, in the function, with no key and no shell:

     · nmap / nc / ping      a REAL TCP connect scan from the Node runtime (node:net), bounded to one
                             target, 64 ports and a few seconds. No SYN, no OS detection, no NSE —
                             those need raw sockets and root, and the page says so instead of faking.
     · dig / host / nslookup DNS over HTTPS (real records, real TTLs).
     · openssl s_client      a REAL TLS handshake (node:tls): protocol, cipher, certificate, SANs,
                             days left — the check that tells you a certificate expired last night.
     · whois                 RDAP, the registry's own JSON.
     · curl                  one real request: status, headers, redirect chain, body head.
     · text utilities        base64, hashes, wc, head, tail, grep, sort, uniq, cut, tr, jq, urlencode,
                             date, uuidgen, openssl rand — and simple pipelines between them.

   Two rules, both load-bearing:

   1. IT REFUSES WHAT IT MUST NOT DO. Private addresses, localhost, the cloud metadata service and
      more than one target are blocked before a socket opens. Brute-forcers and exploit launchers
      (hydra, sqlmap, metasploit, hashcat, masscan…) are refused with the legal reason, the command
      they would run on their own machine, and the safe way to get the same answer.
   2. IT NEVER PRETENDS. A command that cannot run here comes back as: what it is, why not, the
      exact line to run on your own machine, and how to read what it prints. An agent that answers
      "done" for a command it did not run is worse than an agent that says no.
*/

import { connect as netConnect } from "node:net";
import { connect as tlsConnect } from "node:tls";
import { createHash, randomBytes } from "node:crypto";

import type { Line, ToolRun } from "@/tools/types";
import { assertPublicHost, dns, fetchText, mapLimit, toUrl, ToolError } from "@/tools/util";

const TIMEOUT = 1_300;
const MAX_PORTS = 64;
const CONCURRENCY = 12;

export type OpsRun = ToolRun & { text?: string };

/* ---------------------------------------------------------------- tokens */

function tokens(line: string): string[] {
  const out: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line))) out.push(match[1] ?? match[2] ?? match[3] ?? "");
  return out;
}

function unquote(value: string): string {
  return value.replace(/^["']|["']$/g, "");
}

function hostOfToken(token: string): string {
  const clean = unquote(token).replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/.*$/, "").replace(/^.*@/, "");
  const [host] = clean.split(":");
  return host.toLowerCase();
}

function portRange(spec: string): { ports: number[]; truncated: number } {
  const ports: number[] = [];
  for (const part of spec.split(",")) {
    const range = /^(\d+)-(\d+)$/.exec(part.trim());
    if (range) {
      const from = Number(range[1]);
      const to = Math.min(Number(range[2]), from + 200);
      for (let port = from; port <= to; port += 1) ports.push(port);
    } else if (/^\d+$/.test(part.trim())) {
      ports.push(Number(part.trim()));
    }
  }
  const valid = Array.from(new Set(ports.filter((port) => port > 0 && port < 65_536)));
  return { ports: valid.slice(0, MAX_PORTS), truncated: Math.max(0, valid.length - MAX_PORTS) };
}

const TOP_PORTS = [21, 22, 23, 25, 53, 80, 110, 143, 443, 445, 465, 587, 993, 995, 1433, 2083, 3000, 3306, 3389, 4443, 5000, 5432, 5900, 6379, 8000, 8080, 8443, 8888, 9000, 9200, 27017, 25565];

const PORT_NAMES: Record<number, string> = {
  21: "ftp",
  22: "ssh",
  23: "telnet",
  25: "smtp",
  53: "domain",
  80: "http",
  110: "pop3",
  143: "imap",
  443: "https",
  445: "microsoft-ds",
  465: "smtps",
  587: "submission",
  993: "imaps",
  995: "pop3s",
  1433: "ms-sql-s",
  3000: "dev-http",
  3306: "mysql",
  3389: "ms-wbt-server",
  5432: "postgresql",
  5900: "vnc",
  6379: "redis",
  8080: "http-proxy",
  8443: "https-alt",
  27017: "mongodb",
};

/* ---------------------------------------------------------------- sockets */

type Probe = { port: number; open: boolean; ms: number; banner?: string };

/** One TCP handshake. `banner` also reads the first bytes the service says — that is the -sV part. */
function probe(host: string, port: number, banner = false, timeout = TIMEOUT): Promise<Probe> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = netConnect({ host, port });
    let settled = false;
    let text = "";

    const done = (open: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ port, open, ms: Date.now() - started, ...(text ? { banner: text.replace(/\s+/g, " ").trim().slice(0, 120) } : {}) });
    };

    socket.setTimeout(timeout);
    socket.once("connect", () => {
      if (!banner) return done(true);
      /* a plain GET makes an HTTP server talk first; other services answer to a bare newline */
      socket.write(port === 80 || port === 8080 || port === 8000 || port === 3000 ? "HEAD / HTTP/1.0\r\n\r\n" : "\r\n");
      socket.on("data", (chunk) => {
        text += chunk.toString("utf8");
        if (text.length > 400) done(true);
      });
      setTimeout(() => done(true), 700);
    });
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

type TlsInfo = {
  protocol: string;
  cipher: string;
  alpn?: string;
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  daysLeft: number;
  sans: string[];
  fingerprints: { sha256: string };
};

function tlsInspect(host: string, port = 443): Promise<TlsInfo> {
  return new Promise((resolve, reject) => {
    const socket = tlsConnect({ host, port, servername: host, rejectUnauthorized: false, ALPNProtocols: ["h2", "http/1.1"] }, () => {
      try {
        const cert = socket.getPeerCertificate(true) as unknown as
          | { subject?: Record<string, string>; issuer?: Record<string, string>; valid_from?: string; valid_to?: string; subjectaltname?: string; fingerprint256?: string }
          | undefined;
        const cipher = socket.getCipher();
        const validTo = cert?.valid_to ? new Date(cert.valid_to) : null;
        const known = Boolean(validTo);
        resolve({
          protocol: socket.getProtocol() ?? "unknown",
          cipher: `${cipher?.name ?? "?"} (${cipher?.standardName ?? ""})`.trim(),
          ...(socket.alpnProtocol ? { alpn: socket.alpnProtocol } : {}),
          subject: cert?.subject ? Object.entries(cert.subject).map(([key, value]) => `${key}=${value}`).join(", ") : "—",
          issuer: cert?.issuer ? Object.entries(cert.issuer).map(([key, value]) => `${key}=${value}`).join(", ") : "—",
          validFrom: cert?.valid_from ? new Date(cert.valid_from).toISOString().slice(0, 10) : "—",
          validTo: validTo ? validTo.toISOString().slice(0, 10) : "—",
          daysLeft: known && validTo ? Math.round((validTo.getTime() - Date.now()) / 86_400_000) : Number.NaN,
          sans: (cert?.subjectaltname ?? "").split(",").map((entry) => entry.trim().replace(/^DNS:/, "")).filter(Boolean).slice(0, 12),
          fingerprints: { sha256: (cert?.fingerprint256 ?? "").replace(/:/g, "").toLowerCase() },
        });
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      } finally {
        socket.destroy();
      }
    });
    socket.setTimeout(6_000, () => {
      socket.destroy();
      reject(new Error(`no TLS answer from ${host}:${port} within 6 s`));
    });
    socket.once("error", (error) => reject(error));
  });
}

async function resolveHost(host: string): Promise<string> {
  /* the same public-address guard the rest of the tools use: nothing here may point at our network */
  const url = toUrl(host.includes("://") ? host : `https://${host}`);
  await assertPublicHost(url);
  return url.hostname.replace(/^\[|\]$/g, "");
}

/* ---------------------------------------------------------------- nmap */

async function nmap(args: string[], rawArgs = ""): Promise<Line[]> {
  const flags = args.filter((arg) => arg.startsWith("-"));
  const targets = args.filter((arg) => !arg.startsWith("-"));
  const portSpec = (() => {
    const index = args.findIndex((arg) => arg === "-p");
    if (index >= 0 && args[index + 1]) return args[index + 1];
    const inline = args.find((arg) => arg.startsWith("-p") && arg.length > 2);
    return inline ? inline.slice(2) : "";
  })();
  const target = targets.filter((arg) => !/^\d+([,-]\d+)*$/.test(arg)).pop() ?? "";
  if (!target) return [{ k: "err", text: "nmap: which host? Example: nmap -p 22,80,443 scanme.nmap.org" }];
  if (targets.length > 1 && targets.filter((arg) => !/^\d+([,-]\d+)*$/.test(arg)).length > 1) {
    return [{ k: "err", text: "nmap: one target per run here. Scanning several hosts at once is what a real scanner is for — use your own machine." }];
  }

  const { ports, truncated } = portSpec ? portRange(portSpec) : { ports: TOP_PORTS, truncated: 0 };
  if (!ports.length) return [{ k: "err", text: `nmap: "${portSpec}" is not a port list I can read. Try -p 22,80,443 or -p 1-64.` }];

  let host: string;
  try {
    host = await resolveHost(target);
  } catch (error) {
    const message = error instanceof ToolError ? error.message : String(error);
    return [
      { k: "err", text: `nmap: ${message}` },
      ...(message.includes("not public")
        ? [{ k: "foot" as const, text: `That is a private or loopback address — the box that answers this page is not on your network, so it cannot reach ${hostOfToken(target)} and should not try. Scan it from your own machine: nmap -sV -p- ${hostOfToken(target)}` }]
        : []),
    ];
  }

  const started = Date.now();
  const versioned = flags.some((flag) => /^-(sV|A)$/.test(flag)) || flags.includes("-sV");
  /* one attempt per port, then a second try on the ones that stayed shut: a filtered port and a
     slow port look the same from one handshake, and a scan that calls a live service dead is worse
     than a scan that took 0.2 s longer */
  const first = await mapLimit(ports, CONCURRENCY, (port) => probe(host, port, versioned));
  const retry = first.filter((row) => !row.open);
  const second = retry.length
    ? await mapLimit(retry.map((row) => row.port), Math.min(CONCURRENCY, 6), (port) => probe(host, port, versioned))
    : [];
  const byPort = new Map<number, Probe>();
  for (const row of [...first, ...second]) if (row.open || !byPort.has(row.port)) byPort.set(row.port, row);
  const results = [...byPort.values()];
  const open = results.filter((row) => row.open).sort((a, b) => a.port - b.port);
  const ms = Date.now() - started;

  const lines: Line[] = [
    { k: "title", text: `nmap ${rawArgs || host}`.replace(/\s+/g, " ").trim() },
    { k: "sub", text: `TCP connect scan from Zin's own box · ${ports.length} port${ports.length === 1 ? "" : "s"} · ${(ms / 1000).toFixed(1)} s` },
    { k: "sep" },
    ...open.map((row): Line => ({
      k: "kv",
      key: `${row.port}/tcp`.padEnd(10, " "),
      value: `open  ${PORT_NAMES[row.port] ?? "unknown"}  ${row.ms} ms${row.banner ? `  “${row.banner.slice(0, 70)}”` : ""}`,
    })),
  ];

  if (!open.length) {
    lines.push({ k: "warn", text: "No port answered in this set. The host may be down, filtering everything, or serving on other ports." });
  } else {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `${open.length} open · ${results.length - open.length} closed or filtered` });
  }
  if (truncated) lines.push({ k: "warn", text: `${truncated} more ports in that range were skipped — this box scans at most ${MAX_PORTS} per run.` });
  if (!versioned) lines.push({ k: "text", text: "Add -sV to read what each open port says (banner)." });
  lines.push({ k: "warn", text: "Only scan a host you own or have written permission to test. scanme.nmap.org is the one the Nmap project offers for practice." });
  lines.push({ k: "foot", text: `On your machine, deeper: nmap -sV -sC -O -p- ${host}` });
  return lines;
}

/* ---------------------------------------------------------------- dig / host / nslookup */

const DNS_TYPES = ["A", "AAAA", "MX", "TXT", "NS", "CNAME", "SOA", "CAA"] as const;

async function digCommand(args: string[], command: string): Promise<Line[]> {
  const short = args.includes("+short");
  const typeArg = args.find((arg) => /^[+-]?(A|AAAA|MX|TXT|NS|CNAME|SOA|CAA|ANY)$/i.test(arg) && !arg.startsWith("+"));
  const type = (typeArg ?? "A").replace(/^[+-]/, "").toUpperCase();
  const flagsWithValue = new Set(["+tcp", "+trace", "+dnssec"]);
  const name = args.find((arg) => !arg.startsWith("-") && !arg.startsWith("+") && arg !== typeArg && !flagsWithValue.has(arg)) ?? "";
  if (!name) return [{ k: "err", text: `${command}: which name? Example: ${command} example.com MX` }];

  const wanted: string[] = type === "ANY" ? [...DNS_TYPES] : [type];
  const answers = await mapLimit(wanted, 4, (record) => dns(name, record));
  const lines: Line[] = short ? [] : [
    { k: "title", text: `${command} ${name} ${type}` },
    { k: "sub", text: "DNS over HTTPS (Google resolver) — the same records your resolver would return." },
    { k: "sep" },
  ];
  let found = 0;
  answers.forEach((answer, index) => {
    for (const record of answer.records) {
      found += 1;
      if (short) lines.push({ k: "text", text: record });
      else lines.push({ k: "kv", key: wanted[index], value: `${record}${answer.ttl ? `  (ttl ${answer.ttl}s)` : ""}` });
    }
  });
  if (!found) lines.push({ k: "warn", text: `No ${type} record for ${name}. ${answers[0]?.error ?? ""}`.trim() });
  if (name === "example.com") lines.push({ k: "foot", text: "example.com is a placeholder — put the real domain." });
  return lines;
}

/* ---------------------------------------------------------------- openssl s_client */

async function opensslCommand(args: string[]): Promise<Line[]> {
  const sub = args[0] ?? "";
  if (sub === "rand") {
    const count = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 16);
    const hex = args.includes("-hex");
    const bytes = randomBytes(Math.min(Math.max(count, 1), 256));
    return [{ k: "title", text: `openssl rand ${args.slice(1).join(" ")}` }, { k: "text", text: hex ? bytes.toString("hex") : bytes.toString("base64") }];
  }
  if (sub !== "s_client") {
    return explainer("openssl", `openssl ${args.join(" ")}`, "The certificate checks are the ones that matter here", "openssl s_client -connect host:443");
  }
  const connect = args.find((arg) => arg.startsWith("-connect="))?.slice(9) ?? (() => {
    const index = args.indexOf("-connect");
    return index >= 0 ? args[index + 1] ?? "" : "";
  })();
  if (!connect) return [{ k: "err", text: "openssl s_client: give -connect host:443" }];
  const [rawHost, rawPort] = connect.split(":");
  const host = hostOfToken(rawHost);
  const port = Number(rawPort ?? 443) || 443;

  let info: TlsInfo;
  const started = Date.now();
  try {
    await resolveHost(host);
    info = await tlsInspect(host, port);
  } catch (error) {
    return [{ k: "err", text: `openssl s_client: ${error instanceof Error ? error.message : String(error)}` }];
  }
  const expired = Number.isFinite(info.daysLeft) && info.daysLeft < 0;
  return [
    { k: "title", text: `openssl s_client -connect ${host}:${port}` },
    { k: "sub", text: `Real handshake (${((Date.now() - started) / 1000).toFixed(1)} s) · ${info.protocol} · ${info.cipher}` },
    { k: "sep" },
    { k: "kv", key: "Subject", value: info.subject },
    { k: "kv", key: "Issuer", value: info.issuer },
    {
      k: "kv",
      key: "Valid",
      value: Number.isFinite(info.daysLeft) ? `${info.validFrom} → ${info.validTo}  (${expired ? "EXPIRED" : `${info.daysLeft} days left`})` : "the certificate was not readable on this handshake",
    },
    { k: "kv", key: "SANs", value: info.sans.join(", ") || "—" },
    { k: "kv", key: "SHA-256", value: info.fingerprints.sha256 || "—" },
    ...(info.alpn ? [{ k: "kv" as const, key: "ALPN", value: info.alpn }] : []),
    { k: "sep" },
    !Number.isFinite(info.daysLeft)
      ? { k: "warn", text: "The TLS handshake worked, but the certificate fields did not come back — retry, or run openssl s_client on your machine." }
      : expired
        ? { k: "err", text: "That certificate has expired: every browser shows a warning today. Renew it now." }
        : info.daysLeft <= 14
          ? { k: "warn", text: `Expires in ${info.daysLeft} days — renew before it takes the site down.` }
          : { k: "ok", text: `Certificate valid, ${info.daysLeft} days left.` },
  ];
}

/* ---------------------------------------------------------------- curl */

async function curlCommand(args: string[]): Promise<Line[]> {
  const head = args.includes("-I") || args.includes("--head");
  const includeHeaders = args.includes("-i");
  const showBody = !head;
  const follow = args.includes("-L") || args.includes("--location");
  const methodIndex = args.findIndex((arg) => arg === "-X" || arg === "--request");
  const method = methodIndex >= 0 ? (args[methodIndex + 1] ?? "GET").toUpperCase() : head ? "HEAD" : "GET";
  const dataIndex = args.findIndex((arg) => arg === "-d" || arg === "--data" || arg === "--data-raw");
  const data = dataIndex >= 0 ? args[dataIndex + 1] ?? "" : "";
  const headers: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "-H" || args[index] === "--header") {
      const header = args[index + 1] ?? "";
      const split = header.indexOf(":");
      if (split > 0) headers[header.slice(0, split).trim()] = header.slice(split + 1).trim();
    }
  }
  const target = args.filter((arg) => !arg.startsWith("-")).pop() ?? "";
  if (!target) return [{ k: "err", text: "curl: give an address. Example: curl -I https://example.com" }];

  let url: URL;
  try {
    url = toUrl(target);
    await assertPublicHost(url);
  } catch (error) {
    return [{ k: "err", text: `curl: ${error instanceof ToolError ? error.message : String(error)}` }];
  }

  try {
    const response = await fetchText(url.toString(), {
      method: data ? (method === "HEAD" ? "POST" : method) : method,
      timeout: 12_000,
      maxBytes: head ? 2_000 : 60_000,
      redirect: follow ? "follow" : "manual",
      headers,
      ...(data ? { body: data } : {}),
    } as never);
    const lines: Line[] = [
      { k: "title", text: `curl ${head ? "-I " : ""}${url.toString()}` },
      { k: "sub", text: `${response.status} ${response.ok ? "OK" : "—"} · ${response.ms} ms · ${response.bytes} bytes${follow ? " · followed redirects" : ""}` },
      { k: "sep" },
    ];
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (location) lines.push({ k: "kv", key: "location", value: location });
      if (!follow) lines.push({ k: "text", text: "Add -L to follow the redirect." });
    }
    let count = 0;
    response.headers.forEach((value, key) => {
      if (count < 24) lines.push({ k: "kv", key, value: value.slice(0, 160) });
      count += 1;
    });
    if (showBody && includeHeaders && response.body) {
      lines.push({ k: "sep" });
      lines.push({ k: "text", text: response.body.slice(0, 1_500) || "(empty body)" });
    } else if (showBody && response.body && !head) {
      lines.push({ k: "sep" });
      lines.push({ k: "text", text: response.body.replace(/\s+/g, " ").trim().slice(0, 1_200) || "(empty body)" });
    }
    return lines;
  } catch (error) {
    return [{ k: "err", text: `curl: ${error instanceof Error ? error.message : String(error)}` }];
  }
}

/* ---------------------------------------------------------------- whois (RDAP) */

async function whoisCommand(args: string[]): Promise<Line[]> {
  const target = args.filter((arg) => !arg.startsWith("-")).pop() ?? "";
  const host = hostOfToken(target);
  if (!host) return [{ k: "err", text: "whois: give a domain. Example: whois vercel.com" }];
  try {
    const response = await fetchText(`https://rdap.org/domain/${encodeURIComponent(host)}`, { timeout: 12_000, maxBytes: 200_000 });
    if (!response.ok) return [{ k: "err", text: `whois: RDAP answered ${response.status} for ${host} (not every extension is in RDAP).` }];
    const data = JSON.parse(response.body) as {
      ldhName?: string;
      status?: string[];
      events?: { eventAction: string; eventDate: string }[];
      entities?: { roles?: string[]; vcardArray?: unknown[] }[];
      nameservers?: { ldhName?: string }[];
    };
    const event = (action: string) => data.events?.find((entry) => entry.eventAction === action)?.eventDate?.slice(0, 10) ?? "—";
    const registrar = (data.entities ?? []).find((entity) => entity.roles?.includes("registrar"));
    const name = (() => {
      const vcard = registrar?.vcardArray?.[1];
      if (!Array.isArray(vcard)) return "—";
      const found = (vcard as unknown[][]).find((entry) => entry[0] === "fn");
      return typeof found?.[3] === "string" ? (found[3] as string) : "—";
    })();
    return [
      { k: "title", text: `whois ${data.ldhName ?? host}` },
      { k: "sub", text: "Registry data over RDAP (the modern whois)." },
      { k: "sep" },
      { k: "kv", key: "Registrar", value: name },
      { k: "kv", key: "Registered", value: event("registration") },
      { k: "kv", key: "Expires", value: event("expiration") },
      { k: "kv", key: "Updated", value: event("last changed") },
      { k: "kv", key: "Status", value: (data.status ?? []).join(", ") || "—" },
      { k: "kv", key: "Servers", value: (data.nameservers ?? []).map((server) => server.ldhName).filter(Boolean).join(", ") || "—" },
    ];
  } catch (error) {
    return [{ k: "err", text: `whois: ${error instanceof Error ? error.message : String(error)}` }];
  }
}

/* ---------------------------------------------------------------- nc / ping */

async function netcatCommand(args: string[]): Promise<Line[]> {
  const words = args.filter((arg) => !arg.startsWith("-"));
  const host = hostOfToken(words[0] ?? "");
  const portWord = words[1] ?? "";
  if (!host || !portWord) return [{ k: "err", text: "nc: give a host and a port. Example: nc -zv vercel.com 443" }];
  const { ports } = /^\d+$/.test(portWord) ? { ports: [Number(portWord)] } : portRange(portWord);
  let realHost: string;
  try {
    realHost = await resolveHost(host);
  } catch (error) {
    return [{ k: "err", text: `nc: ${error instanceof ToolError ? error.message : String(error)}` }];
  }
  const results = await mapLimit(ports.slice(0, 16), 8, (port) => probe(realHost, port));
  return [
    { k: "title", text: `nc -zv ${realHost} ${portWord}` },
    { k: "sep" },
    ...results.map((row): Line => ({ k: row.open ? "ok" : "err", text: `${realHost}:${row.port} — ${row.open ? `open (${row.ms} ms)` : "closed or filtered"}` })),
  ];
}

async function pingCommand(args: string[]): Promise<Line[]> {
  const count = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 4);
  const host = hostOfToken(args.filter((arg) => !arg.startsWith("-") && !/^\d+$/.test(arg)).pop() ?? "");
  if (!host) return [{ k: "err", text: "ping: which host? Example: ping -c 4 vercel.com" }];
  let realHost: string;
  try {
    realHost = await resolveHost(host);
  } catch (error) {
    return [{ k: "err", text: `ping: ${error instanceof ToolError ? error.message : String(error)}` }];
  }
  const rounds = Math.min(Math.max(count, 1), 6);
  const probes = await mapLimit(new Array(rounds).fill(0), 3, async (): Promise<Probe> => {
    const https = await probe(realHost, 443, false, 2_000);
    if (https.open) return https;
    return probe(realHost, 80, false, 2_000);
  });
  const alive = probes.filter((row) => row.open);
  const avg = alive.length ? Math.round(alive.reduce((sum, row) => sum + row.ms, 0) / alive.length) : 0;
  return [
    { k: "title", text: `ping -c ${rounds} ${realHost}` },
    { k: "sub", text: "A cloud function cannot send ICMP without root, so this is a TCP handshake test — the same question (is it reachable, how fast) asked on port 443/80." },
    { k: "sep" },
    ...probes.map((row, index): Line => ({ k: row.open ? "text" : "err", text: `seq ${index + 1}: ${row.open ? `${row.ms} ms on :${row.port}` : "no answer"}` })),
    { k: "sep" },
    { k: "kv", key: "received", value: `${alive.length}/${rounds}` },
    { k: "kv", key: "avg", value: alive.length ? `${avg} ms (TCP)` : "—" },
  ];
}

/* ---------------------------------------------------------------- tiny text tools */

function textStage(command: string, args: string[], input: string): Line[] | null {
  /* flags are flags: `head -2` means two lines of the input, not the literal text "-2" */
  const operands = args.filter((arg) => !/^-[A-Za-zv]+$|^-\d+$|^--?[a-z-]+$/i.test(arg));
  const joined = operands.join(" ");
  const source = joined ? unquote(joined) : input;
  switch (command) {
    case "echo":
      return [{ k: "text", text: joined }];
    case "base64": {
      const decode = args.includes("-d") || args.includes("--decode");
      const payload = operands.join(" ");
      if (decode) {
        try {
          return [{ k: "text", text: Buffer.from((payload || input).trim(), "base64").toString("utf8") }];
        } catch {
          return [{ k: "err", text: "base64: that is not valid base64." }];
        }
      }
      return [{ k: "text", text: Buffer.from(payload || input).toString("base64") }];
    }
    case "md5sum":
    case "sha1sum":
    case "sha256sum":
    case "sha512sum": {
      const algorithm = command.replace("sum", "");
      const payload = source || "";
      if (!payload) return [{ k: "err", text: `${command}: give the text to hash (this box has no files of yours to read).` }];
      return [{ k: "text", text: `${createHash(algorithm).update(payload).digest("hex")}  ${payload.length > 40 ? `${payload.slice(0, 40)}…` : payload}` }];
    }
    case "wc": {
      const body = source || "";
      const lines = body ? body.split("\n").length : 0;
      const words = body.trim() ? body.trim().split(/\s+/).length : 0;
      const bytes = Buffer.byteLength(body);
      return [{ k: "text", text: `${String(lines).padStart(7)} ${String(words).padStart(7)} ${String(bytes).padStart(7)}` }];
    }
    case "seq": {
      /* seq LAST · seq FIRST LAST · seq FIRST STEP LAST — a generator, so the filters after a pipe
         have something real to filter. Capped like everything else here. */
      const nums = operands.map((arg) => Number(arg)).filter((value) => Number.isFinite(value) && Math.abs(value) <= 1_000_000);
      if (!nums.length) return [{ k: "err", text: "seq: give a last number, or first and last, or first step last." }];
      const first = nums.length === 1 ? 1 : nums[0];
      const last = nums.length === 1 ? nums[0] : nums[1];
      const step = nums.length >= 3 ? nums[2] : 1;
      if (!step) return [{ k: "err", text: "seq: the step cannot be zero." }];
      const rows: string[] = [];
      for (let value = first; step > 0 ? value <= last : value >= last; value += step) {
        rows.push(Number.isInteger(value) ? String(value) : value.toFixed(2));
        if (rows.length >= 200) break;
      }
      if (!rows.length) return [{ k: "err", text: `seq: nothing between ${first} and ${last} at step ${step}.` }];
      return rows.map((row): Line => ({ k: "text", text: row }));
    }
    case "head": {
      const n = Number(args.map((arg) => arg.replace(/^-/, "")).find((arg) => /^\d+$/.test(arg)) ?? 10);
      return (source || "").split("\n").slice(0, Math.min(n, 200)).map((row): Line => ({ k: "text", text: row }));
    }
    case "tail": {
      const n = Number(args.map((arg) => arg.replace(/^-/, "")).find((arg) => /^\d+$/.test(arg)) ?? 10);
      return (source || "").split("\n").slice(-Math.min(n, 200)).map((row): Line => ({ k: "text", text: row }));
    }
    case "grep": {
      const pattern = operands[0] ?? "";
      const ignoreCase = args.includes("-i");
      const invert = args.includes("-v");
      if (!pattern) return [{ k: "err", text: "grep: give a pattern." }];
      let test: RegExp;
      try {
        test = new RegExp(pattern, ignoreCase ? "i" : "");
      } catch {
        return [{ k: "err", text: `grep: "${pattern}" is not a valid pattern.` }];
      }
      const hits = (input || "").split("\n").filter((row) => test.test(row) !== invert);
      return hits.length ? hits.slice(0, 200).map((row): Line => ({ k: "text", text: row })) : [{ k: "warn", text: "no match" }];
    }
    case "sort":
      return [{ k: "text", text: (input || "").split("\n").sort((a, b) => a.localeCompare(b)).join("\n") }];
    case "uniq": {
      const rows = (input || "").split("\n");
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row, (counts.get(row) ?? 0) + 1);
      const showCounts = args.includes("-c");
      return [...counts.entries()].map(([row, count]): Line => ({ k: "text", text: showCounts ? `${String(count).padStart(7)} ${row}` : row }));
    }
    case "cut": {
      const delimiter = (args.find((arg) => arg.startsWith("-d")) ?? "-d,").slice(2);
      const field = Number((args.find((arg) => arg.startsWith("-f")) ?? "-f1").slice(2)) - 1;
      return (input || "").split("\n").map((row): Line => ({ k: "text", text: row.split(delimiter)[field] ?? "" }));
    }
    case "tr": {
      const [from = "", to = ""] = args.filter((arg) => !arg.startsWith("-"));
      if (!from) return [{ k: "err", text: "tr: give two sets, e.g. tr a-z A-Z" }];
      let result = input || "";
      for (let index = 0; index < from.length; index += 1) {
        result = result.split(from[index]).join(to[index] ?? "");
      }
      return [{ k: "text", text: result }];
    }
    case "rev":
      return (input || "").split("\n").map((row): Line => ({ k: "text", text: row.split("").reverse().join("") }));
    case "jq": {
      const path = args.find((arg) => !arg.startsWith("-")) ?? ".";
      let data: unknown;
      try {
        data = JSON.parse(input || "null");
      } catch {
        return [{ k: "err", text: "jq: the input (or the argument) is not JSON." }];
      }
      const walk = (value: unknown, keys: string[]): unknown => {
        if (!keys.length) return value;
        if (value === null || typeof value !== "object") return undefined;
        return walk((value as Record<string, unknown>)[keys[0]], keys.slice(1));
      };
      const keys = path.replace(/^\./, "").split(".").filter(Boolean);
      const picked = walk(data, keys);
      return [{ k: "text", text: JSON.stringify(picked ?? null, null, 2).slice(0, 4_000) }];
    }
    case "date":
      return [{ k: "text", text: `${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC` }];
    case "uuidgen":
    case "uuid":
      return [{ k: "text", text: crypto.randomUUID() }];
    case "urlencode":
      return [{ k: "text", text: encodeURIComponent(source || "") }];
    case "urldecode":
      return [{ k: "text", text: decodeURIComponent(source || "") }];
    default:
      return null;
  }
}

/* ---------------------------------------------------------------- explains what it will not run */

type Explanation = { what: string; why: string; instead: string; local?: string };

const EXPLAIN: Record<string, Explanation> = {
  sudo: { what: "runs one command as root", why: "there is no root on a serverless function, and no machine of yours here", instead: "run it on your own machine: sudo <command>", local: "sudo apt update && sudo apt install nmap" },
  apt: { what: "installs packages on Debian/Ubuntu", why: "the function's filesystem is read-only and rebuilt on every request — an install would vanish", instead: "install on your machine, or on a VPS you control", local: "sudo apt update && sudo apt install nmap dnsutils whois curl" },
  systemctl: { what: "starts and stops services", why: "there are no long-lived services in a serverless function", instead: "use it on your server: systemctl status nginx", local: "sudo systemctl status nginx" },
  ssh: { what: "opens an encrypted shell on a remote machine", why: "opening an interactive shell from a web request is not something this page does", instead: "run it from your machine; the agent can explain the flags and read the output you paste", local: "ssh -i ~/.ssh/key user@server" },
  docker: { what: "runs containers", why: "a container inside a function is not possible on free hosting", instead: "run it locally, or ask the agent to write the Dockerfile and the compose file", local: "docker build -t app . && docker run -p 3000:3000 app" },
  tcpdump: { what: "captures packets on an interface", why: "raw sockets need root and a real network card", instead: "capture on your machine, then hand the .pcap to reverse_engineering (pcap action) — it reads it without Wireshark", local: "sudo tcpdump -i any -w capture.pcap port 443" },
  traceroute: { what: "shows the path a packet takes", why: "it needs raw ICMP/UDP sockets and root", instead: "run it on your machine; the port and DNS checks here already answer whether the host is reachable", local: "traceroute -T -p 443 vercel.com" },
  hydra: { what: "tries passwords against a login", why: "this is a brute-force attack. Running it against a system you do not own is a crime in every country, and the answer here would be a credential-stuffing service", instead: "if it is your own login: test it yourself, add rate limiting and 2FA (the security audit lists what is missing). If it is a client's: written authorisation, scoped engagement.", local: "# on your own lab only" },
  medusa: { what: "tries passwords against a login", why: "same as hydra: an attack tool, refused here", instead: "harden the login instead — rate limits, lockout, 2FA, and check the audit for exposed panels", local: "# own lab only" },
  sqlmap: { what: "automates SQL injection", why: "it attacks live applications. Without written permission on the target it is illegal, and this endpoint would be a weapon as a service", instead: "if it is your app: we can read the code and fix the query (send the repo or the file). Test on your own staging with authorisation.", local: "sqlmap -u 'https://your-staging/?id=1' --batch" },
  metasploit: { what: "an exploit framework", why: "exploitation is refused here, for the same legal reason", instead: "for your own systems: patch management and the audit report. For clients: a signed scope and a lab.", local: "# own lab only" },
  msfconsole: { what: "an exploit framework", why: "exploitation is refused here", instead: "patch and audit instead; if you have written authorisation, run it from a lab you control", local: "# own lab only" },
  hashcat: { what: "cracks password hashes", why: "it is only legal on hashes you own; running it as a service would be an attack service", instead: "if you found hashes in your own code or dump: rotate the secrets now, and check how they were stored (bcrypt/argon2, not MD5)", local: "hashcat -m 0 hashes.txt wordlist.txt" },
  john: { what: "cracks password hashes", why: "same as hashcat: refused as a service", instead: "rotate the credentials and fix the storage; the agent can review the hashing code", local: "john --wordlist=rockyou.txt hashes.txt" },
  aircrack: { what: "attacks Wi-Fi encryption", why: "it needs a wireless card in monitor mode and it attacks networks around you — refused", instead: "for your own network: WPA3, strong passphrase, and the router's admin password changed", local: "sudo aircrack-ng capture.cap" },
  masscan: { what: "scans the whole internet very fast", why: "mass scanning is refused: it is abuse of other people's hosts, and it is how blocklists get built", instead: "scan only your own hosts — nmap here, or a full nmap on your machine", local: "nmap -sV -p- your-own-host" },
  "apt-get": { what: "installs packages on Debian/Ubuntu", why: "the function's filesystem is read-only and rebuilt on every request — an install would vanish", instead: "install on your machine or a VPS you control", local: "sudo apt-get update && sudo apt-get install -y nmap dnsutils whois curl" },
  yum: { what: "installs packages on RHEL/CentOS", why: "no writable system to install into", instead: "on your machine", local: "sudo yum install -y nmap" },
  dnf: { what: "installs packages on Fedora", why: "no writable system to install into", instead: "on your machine", local: "sudo dnf install -y nmap" },
  brew: { what: "installs packages on macOS", why: "no macOS here, and no writable system", instead: "on your Mac", local: "brew install nmap jq" },
  pacman: { what: "installs packages on Arch", why: "no writable system to install into", instead: "on your machine", local: "sudo pacman -S nmap jq" },
  chmod: { what: "changes file permissions", why: "there are no files of yours here — the function sees no disk that survives", instead: "on your machine, and be careful with 777: it makes a file executable and writable by everyone", local: "chmod 600 ~/.ssh/id_ed25519" },
  chown: { what: "changes file ownership", why: "no files of yours, and no root to change ownership with", instead: "on your machine with sudo", local: "sudo chown -R $USER:$USER ./project" },
  mkdir: { what: "creates a directory", why: "the filesystem is read-only and rebuilt on every request", instead: "on your machine", local: "mkdir -p ./project" },
  rm: { what: "deletes files", why: "nothing of yours is stored on this box, so there is nothing to delete — and a delete here would be a delete that never happened", instead: "on your machine (careful: rm has no undo)", local: "rm -i file.txt" },
  cp: { what: "copies files", why: "no files of yours here", instead: "on your machine", local: "cp -r src backup/src" },
  mv: { what: "moves files", why: "no files of yours here", instead: "on your machine", local: "mv old.txt new.txt" },
  git: { what: "version control", why: "there is no repository of yours on this box", instead: "on your machine; if you want the site's code read, send the repo link to understand_repo", local: "git clone https://github.com/you/repo && git log --oneline -20" },
  kubectl: { what: "talks to a Kubernetes cluster", why: "no cluster and no kubeconfig here", instead: "on your machine, or give the agent the manifests to review", local: "kubectl get pods -A" },
  "docker-compose": { what: "runs a multi-container stack", why: "no containers on free hosting", instead: "locally; the agent can write the compose file", local: "docker compose up -d" },
  iptables: { what: "the firewall", why: "no root and no network interface of yours", instead: "on your server; ask the agent for the exact rules", local: "sudo iptables -L -n -v" },
  ufw: { what: "a firewall front-end", why: "no root here", instead: "on your server", local: "sudo ufw status verbose" },
  crontab: { what: "schedules jobs", why: "nothing runs between requests; there is no cron", instead: "use your Vercel cron or your own server; the agent can write the schedule", local: "crontab -l" },
  nikto: { what: "looks for known web-server problems", why: "it sends thousands of probes at a host, which is not something a web request should do to somebody else's server", instead: "the security audit here covers the same ground passively, and nmap covers ports", local: "nikto -h https://your-own-site" },
  gobuster: { what: "guesses hidden paths", why: "path brute-forcing another site is abuse; on your own site it is fine from your own machine", instead: "the audit already checks the paths that matter (/.env, /.git/config, /server-status, backups)", local: "gobuster dir -u https://your-site -w wordlist.txt" },
  ffuf: { what: "fuzzes parameters and paths", why: "same reason as gobuster", instead: "run it against your staging, with authorisation", local: "ffuf -u https://your-staging/FUZZ -w wordlist.txt" },
  nmap: { what: "the network mapper", why: "the flags you asked for (OS detection, SYN, NSE scripts) need root and raw sockets", instead: "the TCP connect scan here is the honest part; run the full command on your machine", local: "sudo nmap -sS -sV -sC -O -p- host" },
};

function explainer(command: string, line: string, why: string, local?: string): Line[] {
  const known = EXPLAIN[command];
  return [
    { k: "title", text: line },
    { k: "warn", text: `${command}: this one does not run here.` },
    { k: "sep" },
    { k: "kv", key: "What it is", value: known?.what ?? "a command that needs a real machine" },
    { k: "kv", key: "Why not here", value: known?.why ?? "it edits a filesystem, installs software, or needs root — none of which a serverless function has" },
    { k: "kv", key: "Do this instead", value: known?.instead ?? "run it on your machine and paste the output; the agent reads it and tells you what it means" },
    {
      k: "foot" as const,
      text: (() => {
        const line = known?.local ?? local ?? "";
        if (!line) return why;
        return line.startsWith("#") ? line : `On your machine: ${line}`;
      })(),
    },
  ];
}

/* ---------------------------------------------------------------- whoami / uname */

function runtimeLines(command: string): Line[] {
  const base: Line[] = [
    { k: "title", text: command },
    { k: "sub", text: "This is the box that answered the request — not your computer." },
    { k: "sep" },
  ];
  if (command === "whoami" || command === "id") {
    return [...base, { k: "kv", key: "user", value: "serverless function (no root, no login, no home directory)" }, { k: "kv", key: "groups", value: "—" }, { k: "foot", text: "On your machine: whoami — Linux shows your username, `id` the uid and groups." }];
  }
  if (command === "pwd") return [...base, { k: "text", text: "/" }, { k: "foot", text: "The filesystem is read-only and rebuilt on every request. Nothing you write here survives." }];
  if (command === "hostname") return [...base, { k: "text", text: "vercel-fn" }, { k: "foot", text: "Your hostname: hostname -f" }];
  if (command === "df") return [...base, { k: "text", text: "the function's filesystem is read-only and rebuilt on every request — there is nothing to fill" }, { k: "foot", text: "On your machine: df -h" }];
  if (command === "ps" || command === "top" || command === "free") return [...base, { k: "text", text: `one process is running: this request (${Math.round(process.memoryUsage().rss / 1_048_576)} MB)` }, { k: "foot", text: `On your machine: ${command}` }];
  if (command === "env") return [...base, { k: "text", text: "no environment is shown here: the variables this function holds are the site's own secrets, not yours to read" }, { k: "foot", text: "On your machine: env | sort" }];
  return [
    ...base,
    { k: "kv", key: "os", value: `${process.platform} (${process.arch})` },
    { k: "kv", key: "node", value: process.version },
    { k: "kv", key: "time", value: new Date().toISOString() },
    { k: "kv", key: "memory", value: `${Math.round(process.memoryUsage().rss / 1_048_576)} MB resident` },
    { k: "foot", text: "On your machine: uname -a && cat /etc/os-release" },
  ];
}

/* ---------------------------------------------------------------- the entry point */

const NETWORK = new Set(["nmap", "dig", "host", "nslookup", "openssl", "curl", "wget", "whois", "nc", "netcat", "ping", "scan", "port", "tls"]);
const TEXT = new Set(["seq", "echo", "base64", "md5sum", "sha1sum", "sha256sum", "sha512sum", "wc", "head", "tail", "grep", "sort", "uniq", "cut", "tr", "rev", "jq", "date", "uuidgen", "uuid", "urlencode", "urldecode"]);
const LOCAL = new Set(["whoami", "id", "pwd", "hostname", "uname", "df", "ps", "top", "free", "lsb_release", "env", "which"]);

export function isOpsCommand(raw: string): boolean {
  const command = tokens(raw.trim().replace(/^\$\s*/, ""))[0]?.toLowerCase() ?? "";
  return NETWORK.has(command) || TEXT.has(command) || LOCAL.has(command) || command in EXPLAIN;
}

/** Runs one Linux-shaped command for real, or explains why it cannot and what to do instead. */
export async function runOps(raw: string): Promise<OpsRun | null> {
  const line = raw.trim().replace(/^\$\s*/, "");
  if (!line) return null;

  /* pipelines: `dig example.com +short | head -2`, `echo '{"a":1}' | jq .a` */
  const stages = line.split("|").map((stage) => stage.trim()).filter(Boolean);
  if (stages.length > 1) {
    const first = await runOps(stages[0]);
    if (!first) return null;
    const carried = first.lines
      .filter((row) => row.k === "text" || row.k === "ok" || row.k === "kv")
      .map((row) => (row.k === "kv" ? row.value : row.text))
      .join("\n");
    let input = carried;
    /* a pipeline prints the last command's output, not every stage's — the first command only feeds
       the next one. (`nmap … | head` is not a thing, so this is the honest rule.) */
    const out: Line[] = [first.lines[0]].filter((row): row is Line => Boolean(row));
    for (const stage of stages.slice(1)) {
      const [command = "", ...rest] = tokens(stage);
      const result = textStage(command.toLowerCase(), rest, input);
      if (!result) {
        out.push({ k: "err", text: `${command}: only the text filters work on the right side of a pipe here (head, tail, grep, sort, uniq, cut, tr, jq, wc).` });
        break;
      }
      out.push({ k: "sep" }, ...result);
      input = result.map((row) => (row.k === "text" || row.k === "warn" ? row.text : "")).join("\n");
    }
    return { tool: "ops", title: stages[0], ms: first.ms, lines: out };
  }

  const [rawCommand = "", ...args] = tokens(line);
  const command = rawCommand.toLowerCase();
  const started = Date.now();
  const finish = (title: string, lines: Line[]): OpsRun => ({ tool: "ops", title, ms: Date.now() - started, lines });

  /* aliases people actually type */
  const alias = command === "scan" ? "nmap" : command === "port" ? "nc" : command === "tls" ? "openssl" : command === "wget" ? "curl" : command === "netcat" ? "nc" : command;

  if (alias === "nmap") return finish(`nmap ${args.join(" ")}`, await nmap(args, args.join(" ")));
  if (alias === "dig" || alias === "host" || alias === "nslookup") return finish(`${command} ${args.join(" ")}`, await digCommand(args, command));
  if (alias === "openssl") return finish(`openssl ${args.join(" ")}`, await opensslCommand(args));
  if (alias === "curl") return finish(`curl ${args.join(" ")}`, await curlCommand(args));
  if (alias === "whois") return finish(`whois ${args.join(" ")}`, await whoisCommand(args));
  if (alias === "nc") return finish(`nc ${args.join(" ")}`, await netcatCommand(args));
  if (alias === "ping") return finish(`ping ${args.join(" ")}`, await pingCommand(args));

  const text = textStage(command, args, "");
  if (text) return finish(line, text);

  if (command === "which") {
    const wanted = (args[0] ?? "").toLowerCase();
    const here = NETWORK.has(wanted) || TEXT.has(wanted) || wanted in EXPLAIN || LOCAL.has(wanted);
    return finish(`which ${wanted}`, [
      { k: "title", text: `which ${wanted || "(nothing)"}` },
      here
        ? { k: "ok" as const, text: `${wanted}: runs here${wanted in EXPLAIN ? ` (the honest subset — ${wanted} needs root or a real machine for the rest, and the explanation says which)` : ""} — type it` }
        : { k: "err" as const, text: `${wanted}: not in this shell. Type help for what runs here, or cmd <what you want to do> for the command book.` },
    ]);
  }

  if (LOCAL.has(command)) return finish(command, runtimeLines(command));

  if (command in EXPLAIN) {
    return finish(line, explainer(command, line, "run it where the machine is", EXPLAIN[command].local));
  }

  return null;
}

/** One line for the help screen: what now really runs. */
export const OPS_HELP: { id: string; what: string }[] = [
  { id: "nmap -p 22,80,443 host", what: "a real TCP connect scan (open ports, -sV reads the banner)" },
  { id: "dig host MX", what: "real DNS records: A, AAAA, MX, TXT, NS, CNAME, SOA, CAA (+short for the raw value)" },
  { id: "openssl s_client -connect host:443", what: "a real TLS handshake: certificate, issuer, days left, cipher" },
  { id: "curl -I https://url", what: "status, headers, redirects, body head — one real request" },
  { id: "whois domain", what: "registrar, registration and expiry dates over RDAP" },
  { id: "nc -zv host 5432", what: "is one port open, from here" },
  { id: "ping -c 4 host", what: "reachability and latency, measured with TCP (ICMP needs root)" },
  { id: "sha256sum text · base64 · jq .key · head · grep", what: "text work, with pipes between them" },
];
