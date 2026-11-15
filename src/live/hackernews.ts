/* Hacker News, read properly — from the official Firebase API, plus the Algolia index for search.
 *
 * Source: github.com/HackerNews/API (official, keyless, no rate limit, CORS-open).
 *
 * The API is deliberately small: `/v0/topstories.json` gives you 500 numbers and nothing else, and
 * each story is a separate call to `/v0/item/{id}.json`. Reading a list the obvious way means 30
 * requests — so everything here is done server-side, in parallel, with a hard cap: the browser gets
 * one answer, and HN gets one polite burst instead of thirty.
 *
 * Same module serves the /news page and the agent's `hackernews` tool, so the site and the agent can
 * never disagree about what is on the front page.
 */

const FIREBASE = "https://hacker-news.firebaseio.com/v0";
const ALGOLIA = "https://hn.algolia.com/api/v1";

export const FEEDS = ["top", "best", "new", "ask", "show", "job"] as const;
export type Feed = (typeof FEEDS)[number];

export type Story = {
  id: number;
  title: string;
  url: string;
  /** the discussion on news.ycombinator.com — always present, even for link posts */
  discuss: string;
  by: string;
  score: number;
  comments: number;
  /** unix seconds */
  time: number;
  /** the domain of the link, for the "who is it from" line */
  host: string;
  text?: string;
  type: string;
};

export type Comment = { id: number; by: string; time: number; text: string; kids: Comment[] };

const brief = { next: { revalidate: 60 } } as const;

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  const response = await fetch(url, {
    signal: signal ?? AbortSignal.timeout(9000),
    headers: { "user-agent": "Zin/1.0 (news reader; +https://luxora-studio-blush.vercel.app)" },
    ...brief,
  }).catch(() => null);
  if (!response?.ok) return null;
  return (await response.json().catch(() => null)) as T | null;
}

type RawItem = {
  id: number;
  type?: string;
  title?: string;
  url?: string;
  by?: string;
  score?: number;
  descendants?: number;
  time?: number;
  text?: string;
  kids?: number[];
  deleted?: boolean;
  dead?: boolean;
};

/** HTML out of a comment, entities decoded, whitespace collapsed. HN sends HTML; nobody wants it. */
export function clean(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*p\s*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&#x2F;/g, "/")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toStory(item: RawItem | null): Story | null {
  if (!item || item.deleted || item.dead || !item.title) return null;
  let host = "";
  try {
    host = item.url ? new URL(item.url).hostname.replace(/^www\./, "") : "";
  } catch {
    host = "";
  }
  return {
    id: item.id,
    title: item.title,
    url: item.url ?? `https://news.ycombinator.com/item?id=${item.id}`,
    discuss: `https://news.ycombinator.com/item?id=${item.id}`,
    by: item.by ?? "unknown",
    score: item.score ?? 0,
    comments: item.descendants ?? (item.kids?.length ?? 0),
    time: item.time ?? 0,
    host,
    text: item.text ? clean(item.text) : undefined,
    type: item.type ?? "story",
  };
}

/** The ids behind one of the six front pages. 500 of them, in the order HN ranks them. */
export async function feedIds(feed: Feed, signal?: AbortSignal): Promise<number[]> {
  const list = await getJson<number[]>(`${FIREBASE}/${feed}stories.json`, signal);
  return Array.isArray(list) ? list : [];
}

/** A feed, resolved: [story, story, …] with the empty slots removed, never more than `limit`. */
export async function feed(feed: Feed, limit = 24, signal?: AbortSignal): Promise<Story[]> {
  const ids = (await feedIds(feed, signal)).slice(0, Math.max(1, Math.min(limit, 60)));
  if (!ids.length) return [];
  const items = await Promise.all(ids.map((id) => getJson<RawItem>(`${FIREBASE}/item/${id}.json`, signal)));
  return items.map(toStory).filter((story): story is Story => Boolean(story));
}

/** Full-text search over the whole archive (Algolia's index of HN, keyless). */
export async function search(query: string, limit = 20, signal?: AbortSignal): Promise<Story[]> {
  const trimmed = query.trim().slice(0, 120);
  if (!trimmed) return [];
  const body = await getJson<{ hits?: RawItem[] }>(
    `${ALGOLIA}/search?query=${encodeURIComponent(trimmed)}&tags=story&hitsPerPage=${Math.max(1, Math.min(limit, 60))}`,
    signal,
  );
  /* Algolia can return the same object twice (a story and its later mirror), and React refuses two
     children with one key: the list is deduplicated here, once, for every caller. */
  const seen = new Set<number>();
  /* Algolia's records are shaped differently from the Firebase ones: the id is `objectID` (a
     string), the author is `author`, the points are `points`, the time is `created_at_i` and the
     comment count is `num_comments`. Reading `hit.id` gives undefined — which is exactly the bug
     that made every result share one React key. */
  type Hit = RawItem & { objectID?: string; author?: string; points?: number; num_comments?: number; created_at_i?: number };
  return (body?.hits as Hit[] | undefined ?? [])
    .map((hit) =>
      toStory({
        ...hit,
        id: Number(hit.objectID ?? hit.id),
        by: hit.author ?? hit.by,
        score: hit.points ?? hit.score,
        descendants: hit.num_comments ?? hit.descendants,
        time: hit.created_at_i ?? hit.time,
      }),
    )
    .filter((story): story is Story => Boolean(story) && Number.isInteger(story!.id) && story!.id > 0)
    .filter((story) => (seen.has(story.id) ? false : (seen.add(story.id), true)));
}

/** One story, with as much of its comment tree as is worth sending: two levels, newest first. */
export async function story(id: number, signal?: AbortSignal): Promise<{ story: Story; comments: Comment[]; text: string } | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const item = await getJson<RawItem>(`${FIREBASE}/item/${id}.json`, signal);
  const head = toStory(item);
  if (!head) return null;

  const top = (item?.kids ?? []).slice(0, 12);
  const firstPass = await Promise.all(top.map((kid) => getJson<RawItem>(`${FIREBASE}/item/${kid}.json`, signal)));

  /* one level deeper, and only for replies that exist: a flat list of 200 comments is unreadable,
     a conversation two levels deep is what somebody came for */
  const comments = await Promise.all(
    firstPass.map(async (raw) => {
      if (!raw || raw.deleted || raw.dead) return null;
      const grandchildren = (raw.kids ?? []).slice(0, 3);
      const replies = grandchildren.length
        ? await Promise.all(grandchildren.map((kid) => getJson<RawItem>(`${FIREBASE}/item/${kid}.json`, signal)))
        : [];
      const kids: Comment[] = replies
        .filter((reply): reply is RawItem => Boolean(reply) && !reply?.deleted && !reply?.dead)
        .map((reply) => ({ id: reply.id, by: reply.by ?? "unknown", time: reply.time ?? 0, text: clean(reply.text ?? ""), kids: [] }));
      const branch: Comment = { id: raw.id, by: raw.by ?? "unknown", time: raw.time ?? 0, text: clean(raw.text ?? ""), kids };
      return branch;
    }),
  );

  return {
    story: head,
    comments: comments.filter((row): row is Comment => row !== null && Boolean(row.text)),
    text: clean(item?.text ?? ""),
  };
}

/** What the agent reads: a list, one line each, no JSON. */
export function asLines(stories: Story[], limit = 12): string {
  return stories
    .slice(0, limit)
    .map((story, index) => `${index + 1}. ${story.title} — ${story.score} points, ${story.comments} comments, by ${story.by}${story.host ? ` (${story.host})` : ""} · news.ycombinator.com/item?id=${story.id}`)
    .join("\n");
}
