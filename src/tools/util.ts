/* Shared plumbing for Linux Tools: one HTTP fetch with a timeout and a browser-shaped
   User-Agent, public-address checks (so a tool can never be pointed at our own network),
   DNS over HTTPS, and small text helpers.

   Everything here runs inside the Next function on Vercel — free, no key, no npm package. */

export class ToolError extends Error {}

export const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36";

export type Fetched = {
  status: number;
  ok: boolean;
  url: string;
  headers: Headers;
  body: string;
  ms: number;
  bytes: number;
};

export type FetchOptions = {
  method?: string;
  timeout?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
  redirect?: RequestRedirect;
  /** a request body, for the POST/PUT shapes `curl -d` produces */
  body?: string;
};

const MAX_BODY = 900_000;

/** One request, never throws for HTTP status; throws ToolError when it cannot connect. */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<Fetched> {
  const started = Date.now();
  const timeout = Math.min(Math.max(options.timeout ?? 8_000, 1_000), 25_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      ...(options.body ? { body: options.body } : {}),
      redirect: options.redirect ?? "follow",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "user-agent": UA,
        accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "en-GB,en;q=0.9",
        ...(options.headers ?? {}),
      },
    });
    const limit = Math.min(options.maxBytes ?? MAX_BODY, MAX_BODY);
    let body = "";
    let bytes = 0;
    const type = response.headers.get("content-type") ?? "";
    if (!/^(image|audio|video|font)\//i.test(type) && response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        bytes += value.byteLength;
        if (bytes >= limit) {
          await reader.cancel().catch(() => null);
          break;
        }
      }
      body = new TextDecoder("utf-8").decode(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
      if (body.length > limit) body = body.slice(0, limit);
    }
    return { status: response.status, ok: response.ok, url: response.url || url, headers: response.headers, body, ms: Date.now() - started, bytes };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new ToolError(`No answer within ${Math.round(timeout / 1000)} s.`);
    throw new ToolError(error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
}

/** Same, but JSON and quiet about bad payloads. */
export async function fetchJson<T = unknown>(url: string, options: FetchOptions = {}): Promise<T | null> {
  try {
    const result = await fetchText(url, { ...options, headers: { accept: "application/json", ...(options.headers ?? {}) } });
    if (!result.ok) return null;
    return JSON.parse(result.body) as T;
  } catch {
    return null;
  }
}

/* ── addresses ─────────────────────────────────────────────────────────────────────── */

export function isPrivateIp(ip: string): boolean {
  const value = ip.trim().toLowerCase();
  if (!value) return true;
  if (value === "::1" || value === "::" || value.startsWith("fe80") || value.startsWith("fc") || value.startsWith("fd")) return true;
  const v4 = value.startsWith("::ffff:") ? value.slice(7) : value;
  const parts = v4.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => Number(part));
  if (octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

const BLOCKED_NAMES = new Set(["localhost", "localhost.localdomain", "metadata.google.internal", "metadata", "instance-data"]);

/** Turns "example.com", "example.com/path" or a full link into a URL on http(s), or explains why not. */
export function toUrl(input: string, fallbackScheme = "https"): URL {
  const raw = input.trim();
  if (!raw) throw new ToolError("Give me a link or a domain — for example https://example.com");
  if (raw.length > 2000) throw new ToolError("That link is too long.");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `${fallbackScheme}://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new ToolError(`"${raw}" is not a link I can read.`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ToolError("Only http:// and https:// links work here.");
  return url;
}

/** Blocks loops back into the host: private networks, localhost, the cloud metadata service. */
export async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || BLOCKED_NAMES.has(host)) throw new ToolError("That address is not public.");
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) throw new ToolError("That address is not public.");
  if (/^\d+$/.test(host)) throw new ToolError("That address is not public.");
  if (host.includes(":")) {
    if (isPrivateIp(host)) throw new ToolError("That address is not public.");
    return;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    if (isPrivateIp(host)) throw new ToolError("That address is not public.");
    return;
  }
  const [v4, v6] = await Promise.all([dns(host, "A"), dns(host, "AAAA")]);
  const answers = [...v4.addresses, ...v6.addresses];
  if (!answers.length) throw new ToolError(`I could not resolve ${host} — check the spelling.`);
  if (answers.every((address) => isPrivateIp(address))) throw new ToolError("That address is not public.");
}

/* ── DNS over HTTPS (Google, keyless) ──────────────────────────────────────────────── */

export type DnsAnswer = { records: string[]; addresses: string[]; ttl: number; error?: string; ms: number };

const DNS_TYPES: Record<string, number> = { A: 1, NS: 2, CNAME: 5, SOA: 6, MX: 15, TXT: 16, AAAA: 28, CAA: 257 };

export async function dns(name: string, type: keyof typeof DNS_TYPES | string): Promise<DnsAnswer> {
  const started = Date.now();
  const code = DNS_TYPES[type] ?? Number(type);
  const data = await fetchJson<{ Status: number; Answer?: { type: number; TTL: number; data: string }[] }>(
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${code}`,
    { timeout: 6_000 },
  );
  if (!data) return { records: [], addresses: [], ttl: 0, error: "no answer", ms: Date.now() - started };
  const answers = (data.Answer ?? []).filter((row) => row.type === code || (type === "A" && row.type === 1));
  const records = answers.map((row) => row.data.trim());
  return {
    records,
    addresses: records.map((record) => record.split(/\s+/).pop() ?? "").filter(Boolean),
    ttl: Math.min(...answers.map((row) => row.TTL).filter((ttl) => Number.isFinite(ttl)), 0),
    error: data.Status !== 0 ? `status ${data.Status}` : undefined,
    ms: Date.now() - started,
  };
}

