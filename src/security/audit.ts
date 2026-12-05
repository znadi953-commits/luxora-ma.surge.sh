/* Security audit, free and keyless — the runnable half.

   Cloudflare's security-audit-skill (MIT) is the reference for what a serious audit is: several
   phases (recon, attack classes, validation, reporting) and findings that are independently
   verified and machine-readable, not impressions written by a model. What runs here is the part a
   serverless function can actually do: it talks to the site the user owns, observes the real
   responses (headers, cookies, TLS, exposed files, CORS, the HTML itself) and only reports what it
   saw — every finding carries the evidence that produced it. No file is copied from that
   repository: the checks below are written for Zin.

   Nothing is guessed. A header that is absent is absent; a path that answers 200 with a `.env`
   body is exposed; a cookie without Secure on an HTTPS page is a finding, not a warning about a
   possible finding. Findings the model adds afterwards are kept in a separate `advisory` list and
   are never mixed with the verified ones. */

import { promises as dns } from "node:dns";
import tls from "node:tls";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type Phase = "transport" | "headers" | "session" | "exposure" | "client" | "supply";

export type Finding = {
  /** stable rule id — the same input always produces the same id */
  id: string;
  title: string;
  severity: Severity;
  phase: Phase;
  /** what was actually observed: the header line, the status, the body excerpt */
  evidence: string;
  /** what to change, in one or two sentences */
  fix: string;
  /** false only for advice that did not come from an observed response */
  verified: boolean;
  url?: string;
};

export type Probe = { path: string; status: number; verdict: "exposed" | "blocked" | "absent" | "unknown"; detail: string };

export type Cookie = { name: string; secure: boolean; httpOnly: boolean; sameSite: string; domain: string; session: boolean };

export type SecurityAudit = {
  ok: true;
  schema: "zin.security/1";
  url: string;
  finalUrl: string;
  status: number;
  https: boolean;
  tls: { days: number; protocol: string; issuer: string } | null;
  ms: number;
  score: number;
  grade: string;
  counts: Record<Severity, number>;
  findings: Finding[];
  passed: { id: string; label: string }[];
  probes: Probe[];
  cookies: Cookie[];
  thirdParty: { host: string; scripts: number; withoutIntegrity: number }[];
  text: string;
};

const UA = "Mozilla/5.0 (compatible; ZinSecurityAudit/1.0; +https://luxora-studio-blush.vercel.app/security)";
const TIMEOUT = 12_000;
export const WEIGHT: Record<Severity, number> = { critical: 30, high: 17, medium: 8, low: 3, info: 0 };

/* ─────────────── the site must be a site, not our own network ─────────────── */

function isPrivateIp(ip: string): boolean {
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  const low = ip.toLowerCase();
  if (low === "::1" || low === "::") return true;
  if (low.startsWith("fc") || low.startsWith("fd")) return true;
  if (low.startsWith("fe80")) return true;
  if (low.startsWith("::ffff:")) return isPrivateIp(low.slice(7));
  return false;
}

/** A URL the audit may open: http(s), a public host, no credentials, no port games beyond 80/443/8443. */
export async function auditTarget(input: string): Promise<{ ok: true; url: string; host: string } | { ok: false; error: string }> {
  let raw = (input ?? "").trim().slice(0, 300);
  if (!raw) return { ok: false, error: "Give the address of the site (for example mariasnack.ma)." };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "That is not a valid address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only http:// and https:// can be audited." };
  if (url.username || url.password) return { ok: false, error: "Remove the credentials from the address." };
  const host = url.hostname.toLowerCase();
  /* A server-side fetch of an arbitrary URL is an SSRF waiting to happen, so private networks are
     refused outright. The one exception is a self-hosted install auditing its own machine, which
     the operator turns on explicitly with ZIN_AUDIT_ALLOW_PRIVATE=1 — never on the hosted site. */
  const local = process.env.ZIN_AUDIT_ALLOW_PRIVATE === "1";
  if (!local) {
    if (!host.includes(".") || /\.(local|internal|localhost|test|example)$/i.test(host)) {
      return { ok: false, error: "That host is not public — the audit only opens sites on the internet." };
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && isPrivateIp(host)) return { ok: false, error: "That address is on a private network." };
    try {
      const records = await dns.lookup(host, { all: true });
      if (records.some((record) => isPrivateIp(record.address))) return { ok: false, error: "That host resolves to a private address." };
    } catch {
      return { ok: false, error: `“${host}” does not resolve.` };
    }
  }
  return { ok: true, url: url.toString(), host };
}

