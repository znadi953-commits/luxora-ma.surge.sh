import type { Line, ToolRun } from "./types";
import { assertPublicHost, dns, fetchText, isPrivateIp, mapLimit, toUrl, toolFloor, ToolError } from "./util";

/* Host check, in the spirit of nmap (NPSL). A cloud function cannot do a raw port scan (and
   should not), so this does the honest part from here: DNS, then a short list of web ports,
   each one opened as a normal HTTP request and timed. Anything beyond that — SYN scans, OS
   detection, NSE scripts — belongs to nmap on your own machine. */

const PORTS: { port: number; scheme: "http" | "https"; label: string }[] = [
  { port: 443, scheme: "https", label: "https" },
  { port: 80, scheme: "http", label: "http" },
  { port: 8443, scheme: "https", label: "https-alt" },
  { port: 8080, scheme: "http", label: "http-alt" },
  { port: 3000, scheme: "http", label: "dev server" },
  { port: 5000, scheme: "http", label: "dev server" },
];

export async function runHost(input: string): Promise<ToolRun> {
  const started = Date.now();
  let host: string;
  try {
    const url = toUrl(input);
    await assertPublicHost(url);
    host = url.hostname.replace(/^\[|\]$/g, "");
  } catch (error) {
    return {
      tool: "host",
      title: "Host check",
      ms: 0,
      lines: [{ k: "title", text: `host ${input}` }, { k: "err", text: error instanceof ToolError ? error.message : String(error) }],
    };
  }

  const [a, aaaa, ns, mx] = await Promise.all([dns(host, "A"), dns(host, "AAAA"), dns(host, "NS"), dns(host, "MX")]);
  const addresses = [...a.records, ...aaaa.records];

  const sweeps = await mapLimit(PORTS, PORTS.length, async (entry) => {
    const target = `${entry.scheme}://${host.includes(":") ? `[${host}]` : host}:${entry.port}/`;
    try {
      const result = await fetchText(target, { timeout: 6_000, maxBytes: 8_000, redirect: "manual" });
      return { entry, open: true, status: result.status, server: result.headers.get("server") ?? result.headers.get("x-powered-by") ?? "—", ms: result.ms };
    } catch {
      return { entry, open: false, status: 0, server: "", ms: 0 };
    }
  });

  const open = sweeps.filter((row) => row.open);

  const lines: Line[] = [
    { k: "title", text: `host ${host}` },
    { k: "sub", text: "DNS plus web ports, opened one by one from Zin's cloud. No raw scanning." },
    { k: "sep" },
  ];

  if (!addresses.length) {
    lines.push({ k: "err", text: `${host} does not resolve — it may not exist, or it may be IPv4-only behind a broken resolver.` });
    return { tool: "host", title: `Host check — ${host}`, ms: toolFloor(started), lines };
  }

  lines.push({ k: "kv", key: "Addresses", value: addresses.map((address) => `${address}${isPrivateIp(address) ? " (private)" : ""}`).join(", ") });
  if (ns.records.length) lines.push({ k: "kv", key: "Nameservers", value: ns.records.map((row) => row.replace(/\.$/, "")).join(", ") });
  if (mx.records.length) lines.push({ k: "kv", key: "Mail hosts", value: mx.records.map((row) => row.split(/\s+/).slice(1).join(" ").replace(/\.$/, "")).join(", ") });

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: `PORT      STATE   SERVICE          ANSWER` });
  for (const row of sweeps) {
    lines.push({
      k: row.open ? "ok" : "text",
      text: `${String(row.entry.port).padEnd(9)} ${row.open ? "open   " : "closed "} ${row.entry.label.padEnd(16)} ${row.open ? `${row.status} · ${row.server} · ${row.ms} ms` : "no answer in 6 s"}`,
    });
  }

  const fastest = open.filter((row) => row.ms > 0).sort((left, right) => left.ms - right.ms)[0];
  if (fastest) {
    lines.push({ k: "sep" });
    lines.push({ k: "kv", key: "Fastest path", value: `${fastest.entry.scheme}://${host}:${fastest.entry.port} in ${fastest.ms} ms` });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: `On your own machine (nmap):` });
  lines.push({ k: "ok", text: `nmap -Pn -sV ${host}` });
  lines.push({ k: "ok", text: `nmap -Pn -p 1-1000 --open ${host}` });
  lines.push({ k: "text", text: "Scan only hosts you own or have written permission to test." });

  return { tool: "host", title: `Host check — ${host}`, ms: toolFloor(started), lines };
}
