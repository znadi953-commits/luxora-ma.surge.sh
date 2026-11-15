import { requireAdmin } from "@/auth/guard";
import { MEASURED, TOPIC } from "@/linux/catalog";

/* The topic, alive.
 *
 * The page prints a repository count and the twelve biggest repositories behind the Kali topic. Both
 * were measured on the date in `MEASURED` — but a star count printed in a file is a photograph, and
 * this page is about a moving thing (0x4m4/hexstrike-ai went from nothing to 13k in a year).
 *
 * So the page asks this route, which asks GitHub, once an hour. Three honest outcomes:
 *
 *   live      — GitHub answered: the count and the order are today's.
 *   cached    — GitHub did not answer (rate limit, 403 from a shared datacentre IP, timeout): the
 *               page keeps the measured numbers and SAYS they are the ones measured on MEASURED.
 *   We never invent a number, and we never show a zero where a count should be.
 *
 * Keyless on purpose: the search endpoint answers without a token. It is rate-limited to ten
 * requests a minute per IP, which is why this route caches for an hour and the page never calls it
 * per visitor keystroke.
 */

export const dynamic = "force-dynamic";
export const revalidate = 0;

const QUERY = "https://api.github.com/search/repositories?q=topic%3Akali-linux&sort=stars&order=desc&per_page=12";

type Item = { name: string; stars: number; what: string; lang: string | null };

function normalise(raw: unknown): { count: number; items: Item[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as { total_count?: unknown; items?: unknown };
  const count = typeof data.total_count === "number" ? data.total_count : 0;
  const list = Array.isArray(data.items) ? data.items : [];
  const items: Item[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const repo = row as { full_name?: unknown; stargazers_count?: unknown; description?: unknown; language?: unknown };
    if (typeof repo.full_name !== "string") continue;
    items.push({
      name: repo.full_name,
      stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
      what: String(repo.description ?? "").replace(/\s+/g, " ").trim().slice(0, 160) || "no description on GitHub",
      lang: typeof repo.language === "string" ? repo.language : null,
    });
  }
  if (!count || !items.length) return null;
  return { count, items };
}

export async function GET(request: Request) {
  /* T118: the page is the owner's, so the data behind it is too. A signed-in client gets a 403, a
     stranger a 401 — never the numbers. */
  const gate = await requireAdmin(request);
  if (gate instanceof Response) return gate;

  const fallback = {
    live: false,
    measuredOn: MEASURED,
    slug: TOPIC.slug,
    url: TOPIC.url,
    count: TOPIC.repositories,
    items: TOPIC.biggest.map((repo) => ({ name: repo.name, stars: repo.stars, what: repo.what, lang: repo.lang })),
  };

  try {
    const response = await fetch(QUERY, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "Zin/1.0 (+https://luxora-studio-blush.vercel.app/linux)",
      },
      /* an hour of cache: the topic does not move faster than that, and the endpoint's limit is 10
         requests a minute for everybody behind this IP */
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return Response.json(
        { ...fallback, why: `GitHub answered ${response.status} — showing the numbers measured on ${MEASURED}.` },
        { headers: { "cache-control": "public, s-maxage=600" } },
      );
    }
    const fresh = normalise(await response.json().catch(() => null));
    if (!fresh) {
      return Response.json({ ...fallback, why: "GitHub answered something that was not a repository list." }, { headers: { "cache-control": "public, s-maxage=600" } });
    }
    return Response.json(
      { live: true, measuredOn: new Date().toISOString().slice(0, 10), slug: TOPIC.slug, url: TOPIC.url, count: fresh.count, items: fresh.items },
      { headers: { "cache-control": "public, s-maxage=3600, stale-while-revalidate=600" } },
    );
  } catch (error) {
    return Response.json(
      { ...fallback, why: `GitHub did not answer (${error instanceof Error ? error.message : String(error)}) — showing the numbers measured on ${MEASURED}.` },
      { headers: { "cache-control": "public, s-maxage=600" } },
    );
  }
}
