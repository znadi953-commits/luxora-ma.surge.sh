import { promises as dns } from "node:dns";
import { NextResponse } from "next/server";

import { judge, selectors, usableKey, type Records } from "@/tools/deliverability";

/* GET /api/deliverability?domain=exemple.ma → the four public records of a domain.
 *
 *   { ok, report: { domain, findings[], ok, total, tried[] }, cached }
 *
 * What it reads: MX, the TXT rows (SPF), _dmarc.<domain>, and a short list of the DKIM selectors that
 * providers actually use. That is all DNS can tell you, and it is exactly what a receiving server
 * reads first.
 *
 * What it does not do: it does not send a test e-mail, it does not query blocklists, and it does not
 * claim to know where a message will land. Placement is the receiver's decision. A tool that promises
 * an inbox from four lookups is selling a screenshot.
 *
 * Nothing is stored. The in-memory answer cache exists so that a page refresh does not hit DNS four
 * times, and it dies with the instance.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const CACHE = new Map<string, { at: number; records: Records }>();
const TTL = 10 * 60_000;

const MINUTE = 60_000;
const SEEN = new Map<string, number[]>();
const PER_HOUR = 40;

function allow(key: string): boolean {
  const now = Date.now();
  const mine = (SEEN.get(key) ?? []).filter((at) => now - at < 60 * MINUTE);
  if (mine.length >= PER_HOUR) return false;
  mine.push(now);
  SEEN.set(key, mine);
  if (SEEN.size > 5_000) SEEN.clear();
  return true;
}

/** "https://www.Exemple.MA/contact" → "exemple.ma". A paste of a whole URL is the normal case. */
export function normaliseDomain(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let host = value.trim().toLowerCase();
  if (!host) return null;
  host = host.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0]!.split(":")[0]!.replace(/\.$/, "");
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) return null;
  if (host.length > 253) return null;
  return host;
}

function timeout<T>(work: Promise<T>, fallback: T, ms = 4_000): Promise<T> {
  return Promise.race([work.catch(() => fallback), new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

async function read(domain: string): Promise<Records> {
  const [mx, txt, dmarcTxt] = await Promise.all([
    timeout(dns.resolveMx(domain).then((rows) => rows.map((row) => row.exchange)), []),
    timeout(dns.resolveTxt(domain).then((rows) => rows.map((row) => row.join(""))), []),
    timeout(dns.resolveTxt(`_dmarc.${domain}`).then((rows) => rows.map((row) => row.join("")).find((row) => /^v=DMARC1/i.test(row)) ?? null), null),
  ]);

  const tried = selectors();
  const found: string[] = [];
  const revoked: string[] = [];
  await Promise.all(
    tried.map(async (selector) => {
      const rows = await timeout(dns.resolveTxt(`${selector}._domainkey.${domain}`).catch(() => []), []);
      /* the verdict on a selector is never "the row exists" — it is what the p= carries */
      const states = rows.map((row) => usableKey(row.join("")));
      if (states.includes("ok")) found.push(selector);
      else if (states.includes("revoked")) revoked.push(selector);
    }),
  );

  return { domain, mx, txt, dmarc: dmarcTxt, dkim: found.sort(), revoked: revoked.sort(), tried };
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const domain = normaliseDomain(url.searchParams.get("domain"));
  if (!domain) {
    return NextResponse.json({ ok: false, error: "Donne un domaine, pas une phrase : exemple.ma" }, { status: 400 });
  }

  const address = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0]!.trim();
  if (!allow(address)) {
    return NextResponse.json({ ok: false, error: "Quarante vérifications par heure : reviens dans un moment." }, { status: 429 });
  }

  const hit = CACHE.get(domain);
  const cached = Boolean(hit && Date.now() - hit.at < TTL);
  const records = cached ? hit!.records : await read(domain);
  if (!cached) {
    CACHE.set(domain, { at: Date.now(), records });
    if (CACHE.size > 400) CACHE.clear();
  }

  /* a domain with no MX and no TXT at all is usually a typo, and saying "everything is bad" would be
     an insult on top of a spelling mistake */
  const empty = !records.mx.length && !records.txt.length && !records.dmarc;
  return NextResponse.json({ ok: true, report: judge(records), cached, empty });
}