/* ── text ──────────────────────────────────────────────────────────────────────────── */

export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_whole, name: string) =>
      name === "amp" ? "&" : name === "lt" ? "<" : name === "gt" ? ">" : name === "quot" ? '"' : name === "nbsp" ? " " : "'",
    );
}

export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function metaTag(html: string, key: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const found = html.match(pattern);
    if (found?.[1]) return decodeEntities(found[1]).trim();
  }
  return "";
}

export function titleOf(html: string): string {
  const og = metaTag(html, "og:title") || metaTag(html, "twitter:title");
  if (og) return og;
  const found = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return found ? stripTags(found[1]).slice(0, 200) : "";
}

export function attr(tag: string, name: string): string {
  const found = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i"));
  return found ? decodeEntities(found[1]).trim() : "";
}

export function absoluteHref(base: URL, href: string): string | null {
  const clean = href.trim();
  if (!clean || /^(#|javascript:|mailto:|tel:|data:|sms:)/i.test(clean)) return null;
  try {
    return new URL(clean, base).toString();
  } catch {
    return null;
  }
}

/** Parallel map with a concurrency cap — keeps the tool inside the function's time budget. */
export async function mapLimit<T, R>(items: T[], limit: number, run: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = new Array(Math.min(Math.max(limit, 1), Math.max(items.length, 1))).fill(0).map(async () => {
    for (;;) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await run(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export function hostOf(input: string): string {
  const url = toUrl(input);
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

export function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

export function truncate(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

/** Milliseconds since `started`, for the "in 1.4 s" line under each result. */
export function toolFloor(started: number): number {
  return Math.max(0, Date.now() - started);
}

/* ── certificate transparency ─────────────────────────────────────────────────────── */

export type CertEntry = { names: string[]; notBefore: string; notAfter: string; issuer: string };

type CrtRow = { name_value?: string; common_name?: string; issuer_name?: string; not_before?: string; not_after?: string };
type SpotRow = { dns_names?: string[]; not_before?: string; not_after?: string };

/** Certificates logged for a domain, from crt.sh, falling back to Cert Spotter (both keyless).
    crt.sh answers 502 for domains with a lot of certificates; Cert Spotter is the steady one. */
export async function certificateLog(domain: string): Promise<{ source: "crt.sh" | "certspotter" | ""; entries: CertEntry[] }> {
  /* Both logs at once with a short budget: crt.sh is richer but often slow or 502, Cert
     Spotter is the steady one. The whole check stays under ~9 s. */
  const [crt, spot] = await Promise.all([
    fetchJson<CrtRow[]>(`https://crt.sh/?q=${encodeURIComponent(domain)}&output=json`, { timeout: 9_000 }).catch(() => null),
    fetchJson<SpotRow[]>(
      `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(domain)}&include_subdomains=true&expand=dns_names`,
      { timeout: 9_000 },
    ).catch(() => null),
  ]);
  if (Array.isArray(crt) && crt.length) {
    return {
      source: "crt.sh",
      entries: crt.map((row) => ({
        names: `${row.name_value ?? ""}\n${row.common_name ?? ""}`
          .split("\n")
          .map((name) => name.trim())
          .filter(Boolean),
        notBefore: row.not_before ?? "",
        notAfter: row.not_after ?? "",
        issuer: (row.issuer_name ?? "").split("\n")[0],
      })),
    };
  }
  if (Array.isArray(spot) && spot.length) {
    return {
      source: "certspotter",
      entries: spot.map((row) => ({
        names: (row.dns_names ?? []).map((name) => name.trim()).filter(Boolean),
        notBefore: row.not_before ?? "",
        notAfter: row.not_after ?? "",
        issuer: "",
      })),
    };
  }
  return { source: "", entries: [] };
}

/** The names that belong to `domain` (and its subdomains) out of a certificate log. */
export function namesUnder(entries: CertEntry[], domain: string): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    for (const raw of entry.names) {
      const name = raw.toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
      if (name === domain || name.endsWith(`.${domain}`)) out.push(name);
    }
  }
  return unique(out);
}
