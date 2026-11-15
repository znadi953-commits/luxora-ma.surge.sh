/* The world's free curricula, read straight from the source.

   Seven repositories that are the actual reference material people learn from —
   roadmap.sh's maps, the awesome index, build-your-own-x, the system design
   primer and the OpenAI cookbook. This module reads them keyless (raw GitHub +
   the cookbook's own registry file) and keeps only what a plan needs: the title,
   the real link, and the words that let a goal find it. No text is copied; every
   step sends the learner to the original.

   Parsed once every few hours, in memory, so a plan is fast after the first one. */

export type SourceId = "roadmap" | "awesome" | "build" | "primer" | "cookbook" | "books" | "interview";

export type Item = {
  id: string;
  source: SourceId;
  title: string;
  url: string;
  /** free-form words this item can be matched on (lowercase) */
  tags: string[];
  /** a short factual note from the source — a language, a section name */
  note?: string;
  /** the section it sits under, used to group results */
  group?: string;
};

export type SourceMeta = { id: SourceId; label: string; repo: string; home: string };

export const SOURCES: SourceMeta[] = [
  { id: "roadmap", label: "roadmap.sh", repo: "nilbuild/developer-roadmap", home: "https://roadmap.sh" },
  { id: "awesome", label: "awesome lists", repo: "sindresorhus/awesome", home: "https://github.com/sindresorhus/awesome" },
  { id: "build", label: "Build your own X", repo: "codecrafters-io/build-your-own-x", home: "https://github.com/codecrafters-io/build-your-own-x" },
  { id: "primer", label: "System Design Primer", repo: "donnemartin/system-design-primer", home: "https://github.com/donnemartin/system-design-primer" },
  { id: "cookbook", label: "OpenAI Cookbook", repo: "openai/openai-cookbook", home: "https://cookbook.openai.com" },
  /* two more from the list of repositories, both read live and keyless: a real book you can read
     for free is often a better next step than another tutorial */
  { id: "books", label: "Free programming books", repo: "EbookFoundation/free-programming-books", home: "https://github.com/EbookFoundation/free-programming-books" },
  { id: "interview", label: "Coding interview university", repo: "jwasham/coding-interview-university", home: "https://github.com/jwasham/coding-interview-university" },
];

const UA = "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)";

const FILES: Record<SourceId, string[]> = {
  /* the two sindresorhus-style repos spell it lowercase; the cookbook only has the
     shorthand README, its real index is registry.yaml */
  roadmap: ["readme.md", "README.md"],
  awesome: ["readme.md", "README.md"],
  build: ["README.md", "readme.md"],
  primer: ["README.md", "readme.md"],
  cookbook: ["registry.yaml"],
  books: ["books/free-programming-books-langs.md"],
  interview: ["README.md", "readme.md"],
};

async function get(repo: string, candidates: string[], signal?: AbortSignal): Promise<string | null> {
  for (const file of candidates) {
    try {
      const answer = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${file}`, {
        headers: { "User-Agent": UA, Accept: "text/plain,*/*" },
        signal: signal ?? AbortSignal.timeout(12_000),
        cache: "no-store",
      });
      if (answer.ok) return await answer.text();
    } catch {
      /* a dead mirror or a timeout: try the next spelling */
    }
  }
  return null;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[`*_[\]()<>"'’:,.;!?/\\|]+/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1);
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/* ---- the parsers ------------------------------------------------------ */

/** `- [Frontend Roadmap](https://roadmap.sh/frontend)` and the beginner variant. */
function parseRoadmap(text: string): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/[-*]\s*\[([^\]]{2,80})\]\((https:\/\/roadmap\.sh\/[^)\s]+)\)/g)) {
    const title = match[1].trim();
    const url = match[2].trim();
    if (!/roadmap\.sh\/[a-z0-9-]+/.test(url) || seen.has(url)) continue;
    seen.add(url);
    const path = new URL(url).pathname.replace(/^\//, "");
    out.push({ id: `roadmap:${path}`, source: "roadmap", title, url, tags: [...words(title), ...path.split("-")], group: "Roadmap" });
  }
  return out;
}

