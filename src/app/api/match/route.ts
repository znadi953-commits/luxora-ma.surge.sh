import { fetchMatchday, filterByLeague, leagueAsked, matchdayText, matchLine, watchOptions } from "@/sports/matches";

export const runtime = "nodejs";

/* Today's football, in one shape, for the page, the agent and the face.
 *
 *   /api/match                 → today, ranked: the live one, then the big leagues, then the rest
 *   /api/match?date=2026-10-29 → another day
 *   /api/match?league=700      → one league only
 *   /api/match?id=401921842    → one match, with the official ways to watch it
 *   /api/match?say=1           → and a sentence to speak
 *
 * Public and keyless on purpose: a fixture list is a fact about the world, not a thing of anybody's,
 * and a person who is not signed in should still be able to ask what is on tonight.
 */

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const league = url.searchParams.get("league") ?? "";
  const date = url.searchParams.get("date") ?? "";
  const say = url.searchParams.get("say") === "1";
  const limit = Math.max(1, Math.min(40, Number(url.searchParams.get("limit")) || 20));

  try {
    const day = await fetchMatchday(date ? { date } : {});
    if (id) {
      const match = day.matches.find((row) => row.id === id) ?? null;
      if (!match) return Response.json({ error: "that match is not in today's feed", date: day.date }, { status: 404 });
      return Response.json(
        { date: day.date, match, watch: watchOptions(match), say: say ? matchLine(match) : undefined, source: day.source },
        { headers: { "cache-control": "public, max-age=30" } },
      );
    }
    const named = league || leagueAsked(url.searchParams.get("q") ?? "") || null;
    const matches = filterByLeague(day, named).slice(0, limit);
    return Response.json(
      {
        date: day.date,
        source: day.source,
        note: day.note,
        league: named,
        total: matches.length,
        leagues: day.leagues,
        matches,
        say: say ? matchdayText({ ...day, matches }) : undefined,
      },
      /* a live score changes; a minute of cache is honest enough for a page and kind to the feed */
      { headers: { "cache-control": "public, max-age=60" } },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "the fixture feed did not answer", matches: [] },
      { status: 502 },
    );
  }
}