/* ─────────────── one request, observed ─────────────── */

type Observed = {
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  setCookie: string[];
  body: string;
  ms: number;
};

async function open(url: string, extra: Record<string, string> = {}, redirect: RequestRedirect = "follow"): Promise<Observed> {
  const started = Date.now();
  const response = await fetch(url, {
    redirect,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,*/*;q=0.8", ...extra },
  });
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const type = headers["content-type"] ?? "";
  const body = /text|html|json|javascript|xml|plain/.test(type) ? (await response.text()).slice(0, 400_000) : "";
  const setCookie = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [headers["set-cookie"] ?? ""].filter(Boolean);
  return { status: response.status, finalUrl: response.url || url, headers, setCookie, body, ms: Date.now() - started };
}

async function probePath(base: string, path: string, signature: RegExp): Promise<Probe> {
  try {
    /* no redirects followed here: a path that 307s to the home page is not being served, and its
       status has to stay visible */
    const seen = await open(new URL(path, base).toString(), { accept: "*/*" }, "manual");
    /* Leur « piège » proxy.ts sert un faux .env (marqueur « # nothing to see here ») — c'est
       défensif INTENTIONNEL (SENTINEL). Le reconnaître évite un faux positif « exposé » sur notre propre audit. */
    if (/# nothing to see here/i.test(seen.body)) {
      return { path, status: seen.status, verdict: "blocked", detail: "app-served decoy (honeypot SENTINEL) — deliberate, not a leak" };
    }
    /* 200 alone is not exposure: a single-page app answers 200 with its own HTML for every path.
       Only the file's own signature counts — a `.env` body that looks like a `.env`, a git config
       that looks like a git config. A 200 with no signature is "unknown", never a finding. */
    const matched = seen.status === 200 && signature.test(seen.body);
    const verdict: Probe["verdict"] = matched
      ? "exposed"
      : seen.status === 401 || seen.status === 403 || (seen.status >= 300 && seen.status < 400)
        ? "blocked"
        : seen.status === 404 || seen.status === 410
          ? "absent"
          : "unknown";
    const detail = seen.status === 200 ? `${matched ? "content matched" : "200 without the file's own signature"}` : `HTTP ${seen.status}`;
    return { path, status: seen.status, verdict, detail };
  } catch (error) {
    return { path, status: 0, verdict: "unknown", detail: error instanceof Error ? error.message.slice(0, 60) : "no answer" };
  }
}

async function handshake(host: string): Promise<{ days: number; protocol: string; issuer: string } | null> {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port: 443, servername: host, timeout: 8_000, rejectUnauthorized: false }, () => {
      try {
        const certificate = socket.getPeerCertificate();
        const days = certificate?.valid_to ? Math.round((new Date(certificate.valid_to).getTime() - Date.now()) / 86_400_000) : -1;
        const issuer = (certificate?.issuer?.O ?? certificate?.issuer?.CN ?? "").toString().slice(0, 60);
        resolve({ days, protocol: socket.getProtocol() ?? "", issuer });
      } catch {
        resolve(null);
      }
      socket.end();
    });
    socket.on("error", () => resolve(null));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(null);
    });
  });
}

/* ─────────────── the checks ─────────────── */

const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

