import { NextResponse } from "next/server";

import { searchStock, type StockKind, type StockSource } from "@/stock";

/* GET /api/stock?q=rain+on+a+window&kind=video&source=archive,wikimedia

   Keyless footage search across Internet Archive, Wikimedia Commons and NASA.
   Runs on the server so the archives see one well-mannered client instead of
   the browser, and so the response can be cached per query. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const KINDS: (StockKind | "all")[] = ["video", "image", "all"];
const SOURCES: StockSource[] = ["archive", "wikimedia", "nasa"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (!q) return NextResponse.json({ clips: [], took: 0, errors: ["Type what you are looking for"] }, { status: 400 });

  const kindParam = (url.searchParams.get("kind") ?? "video") as StockKind | "all";
  const kind = KINDS.includes(kindParam) ? kindParam : "video";
  const sourceParam = (url.searchParams.get("source") ?? "").split(",").map((value) => value.trim());
  const sources = SOURCES.filter((source) => sourceParam.includes(source));
  const limit = Number(url.searchParams.get("limit") ?? 12);

  try {
    const result = await searchStock({ q, kind, sources: sources.length ? sources : undefined, limit: Number.isFinite(limit) ? limit : 12 });
    return NextResponse.json(result, { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=600" } });
  } catch (error) {
    return NextResponse.json(
      { clips: [], took: 0, errors: [error instanceof Error ? error.message : "The archives did not answer"] },
      { status: 502 },
    );
  }
}
