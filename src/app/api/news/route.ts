import { NextResponse } from "next/server";

import { FEEDS, feed, search, story, type Feed } from "@/live/hackernews";

/* /api/news — Hacker News, aggregated server-side.
 *
 *   GET /api/news?feed=top&limit=24      one of the six front pages
 *   GET /api/news?q=database             full-text search over the archive
 *   GET /api/news?id=8863                one story with its comments
 *
 * Public and keyless: HN's own API asks for nothing, and the page it feeds is a page of links. The
 * route exists so that a list of thirty stories costs the reader one request instead of thirty-one.
 */

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id") ?? "");
  const query = (url.searchParams.get("q") ?? "").trim();
  const feedName = (url.searchParams.get("feed") ?? "top") as Feed;
  const limit = Math.max(1, Math.min(Number(url.searchParams.get("limit") ?? 24) || 24, 60));

  try {
    if (Number.isInteger(id) && id > 0) {
      const full = await story(id);
      if (!full) return NextResponse.json({ ok: false, error: "No such story." }, { status: 404 });
      return NextResponse.json({ ok: true, ...full }, { headers: { "cache-control": "public, max-age=60" } });
    }

    if (query) {
      const stories = await search(query, limit);
      return NextResponse.json({ ok: true, kind: "search", query, stories }, { headers: { "cache-control": "public, max-age=120" } });
    }

    if (!FEEDS.includes(feedName)) {
      return NextResponse.json({ ok: false, error: `feed must be one of ${FEEDS.join(", ")}` }, { status: 400 });
    }
    const stories = await feed(feedName, limit);
    return NextResponse.json({ ok: true, kind: "feed", feed: feedName, stories }, { headers: { "cache-control": "public, max-age=60" } });
  } catch {
    return NextResponse.json({ ok: false, error: "Hacker News did not answer." }, { status: 502 });
  }
}