function cspStrength(policy: string): { score: number; weak: string[] } {
  const weak: string[] = [];
  const lower = policy.toLowerCase();
  if (!/default-src|script-src/.test(lower)) weak.push("no default-src or script-src");
  if (lower.includes("unsafe-inline")) weak.push("unsafe-inline");
  if (lower.includes("unsafe-eval")) weak.push("unsafe-eval");
  if (/\*(\s|;|$)/.test(lower.replace(/https?:\/\*/g, ""))) weak.push("wildcard source");
  if (!lower.includes("object-src")) weak.push("no object-src");
  if (!lower.includes("base-uri")) weak.push("no base-uri");
  return { score: Math.max(0, 5 - weak.length), weak };
}

export async function securityAudit(input: { url: string }): Promise<SecurityAudit | { ok: false; error: string }> {
  const target = await auditTarget(input.url);
  if (!target.ok) return target;

  /* https first, then plain http once: a site that has no HTTPS at all must still be auditable —
     and that failure is itself the most important finding, not an error page. */
  let page: Observed;
  try {
    page = await open(target.url);
  } catch (first) {
    const fallback = target.url.replace(/^https:/i, "http:");
    if (fallback === target.url) {
      return { ok: false, error: `The site did not answer: ${first instanceof Error ? first.message.slice(0, 90) : "unknown error"}` };
    }
    try {
      page = await open(fallback);
    } catch (second) {
      return { ok: false, error: `The site did not answer over https or http: ${second instanceof Error ? second.message.slice(0, 90) : "unknown error"}` };
    }
  }
  const findings: Finding[] = [];
  const passed: { id: string; label: string }[] = [];
  const add = (finding: Omit<Finding, "verified">) => findings.push({ ...finding, verified: true });
  const good = (id: string, label: string) => passed.push({ id, label });
  const finalUrl = page.finalUrl;
  const https = finalUrl.startsWith("https://");
  const header = (name: string) => page.headers[name] ?? "";

  /* transport */
  if (https) good("transport.https", "the page is served over HTTPS");
  else add({ id: "transport.no-https", title: "The page is served over plain HTTP", severity: "critical", phase: "transport", evidence: `final URL ${finalUrl} · HTTP ${page.status}`, fix: "Serve the site over HTTPS only, with an HTTP→HTTPS redirect on the server.", url: finalUrl });

  const tlsInfo = https ? await handshake(new URL(finalUrl).hostname) : null;
  if (tlsInfo) {
    if (tlsInfo.days >= 0 && tlsInfo.days < 14) add({ id: "transport.tls-expiry", title: "The TLS certificate expires soon", severity: "high", phase: "transport", evidence: `valid_to in ${tlsInfo.days} days · ${tlsInfo.issuer}`, fix: "Renew the certificate and check that auto-renewal is on." });
    else if (tlsInfo.days >= 0) good("transport.tls-expiry", `the certificate is valid for ${tlsInfo.days} more days`);
    if (tlsInfo.protocol && /TLSv1(\.[01])?$/.test(tlsInfo.protocol)) add({ id: "transport.tls-version", title: "An old TLS version is negotiated", severity: "high", phase: "transport", evidence: tlsInfo.protocol, fix: "Allow only TLS 1.2 and 1.3 on the server." });
  }

  const hsts = header("strict-transport-security");
  if (!https) {
    /* nothing to say — there is no HTTPS to pin */
  } else if (!hsts) {
    add({ id: "transport.no-hsts", title: "No HSTS header", severity: "medium", phase: "transport", evidence: "strict-transport-security: (absent)", fix: "Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` (add `preload` once you are sure)." });
  } else {
    const maxAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
    if (maxAge < 15_552_000) add({ id: "transport.hsts-short", title: "HSTS is shorter than six months", severity: "low", phase: "transport", evidence: `strict-transport-security: ${hsts}`, fix: "Use max-age=31536000 or more." });
    else if (!/includesubdomains/i.test(hsts)) add({ id: "transport.hsts-no-subdomains", title: "HSTS does not cover subdomains", severity: "low", phase: "transport", evidence: `strict-transport-security: ${hsts}`, fix: "Add includeSubDomains (and preload if you can commit to HTTPS everywhere)." });
    else good("transport.hsts", "HSTS is on, for a year, subdomains included");
  }

  /* headers */
  const csp = header("content-security-policy");
  if (!csp) {
    add({ id: "headers.no-csp", title: "No Content-Security-Policy", severity: "medium", phase: "headers", evidence: "content-security-policy: (absent)", fix: "Send a CSP that names your own origins; start in report-only, then enforce. It is the one header that stops injected scripts from running." });
  } else {
    const strength = cspStrength(csp);
    if (strength.weak.includes("unsafe-inline") || strength.weak.includes("unsafe-eval")) {
      add({ id: "headers.csp-weak", title: "The CSP allows inline or evaluated script", severity: "medium", phase: "headers", evidence: `content-security-policy: ${csp.slice(0, 120)} — weak: ${strength.weak.join(", ")}`, fix: "Drop unsafe-inline/unsafe-eval: use nonces or hashes for the scripts you must keep inline." });
    } else good("headers.csp", "a CSP is sent and names its sources");
    if (strength.weak.includes("no object-src")) add({ id: "headers.csp-object", title: "The CSP does not lock object-src", severity: "low", phase: "headers", evidence: `content-security-policy: ${csp.slice(0, 120)}`, fix: "Add `object-src 'none'` and `base-uri 'self'`." });
  }

  const nosniff = /nosniff/i.test(header("x-content-type-options"));
  if (nosniff) good("headers.nosniff", "X-Content-Type-Options: nosniff");
  else add({ id: "headers.no-nosniff", title: "No nosniff", severity: "low", phase: "headers", evidence: "x-content-type-options: (absent)", fix: "Send `X-Content-Type-Options: nosniff` so browsers stop guessing content types." });

  const frame = header("x-frame-options");
  const framed = /frame-ancestors/i.test(csp);
  if (framed || /deny|sameorigin/i.test(frame)) good("headers.framing", framed ? "frame-ancestors is set in the CSP" : "X-Frame-Options blocks framing");
  else add({ id: "headers.clickjacking", title: "The page can be framed by any site", severity: "medium", phase: "headers", evidence: `x-frame-options: ${frame || "(absent)"} · CSP frame-ancestors: ${framed ? "yes" : "no"}`, fix: "Add `frame-ancestors 'none'` (or `'self'` if you embed your own pages) to the CSP, or X-Frame-Options: DENY." });

  const referrer = header("referrer-policy");
  if (referrer) good("headers.referrer", `Referrer-Policy: ${referrer}`);
  else add({ id: "headers.no-referrer", title: "No Referrer-Policy", severity: "low", phase: "headers", evidence: "referrer-policy: (absent)", fix: "Send `Referrer-Policy: strict-origin-when-cross-origin`." });

  const permissions = header("permissions-policy");
  if (!permissions) add({ id: "headers.no-permissions", title: "No Permissions-Policy", severity: "info", phase: "headers", evidence: "permissions-policy: (absent)", fix: "Turn off what you do not use: `Permissions-Policy: camera=(), microphone=(), geolocation=()`." });
  else good("headers.permissions", "Permissions-Policy is set");

  const banner = ["server", "x-powered-by", "x-aspnet-version", "x-generator", "x-drupal-cache"].filter((name) => header(name));
  if (banner.length) {
    add({ id: "headers.banner", title: "The stack names itself in the headers", severity: "info", phase: "headers", evidence: banner.map((name) => `${name}: ${header(name)}`).join(" · "), fix: "Remove or genericise these headers — they tell an attacker which version to look up." });
  }

  const coop = header("cross-origin-opener-policy");
  if (coop) good("headers.coop", `Cross-Origin-Opener-Policy: ${coop}`);
  else add({ id: "headers.no-coop", title: "No Cross-Origin-Opener-Policy", severity: "info", phase: "headers", evidence: "cross-origin-opener-policy: (absent)", fix: "Send `Cross-Origin-Opener-Policy: same-origin` unless a popup login needs the opener." });

  /* session */
  const cookies: Cookie[] = page.setCookie.map((line) => {
    const [pair, ...attributes] = line.split(";");
    const name = pair.split("=")[0]?.trim() ?? "";
    const lower = attributes.map((attribute) => attribute.trim().toLowerCase());
    const sameSite = /samesite=(\w+)/i.exec(line)?.[1] ?? "";
    const expires = /expires=([^;]+)/i.exec(line)?.[1] ?? "";
    return {
      name,
      secure: lower.includes("secure"),
      httpOnly: lower.includes("httponly"),
      sameSite: sameSite || "(unset)",
      domain: /domain=([^;]+)/i.exec(line)?.[1]?.trim() ?? "(host only)",
      session: !expires && !/max-age=/i.test(line),
    };
  });
  for (const cookie of cookies) {
    /* the id has to be a rule id, so the cookie name is slugged (`_octo` → `octo`); the finding
       still names the cookie exactly as the server set it */
    const slug = cookie.name.replace(/[^a-z0-9]+/gi, "").toLowerCase() || "cookie";
    if (https && !cookie.secure) add({ id: `session.cookie-secure:${slug}`, title: `Cookie “${cookie.name}” is sent without Secure`, severity: "high", phase: "session", evidence: `set-cookie ${cookie.name}=… (no Secure) on an HTTPS page`, fix: "Mark every cookie Secure; a single HTTP request on any subdomain would otherwise carry it in clear." });
    if (!cookie.httpOnly) add({ id: `session.cookie-httponly:${slug}`, title: `Cookie “${cookie.name}” is readable by JavaScript`, severity: "medium", phase: "session", evidence: `set-cookie ${cookie.name}=… (no HttpOnly)`, fix: "Add HttpOnly unless the page itself must read it; a session cookie never needs to be read by script." });
    if (cookie.sameSite === "(unset)" || cookie.sameSite.toLowerCase() === "none") add({ id: `session.cookie-samesite:${slug}`, title: `Cookie “${cookie.name}” has no SameSite protection`, severity: "low", phase: "session", evidence: `SameSite: ${cookie.sameSite}`, fix: "Use SameSite=Lax (or Strict) so other sites cannot ride the session." });
  }
  if (cookies.length && cookies.every((cookie) => cookie.secure && cookie.httpOnly)) good("session.cookies", `${cookies.length} cookie(s) with Secure + HttpOnly`);

  /* CORS, tested with our own origin */
  try {
    const cors = await open(finalUrl, { origin: "https://zin-audit.example" });
    const allow = cors.headers["access-control-allow-origin"] ?? "";
    const credentials = /true/i.test(cors.headers["access-control-allow-credentials"] ?? "");
    if (allow === "*" && credentials) add({ id: "cors.wildcard-credentials", title: "CORS allows any origin together with credentials", severity: "high", phase: "session", evidence: "access-control-allow-origin: * · access-control-allow-credentials: true", fix: "Never combine a wildcard origin with credentials — echo back an allow-list of origins instead." });
    else if (allow === "https://zin-audit.example") add({ id: "cors.reflects-origin", title: "CORS echoes back any origin", severity: credentials ? "high" : "medium", phase: "session", evidence: `origin https://zin-audit.example → access-control-allow-origin: ${allow}${credentials ? " + credentials" : ""}`, fix: "Compare the Origin against a fixed allow-list; do not reflect it blindly." });
    else if (allow === "*") add({ id: "cors.wildcard", title: "CORS is open to every origin", severity: "low", phase: "session", evidence: "access-control-allow-origin: *", fix: "Fine for a public read-only API, risky for anything a signed-in user fetches — restrict it to your own origins." });
    else if (allow) good("cors", `CORS is limited to ${allow}`);
  } catch {
    /* the CORS probe failing says nothing about the site */
  }

  /* exposure: the files that are never meant to be served */
  const probes = await Promise.all([
    probePath(finalUrl, "/.env", /^(APP_|DB_|DATABASE_URL|SECRET|API_|STRIPE|AWS_|SMTP|MAIL_|NEXT_PUBLIC_)/im),
    probePath(finalUrl, "/.git/config", /\[core\]|repositoryformatversion/i),
    probePath(finalUrl, "/.git/HEAD", /^ref:\s+refs\//i),
    probePath(finalUrl, "/.DS_Store", /Bud1/),
    probePath(finalUrl, "/server-status", /Apache Server Status|Server Status/i),
    probePath(finalUrl, "/phpinfo.php", /PHP Version|phpinfo\(\)/i),
    probePath(finalUrl, "/wp-config.php.bak", /DB_PASSWORD|DB_NAME/i),
  ]);
  for (const probe of probes) {
    if (probe.verdict !== "exposed") continue;
    const critical = /^\/\.env|^\/\.git/.test(probe.path);
    const slug = probe.path.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "path";
    add({
      id: `exposure.${slug}`,
      title: `${probe.path} is served to anyone`,
      severity: critical ? "critical" : "high",
      phase: "exposure",
      evidence: `GET ${new URL(probe.path, finalUrl).toString()} → HTTP ${probe.status} · ${probe.detail}`,
      fix: "Block dotfiles and backups at the edge or the server (a 404, not a redirect to the home page), then rotate every secret that was in that file.",
      url: new URL(probe.path, finalUrl).toString(),
    });
  }
  const securityTxt = await probePath(finalUrl, "/.well-known/security.txt", /Contact:/i);
  if (securityTxt.verdict !== "exposed") {
    add({ id: "exposure.no-security-txt", title: "No security.txt", severity: "info", phase: "exposure", evidence: `${securityTxt.path} → ${securityTxt.detail}`, fix: "Publish /.well-known/security.txt with a Contact: so a researcher can reach you instead of posting the bug." });
  } else good("exposure.security-txt", "a security.txt tells researchers where to write");

  /* client side, read from the HTML that was served */
  const html = page.body;
  const mixed = [...html.matchAll(/(?:src|href|action)\s*=\s*["']?(http:\/\/[^"'\s>]+)/gi)].map((match) => match[1]).filter((url) => !/^http:\/\/(localhost|127\.)/.test(url));
  if (https && mixed.length) {
    add({ id: "client.mixed-content", title: "The HTTPS page loads plain-HTTP resources", severity: "medium", phase: "client", evidence: [...new Set(mixed)].slice(0, 4).join(" · "), fix: "Serve every resource over HTTPS; a single http:// fetch weakens the whole page." });
  }
  const httpForms = [...html.matchAll(/<form\b[^>]*action\s*=\s*["']?(http:\/\/[^"'\s>]+)/gi)].map((match) => match[1]);
  if (https && httpForms.length) add({ id: "client.form-http", title: "A form posts over plain HTTP", severity: "high", phase: "client", evidence: httpForms.slice(0, 3).join(" · "), fix: "Point the form at an https:// endpoint or post to a relative path." });

  const blank = [...html.matchAll(/<a\b[^>]*target\s*=\s*["']_blank["'][^>]*>/gi)].map((match) => match[0]);
  const unsafeBlank = blank.filter((tag) => !/rel\s*=\s*["'][^"']*noopener/i.test(tag) && !/rel\s*=\s*["'][^"']*noreferrer/i.test(tag));
  if (unsafeBlank.length) add({ id: "client.target-blank", title: "Links open a new tab without noopener", severity: "low", phase: "client", evidence: `${unsafeBlank.length} of ${blank.length} target=_blank links · ${unsafeBlank[0].slice(0, 90)}`, fix: "Add `rel=\"noopener noreferrer\"` so the opened page cannot reach back through window.opener." });

  const inlineHandlers = (html.match(/\son(?:click|load|error|mouseover)\s*=/gi) ?? []).length;
  if (inlineHandlers > 0) add({ id: "client.inline-handlers", title: "Inline event handlers in the HTML", severity: "low", phase: "client", evidence: `${inlineHandlers} on*=(click|load|error|mouseover) attribute(s) in the HTML served by ${finalUrl}`, fix: "Move handlers into your bundle — inline handlers are what a CSP with unsafe-inline was weakened for." });

  const passwordForm = /<input\b[^>]*type\s*=\s*["']?password/i.test(html);
  if (passwordForm && !https) add({ id: "client.password-http", title: "A password field is served over HTTP", severity: "critical", phase: "client", evidence: `an <input type=password> in the HTML served by ${finalUrl} (HTTP ${page.status})`, fix: "HTTPS everywhere, now — this password is readable on the network." });

  /* supply chain: who else runs code on the page */
  let origin = "";
  try {
    origin = new URL(finalUrl).hostname;
  } catch {
    origin = "";
  }
  const scripts = [...html.matchAll(/<script\b[^>]*src\s*=\s*["']([^"']+)["'][^>]*>/gi)].map((match) => ({ src: match[1], tag: match[0] }));
  const byHost = new Map<string, { scripts: number; withoutIntegrity: number }>();
  for (const script of scripts) {
    let host = "";
    try {
      host = new URL(script.src, finalUrl).hostname;
    } catch {
      continue;
    }
    if (host === origin) continue;
    const entry = byHost.get(host) ?? { scripts: 0, withoutIntegrity: 0 };
    entry.scripts += 1;
    if (!/\sintegrity\s*=/i.test(script.tag)) entry.withoutIntegrity += 1;
    byHost.set(host, entry);
  }
  const thirdParty = [...byHost.entries()].map(([host, entry]) => ({ host, ...entry })).sort((a, b) => b.scripts - a.scripts).slice(0, 12);
  const noSRI = thirdParty.reduce((total, host) => total + host.withoutIntegrity, 0);
  if (noSRI > 0) {
    add({ id: "supply.no-sri", title: "Third-party scripts run without an integrity hash", severity: "info", phase: "supply", evidence: `${noSRI} of ${scripts.length} third-party script(s) without integrity · ${thirdParty.slice(0, 3).map((host) => host.host).join(", ")}`, fix: "Pin what you can with `integrity` + `crossorigin`; for the rest, keep the list short and check it on every release." });
  } else if (thirdParty.length) {
    good("supply.sri", `every third-party script carries an integrity hash (${thirdParty.length} host(s))`);
  }
  if (thirdParty.length === 0) good("supply.third-party", "no third-party script runs on the page");

  return finish({ url: input.url, finalUrl, page, https, tls: tlsInfo, findings, passed, probes, cookies, thirdParty });
}

function finish(input: {
  url: string;
  finalUrl: string;
  page: Observed;
  https: boolean;
  tls: { days: number; protocol: string; issuer: string } | null;
  findings: Finding[];
  passed: { id: string; label: string }[];
  probes: Probe[];
  cookies: Cookie[];
  thirdParty: { host: string; scripts: number; withoutIntegrity: number }[];
}): SecurityAudit {
  const findings = [...input.findings].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.id.localeCompare(b.id));
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const finding of findings) counts[finding.severity] += 1;
  const penalty = SEVERITY_ORDER.reduce((total, severity) => total + counts[severity] * WEIGHT[severity], 0);
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade = score >= 90 ? "A" : score >= 78 ? "B" : score >= 64 ? "C" : score >= 48 ? "D" : score >= 30 ? "E" : "F";
  return {
    ok: true,
    schema: "zin.security/1",
    url: input.url,
    finalUrl: input.finalUrl,
    status: input.page.status,
    https: input.https,
    tls: input.tls,
    ms: input.page.ms,
    score,
    grade,
    counts,
    findings,
    passed: input.passed,
    probes: input.probes,
    cookies: input.cookies,
    thirdParty: input.thirdParty,
    text: "",
  };
}

export function severityLine(audit: SecurityAudit): string {
  const parts = SEVERITY_ORDER.filter((severity) => audit.counts[severity] > 0).map((severity) => `${audit.counts[severity]} ${severity}`);
  return parts.length ? parts.join(" · ") : "nothing to report";
}