/** `- [Node.js](https://github.com/sindresorhus/awesome-nodejs) - Async non-blocking...` */
function parseAwesome(text: string): Item[] {
  const out: Item[] = [];
  let group = "";
  for (const line of text.split("\n")) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      group = heading[1].replace(/[*_`]/g, "").trim();
      continue;
    }
    if (!group || /^contents$/i.test(group) || /^license/i.test(group)) continue;
    const item = /^\s*[-*]\s+\[([^\]]{2,90})\]\((https?:\/\/[^)\s]+)\)/.exec(line);
    if (!item) continue;
    const title = item[1].trim();
    const url = item[2].trim();
    if (/^(https?:\/\/github\.com\/sindresorhus\/awesome)/.test(url)) continue;
    out.push({
      id: `awesome:${slug(group)}:${slug(title)}`,
      source: "awesome",
      title,
      url,
      tags: [...words(title), ...words(group)],
      group,
    });
  }
  return out;
}

/** `#### Build your own \`Docker\`` then `* [**Python**: _A workshop…_](https://…)` */
function parseBuild(text: string): Item[] {
  const out: Item[] = [];
  let topic = "";
  for (const line of text.split("\n")) {
    const heading = /^#{3,4}\s+Build your own\s+[`*]+(.+?)[`*]+\s*$/i.exec(line);
    if (heading) {
      topic = heading[1].trim();
      continue;
    }
    if (!topic) continue;
    const item = /^\s*[-*]\s+\[(?:\*\*(.+?)\*\*:\s*)?_?(.+?)_?\]\((https?:\/\/[^)\s]+)\)/.exec(line);
    if (!item) continue;
    const language = (item[1] ?? "").trim();
    const title = item[2].replace(/[_*`]/g, "").trim();
    out.push({
      id: `build:${slug(topic)}:${slug(title).slice(0, 60)}`,
      source: "build",
      title,
      url: item[3].trim(),
      tags: [...words(topic), ...words(title), ...(language ? [language.toLowerCase()] : [])],
      note: language || undefined,
      group: topic,
    });
  }
  return out;
}

/** the primer's topic index and its worked interview questions */
function parsePrimer(text: string): Item[] {
  const out: Item[] = [];
  const home = "https://github.com/donnemartin/system-design-primer";
  const seen = new Set<string>();
  const push = (title: string, anchor: string, group: string) => {
    if (seen.has(anchor)) return;
    seen.add(anchor);
    out.push({ id: `primer:${anchor}`, source: "primer", title, url: `${home}#${anchor}`, tags: words(title), group });
  };
  /* the index: `* [Latency vs throughput](#latency-vs-throughput)` */
  const indexStart = text.indexOf("## Index of system design topics");
  const indexEnd = text.indexOf("\n## ", indexStart + 10);
  if (indexStart >= 0) {
    const block = text.slice(indexStart, indexEnd > 0 ? indexEnd : indexStart + 20_000);
    for (const match of block.matchAll(/^\s*[*+-]\s+\[([^\]]{2,80})\]\(#([^)]+)\)/gm)) push(match[1].trim(), match[2].trim(), "Topic");
  }
  /* the questions people actually get asked */
  for (const match of text.matchAll(/^###\s+((?:Design|Object-oriented)[^\n]{3,90})$/gm)) {
    const title = match[1].trim();
    push(title, slug(title), "Interview question");
  }
  /* the two guides everyone is told to read first */
  for (const match of text.matchAll(/^##\s+(Study guide|How to approach a system design interview question|Anki flashcards|System design topics: start here)\s*$/gm)) {
    push(match[1].trim(), slug(match[1]), "Guide");
  }
  return out;
}

/** registry.yaml: `- title: … / path: … / slug: … / tags: [..]` — read line by line, no YAML dep. */
function parseCookbook(text: string): Item[] {
  const out: Item[] = [];
  const blocks = text.split(/\n(?=- title:)/);
  for (const block of blocks) {
    const title = /^- title:\s*(.+)$/m.exec(block)?.[1]?.trim();
    const path = /^\s+path:\s*(.+)$/m.exec(block)?.[1]?.trim();
    /* the registry uses YAML folded scalars for long paths (`path: >-`): those blocks
       are not a file we can link to, so they are skipped instead of linked to ">-" */
    if (!title || !path || !/^[A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,6}$/.test(path)) continue;
    const tagBlock = /^\s+tags:\s*\n((?:\s+-\s*.+\n)+)/m.exec(block)?.[1] ?? "";
    const tags = [...tagBlock.matchAll(/-\s*(.+)/g)].map((match) => match[1].trim().toLowerCase());
    out.push({
      id: `cookbook:${slug(title).slice(0, 70)}`,
      source: "cookbook",
      title: title.replace(/[`*]/g, ""),
      url: `https://github.com/openai/openai-cookbook/blob/main/${path}`,
      tags: [...words(title), ...tags],
      note: tags.slice(0, 2).join(" · ") || undefined,
      group: tags[0] ? tags[0] : "Recipe",
    });
  }
  return out;
}

/** `### Python` then `* [Think Python](https://…) - Allen B. Downey (PDF)`. The section is the
    language, so a goal like "learn python" lands on books, not on a tutorial list. */
function parseBooks(text: string): Item[] {
  const out: Item[] = [];
  let group = "";
  for (const line of text.split("\n")) {
    const heading = /^###\s+(.+?)\s*$/.exec(line);
    if (heading) {
      group = heading[1].replace(/[*_`]/g, "").trim();
      continue;
    }
    if (!group || /^index$/i.test(group)) continue;
    const item = /^\*\s+\[([^\]]{2,120})\]\((https?:\/\/[^)\s]+)\)(.*)$/.exec(line);
    if (!item) continue;
    const title = item[1].replace(/[*_`]/g, "").trim();
    const rest = item[3] ?? "";
    const format = /\((PDF|HTML|EPUB)\)/i.exec(rest)?.[1]?.toUpperCase();
    out.push({
      id: `books:${slug(group)}:${slug(title).slice(0, 60)}`,
      source: "books",
      title,
      url: item[2].trim(),
      tags: [...words(title), ...words(group)],
      note: format ? `${group} · ${format}` : group,
      group,
    });
  }
  return out;
}

/** The interview plan: `## Title` sections and their `- [ ]` items with a link. */
function parseInterview(text: string): Item[] {
  const out: Item[] = [];
  const home = "https://github.com/jwasham/coding-interview-university";
  let group = "";
  const seen = new Set<string>();
  for (const line of text.split("\n")) {
    const heading = /^##+\s+(.+?)\s*$/.exec(line);
    if (heading) {
      group = heading[1].replace(/[*_`]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
      continue;
    }
    if (!group) continue;
    /* an item with a link is a real page; one without is still a step of the plan */
    const linked = /^\s*[-*]\s+\[.\]\s+\[([^\]]{3,110})\]\((https?:\/\/[^)\s]+)\)/.exec(line);
    const plain = /^\s*[-*]\s+\[.\]\s+(.{6,110})$/.exec(line);
    const title = (linked?.[1] ?? plain?.[1] ?? "").replace(/[*_`]/g, "").trim();
    if (!title) continue;
    const url = linked?.[2]?.trim() ?? `${home}#${slug(group)}`;
    const key = `${group}:${slug(title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `interview:${key.slice(0, 80)}`,
      source: "interview",
      title,
      url,
      tags: [...words(title), ...words(group)],
      group,
    });
  }
  return out;
}

const PARSERS: Record<SourceId, (text: string) => Item[]> = {
  roadmap: parseRoadmap,
  awesome: parseAwesome,
  build: parseBuild,
  primer: parsePrimer,
  cookbook: parseCookbook,
  books: parseBooks,
  interview: parseInterview,
};

/* ---- the cache ------------------------------------------------------------ */

type Shelf = { items: Item[]; ok: Record<SourceId, boolean>; at: number };

const TTL = 6 * 60 * 60 * 1000;
let shelf: Shelf | null = null;
let loading: Promise<Shelf> | null = null;

async function fill(): Promise<Shelf> {
  const started = Date.now();
  const results = await Promise.all(
    SOURCES.map(async (source) => {
      const text = await get(source.repo, FILES[source.id]);
      if (!text) return { id: source.id, items: [] as Item[], ok: false };
      try {
        return { id: source.id, items: PARSERS[source.id](text), ok: true };
      } catch {
        return { id: source.id, items: [] as Item[], ok: false };
      }
    }),
  );
  const ok = {} as Record<SourceId, boolean>;
  const items: Item[] = [];
  for (const result of results) {
    ok[result.id] = result.ok;
    items.push(...result.items);
  }
  const next: Shelf = { items, ok, at: Date.now() };
  /* never let a bad minute poison the shelf: only keep it when most sources answered */
  const answered = Object.values(ok).filter(Boolean).length;
  if (answered >= 3) shelf = { ...next, at: Date.now() };
  console.info(`[learn] ${items.length} items from ${answered}/${SOURCES.length} sources in ${Date.now() - started}ms`);
  return next;
}

/** Everything the seven repositories say, parsed. Kept warm for six hours. */
export async function library(): Promise<Shelf> {
  if (shelf && Date.now() - shelf.at < TTL) return shelf;
  if (!loading) loading = fill().finally(() => (loading = null));
  return loading;
}
