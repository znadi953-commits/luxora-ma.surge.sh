import { NextResponse } from "next/server";

import { APIS } from "@/apis/catalog";
import { probe, probeAll } from "@/apis/probe";

/* /api/free — the one door through which the /apis page calls other people's servers.
 *
 *   GET /api/free                  → every API in the catalogue, called now (cached 10 minutes)
 *   GET /api/free?id=openmeteo&q=…  → one of them, with your parameter
 *
 * Why a proxy at all: the catalogue includes a host that only answers over plain HTTP (ip-api), and
 * several that would otherwise be called thirty times over from every reader's browser. Here the
 * call is made once, server-side, with a real User-Agent — and the URL is never taken from the
 * request: the id is looked up in the catalogue and the parameter is encoded into a fixed template,
 * so this route cannot be turned into an open proxy.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CACHE = { "cache-control": "public, max-age=60, s-maxage=600, stale-while-revalidate=1800" };

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") ?? "").trim();

  if (id) {
    const api = APIS.find((entry) => entry.id === id);
    if (!api) return NextResponse.json({ ok: false, error: `No API called “${id}”.` }, { status: 404 });
    const result = await probe(api, url.searchParams.get("q") ?? undefined);
    return NextResponse.json({ api: api.id, ...result }, { headers: { "cache-control": "no-store" } });
  }

  const results = await probeAll();
  const up = results.filter((row) => row.ok).length;
  return NextResponse.json({ ok: true, when: new Date().toISOString(), up, total: results.length, results }, { headers: CACHE });
}
