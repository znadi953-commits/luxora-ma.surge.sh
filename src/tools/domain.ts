import type { Line, ToolRun } from "./types";
import { certificateLog, dns, fetchJson, fetchText, hostOf, namesUnder, titleOf, toolFloor, ToolError } from "./util";

/* Domain footprint, in the spirit of spiderfoot (MIT): the passive checks that answer without
   logging in anywhere — DNS, certificate transparency (crt.sh), the web server, robots,
   security.txt, and how old the page is on the Wayback Machine. */

const MAIL = [
  ["google", "Google Workspace"],
  ["outlook", "Microsoft 365"],
  ["protection.outlook", "Microsoft 365"],
  ["ovh", "OVH"],
  ["zoho", "Zoho"],
  ["yandex", "Yandex"],
  ["mail.ru", "Mail.ru"],
  ["protonmail", "Proton"],
  ["ionos", "IONOS"],
  ["gandi", "Gandi"],
  ["cloudflare", "Cloudflare (mail routing)"],
  ["mimecast", "Mimecast"],
  ["pphosted", "Proofpoint"],
  ["amazonaws", "Amazon SES / WorkMail"],
  ["mailgun", "Mailgun"],
  ["sendgrid", "SendGrid"],
  ["titan.email", "Titan"],
  ["hostinger", "Hostinger"],
];

function mailProvider(mx: string[]): string {
  const joined = mx.join(" ").toLowerCase();
  const hit = MAIL.find(([needle]) => joined.includes(needle));
  return hit ? hit[1] : mx.length ? "self-hosted or unknown" : "no mail records";
}

function certDate(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

export async function runDomain(input: string): Promise<ToolRun> {
  const started = Date.now();
  let host: string;
  try {
    host = hostOf(input);
  } catch (error) {
    return {
      tool: "domain",
      title: "Domain footprint",
      ms: 0,
      lines: [{ k: "title", text: `domain ${input}` }, { k: "err", text: error instanceof ToolError ? error.message : String(error) }],
    };
  }
  if (!host.includes(".")) {
    return { tool: "domain", title: "Domain footprint", ms: 0, lines: [{ k: "title", text: `domain ${host}` }, { k: "err", text: "Give a full domain, e.g. domain vercel.com" }] };
  }

  const [a, aaaa, mx, ns, txt, caa, certs, web] = await Promise.all([
    dns(host, "A"),
    dns(host, "AAAA"),
    dns(host, "MX"),
    dns(host, "NS"),
    dns(host, "TXT"),
    dns(host, "CAA"),
    certificateLog(host),
    fetchText(`https://${host}`, { timeout: 9_000, maxBytes: 120_000 }).catch(() => null),
  ]);

  const subdomains = certs.entries.length
    ? namesUnder(certs.entries, host)
        .filter((name) => name !== host)
        .slice(0, 500)
        .sort()
    : [];

  const newestCert = certs.entries.length
    ? [...certs.entries].sort((left, right) => String(right.notAfter).localeCompare(String(left.notBefore)))[0]
    : null;

  const lookup = await Promise.all(
    ["robots.txt", "sitemap.xml", ".well-known/security.txt"].map(async (path) => {
      try {
        const result = await fetchText(`https://${host}/${path}`, { timeout: 6_000, maxBytes: 20_000 });
        return { path, ok: result.status === 200, status: result.status, size: result.body.length };
      } catch {
        return { path, ok: false, status: 0, size: 0 };
      }
    }),
  );

  const wayback = await fetchJson<{ archived_snapshots?: { closest?: { timestamp?: string; url?: string } } }>(
    `https://archive.org/wayback/available?url=${encodeURIComponent(host)}`,
    { timeout: 8_000 },
  );
  const oldest = wayback?.archived_snapshots?.closest;

  const lines: Line[] = [
    { k: "title", text: `domain ${host}` },
    { k: "sub", text: "Passive checks only: DNS over HTTPS, certificate logs, one web request. Nothing was scanned." },
    { k: "sep" },
    { k: "kv", key: "IPv4", value: a.records.length ? a.records.join(", ") : "none" },
    { k: "kv", key: "IPv6", value: aaaa.records.length ? aaaa.records.join(", ") : "none" },
    { k: "kv", key: "Nameservers", value: ns.records.length ? ns.records.map((row) => row.replace(/\.$/, "")).join(", ") : "none" },
    { k: "kv", key: "Mail", value: `${mailProvider(mx.records)}${mx.records.length ? ` — ${mx.records.map((row) => row.split(/\s+/).slice(1).join(" ").replace(/\.$/, "")).join(", ")}` : ""}` },
  ];

  const spf = txt.records.filter((row) => /v=spf1/i.test(row)).map((row) => row.replace(/"/g, ""));
  if (spf.length) lines.push({ k: "kv", key: "SPF", value: spf[0].slice(0, 160) });
  if (caa.records.length) lines.push({ k: "kv", key: "CAA", value: caa.records.slice(0, 3).join(" · ") });

  lines.push({ k: "sep" });
  lines.push({ k: "kv", key: "Web answer", value: web ? `${web.status} ${web.headers.get("server") ?? "?"} · ${web.ms} ms` : "no answer over https" });
  if (web) {
    const secure = [
      web.headers.get("strict-transport-security") ? "HSTS" : "",
      web.headers.get("content-security-policy") ? "CSP" : "",
      web.headers.get("x-frame-options") ? "X-Frame-Options" : "",
    ].filter(Boolean);
    lines.push({ k: "kv", key: "Page title", value: titleOf(web.body) || "—" });
    lines.push({ k: "kv", key: "Security headers", value: secure.length ? secure.join(", ") : "none of HSTS, CSP, X-Frame-Options" });
  }

  lines.push({ k: "sep" });
  if (newestCert) {
    lines.push({ k: "kv", key: "Newest certificate", value: `${certDate(newestCert.notBefore)} → ${certDate(newestCert.notAfter)}` });
    if (newestCert.issuer) lines.push({ k: "kv", key: "Issued by", value: newestCert.issuer.slice(0, 120) });
  } else {
    lines.push({ k: "warn", text: "Neither certificate log answered this time (crt.sh and Cert Spotter are both rate-limited). Everything else above still came back." });
  }
  lines.push({ k: "kv", key: "Certificates logged", value: certs.entries.length ? `${certs.entries.length} entries · ${certs.source}` : "—" });

  if (subdomains.length) {
    lines.push({ k: "sep" });
    lines.push({ k: "ok", text: `${subdomains.length} subdomain name${subdomains.length === 1 ? "" : "s"} in the certificate logs` });
    const shown = subdomains.slice(0, 30);
    lines.push({ k: "text", text: shown.join("  ·  ") + (subdomains.length > shown.length ? `  … +${subdomains.length - shown.length} more` : "") });
  }

  lines.push({ k: "sep" });
  for (const row of lookup) {
    lines.push({ k: row.ok ? "ok" : "text", text: `${row.ok ? "found" : "no"}  /${row.path}${row.ok ? ` (${row.size} bytes)` : ""}` });
  }
  if (oldest?.timestamp) {
    const date = `${oldest.timestamp.slice(0, 4)}-${oldest.timestamp.slice(4, 6)}-${oldest.timestamp.slice(6, 8)}`;
    lines.push({ k: "kv", key: "Wayback snapshot", value: date, href: oldest.url });
  } else {
    lines.push({ k: "text", text: "no snapshot on the Wayback Machine" });
  }

  return { tool: "domain", title: `Domain footprint — ${host}`, ms: toolFloor(started), lines };
}
