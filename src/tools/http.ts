import type { Line, ToolRun } from "./types";
import { assertPublicHost, certificateLog, fetchText, toUrl, toolFloor, truncate, ToolError, UA } from "./util";

/* HTTP inspector, in the spirit of wireshark (GPL-2.0): the conversation between a browser and
   the server — every hop of the redirect chain, the response headers and cookies, an audit of
   the security headers, and the certificate that signed the site. */

const SECURITY_HEADERS: { header: string; about: string }[] = [
  { header: "strict-transport-security", about: "forces https" },
  { header: "content-security-policy", about: "blocks injected scripts" },
  { header: "x-content-type-options", about: "no MIME sniffing" },
  { header: "x-frame-options", about: "no clickjacking" },
  { header: "referrer-policy", about: "leaks less to other sites" },
  { header: "permissions-policy", about: "limits camera/mic/geo" },
];

export async function runHttp(input: string): Promise<ToolRun> {
  const started = Date.now();
  let url: URL;
  try {
    url = toUrl(input);
    await assertPublicHost(url);
  } catch (error) {
    return {
      tool: "http",
      title: "HTTP inspector",
      ms: 0,
      lines: [{ k: "title", text: `http ${input}` }, { k: "err", text: error instanceof ToolError ? error.message : String(error) }],
    };
  }

  const hops: { url: string; status: number; location: string; ms: number }[] = [];
  let current = url;
  let last: Awaited<ReturnType<typeof fetchText>> | null = null;
  for (let index = 0; index < 6; index++) {
    let hop;
    try {
      hop = await fetchText(current.toString(), { redirect: "manual", timeout: 10_000, maxBytes: 40_000 });
    } catch (error) {
      return {
        tool: "http",
        title: "HTTP inspector",
        ms: toolFloor(started),
        lines: [
          { k: "title", text: `http ${url.toString()}` },
          { k: "err", text: `No answer: ${error instanceof ToolError ? error.message : String(error)}` },
          { k: "text", text: "The host may not serve https on that name, or it is refusing this network." },
        ],
      };
    }
    const location = hop.headers.get("location") ?? "";
    hops.push({ url: current.toString(), status: hop.status, location, ms: hop.ms });
    last = hop;
    if (hop.status >= 300 && hop.status < 400 && location) {
      try {
        current = new URL(location, current);
      } catch {
        break;
      }
      if (hops.length >= 6) break;
      continue;
    }
    break;
  }

  if (!last) return { tool: "http", title: "HTTP inspector", ms: 0, lines: [{ k: "err", text: "Nothing to show." }] };

  const headers: [string, string][] = [];
  last.headers.forEach((value, key) => {
    if (key === "set-cookie") return;
    headers.push([key, value]);
  });
  headers.sort((left, right) => left[0].localeCompare(right[0]));
  const cookies = last.headers.getSetCookie?.() ?? [];

  const log = await certificateLog(current.hostname);
  const newest = log.entries.length ? [...log.entries].sort((left, right) => String(right.notAfter).localeCompare(String(left.notAfter)))[0] : null;
  const expires = newest?.notAfter ? new Date(newest.notAfter) : null;
  const daysLeft = expires ? Math.round((expires.getTime() - Date.now()) / 86_400_000) : null;

  const lines: Line[] = [
    { k: "title", text: `http ${url.toString()}` },
    { k: "sub", text: `sent as a browser would (${UA.split(" ")[0].replace("Mozilla/", "Mozilla/")}), redirects followed by hand` },
    { k: "sep" },
    { k: "text", text: "Redirect chain" },
  ];
  for (const hop of hops) {
    lines.push({ k: hop.status >= 400 ? "err" : hop.status >= 300 ? "warn" : "ok", text: `${hop.status}  ${hop.url}${hop.location ? `  →  ${hop.location}` : ""}  (${hop.ms} ms)` });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: `Response headers (${headers.length})` });
  for (const [key, value] of headers) {
    const shown = truncate(value, key === "content-security-policy" || key === "set-cookie" ? 200 : 120);
    lines.push({ k: "kv", key, value: shown });
  }

  if (cookies.length) {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `Cookies set (${cookies.length})` });
    for (const cookie of cookies.slice(0, 8)) {
      const name = cookie.split("=")[0];
      const flags = [/HttpOnly/i, /Secure/i, /SameSite/i].filter((flag) => flag.test(cookie)).map((flag) => flag.source.replace(/[\\/]/g, ""));
      lines.push({ k: "kv", key: name, value: flags.length ? flags.join(" · ") : "no HttpOnly / Secure / SameSite flags" });
    }
  }

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: "Security headers" });
  let score = 0;
  for (const item of SECURITY_HEADERS) {
    const value = last.headers.get(item.header);
    if (value) score++;
    lines.push({ k: value ? "ok" : "warn", text: `${value ? "✓" : "✗"} ${item.header}${value ? ` — ${truncate(value, 80)}` : ` — missing (${item.about})`}` });
  }
  lines.push({ k: "kv", key: "Score", value: `${score} / ${SECURITY_HEADERS.length}` });

  lines.push({ k: "sep" });
  if (newest) {
    lines.push({ k: "kv", key: "Certificate", value: newest.issuer ? newest.issuer.slice(0, 110) : `${log.source} · ${log.entries.length} entries` });
    const expiry = `${expires?.toISOString().slice(0, 10) ?? "?"}${daysLeft !== null ? ` · ${daysLeft} days left` : ""}`;
    lines.push(daysLeft !== null && daysLeft < 21 ? { k: "warn", text: `Certificate expires ${expiry} — renew soon.` } : { k: "kv", key: "Expires", value: expiry });
  } else {
    lines.push({ k: "text", text: "Certificate logs (crt.sh, Cert Spotter) did not answer this time." });
  }
  lines.push({
    k: "text",
    text: `${(last.bytes / 1024).toFixed(1)} KB body received · ${last.ms} ms · final status ${last.status}`,
  });

  return { tool: "http", title: `HTTP inspector — ${current.hostname}`, ms: toolFloor(started), lines };
}
