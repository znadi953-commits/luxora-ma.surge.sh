import { routeChatComplete, type ChatMessage } from "./engine";

/* What the chat knows about the web, for free and without keys:
   - links the user pastes are opened and read (any page, or Jina's reader for
     pages that need JavaScript),
   - with 🌐 Web on, the question becomes a short search query and the latest
     news (Google News RSS) plus Wikipedia's summaries are added as numbered
     sources the answer can cite.
   General web search engines need paid keys or block servers, so they are
   not used. */

export type WebSource = {
  n: number;
  kind: "news" | "wiki" | "page";
  title: string;
  url: string;
  site?: string;
  date?: string;
};

type Found = WebSource & { text: string };

const UA = "Mozilla/5.0 (compatible; LuxoraStudio/1.0; +https://luxora-studio-blush.vercel.app)";
const PAGE_CHARS = 7_000;
const WIKI_CHARS = 1_400;

const URL_IN_TEXT = /https?:\/\/[^\s<>()"'`]+[^\s<>()"'`.,;:!?]/g;

/** Public http(s) addresses only — never the server's own network. */
function isPublicUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    const host = url.hostname.toLowerCase();
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return false;
    if (/^(?:127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return false;
    if (/^172\.(?:1[6-9]|2\d|3[01])\./.test(host) || host.startsWith("[")) return false;
    return true;
  } catch {
    return false;
  }
}

export function linksIn(text: string): string[] {
  return [...new Set(text.match(URL_IN_TEXT) ?? [])].filter(isPublicUrl).slice(0, 3);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name: string) => ENTITIES[name.toLowerCase()] ?? match);
}

function htmlToText(html: string): { title: string; text: string } {
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const main = /<(main|article)[\s>][\s\S]*?<\/\1>/i.exec(html)?.[0] ?? html;
  const text = decode(
    main
      .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|header|form|aside)[\s>][\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return { title, text };
}

async function fetchText(url: string, ms: number, signal?: AbortSignal): Promise<{ type: string; body: string } | null> {
  const timeout = AbortSignal.timeout(ms);
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5" },
    redirect: "follow",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return null;
  const type = response.headers.get("content-type") ?? "";
  if (!/text|json|xml|html/i.test(type)) return null;
  const body = (await response.text().catch(() => "")).slice(0, 2_000_000);
  return { type, body };
}

export async function readPage(url: string, signal?: AbortSignal): Promise<{ title: string; text: string } | null> {
  const direct = await fetchText(url, 8_000, signal);
  if (direct) {
    const page = /html|xml/i.test(direct.type) ? htmlToText(direct.body) : { title: "", text: direct.body.trim() };
    if (page.text.length >= 400) return { title: page.title, text: page.text.slice(0, PAGE_CHARS) };
  }
  /* pages built with JavaScript (or that refuse servers): Jina's free reader renders them */
  const reader = await fetchText(`https://r.jina.ai/${url}`, 15_000, signal);
  if (!reader || reader.body.trim().length < 80) return null;
  const title = /^Title:\s*(.+)$/m.exec(reader.body)?.[1]?.trim() ?? "";
  const text = reader.body.replace(/^(Title|URL Source|Published Time|Markdown Content):.*$/gm, "").trim();
  return { title, text: text.slice(0, PAGE_CHARS) };
}

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

type Lang = "fr" | "en" | "ar";

async function newsFeed(query: string, lang: Lang, signal?: AbortSignal): Promise<Omit<Found, "n">[]> {
  const hl = lang;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=MA&ceid=MA:${hl}`;
  const feed = await fetchText(url, 7_000, signal);
  if (!feed) return [];
  const items = feed.body.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.slice(0, 12).map((item) => {
    const pick = (tag: string) => decode(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(item)?.[1] ?? "").trim();
    const site = pick("source");
    const title = pick("title").replace(new RegExp(`\\s+-\\s+${site.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    const date = pick("pubDate");
    const day = date ? new Date(date) : null;
    return {
      kind: "news" as const,
      title,
      url: pick("link"),
      site,
      date: day && !Number.isNaN(day.getTime()) ? day.toISOString().slice(0, 10) : undefined,
      text: "",
    };
  });
}

/** The most relevant news of the last month (any time when the month is quiet), newest first. */
async function googleNews(query: string, lang: Lang, signal?: AbortSignal): Promise<Omit<Found, "n">[]> {
  let items = await newsFeed(`${query} when:30d`, lang, signal);
  if (items.length < 3) items = await newsFeed(query, lang, signal);
  return items.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 6);
}

async function wikipedia(query: string, lang: Lang, signal?: AbortSignal): Promise<Omit<Found, "n">[]> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=2&gsrsearch=${encodeURIComponent(query)}` +
    `&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=${WIKI_CHARS}`;
  const answer = await fetchText(url, 6_000, signal);
  if (!answer) return [];
  try {
    const pages = Object.values((JSON.parse(answer.body) as { query?: { pages?: Record<string, unknown> } }).query?.pages ?? {}) as {
      title: string;
      extract?: string;
      fullurl?: string;
      index?: number;
    }[];
    return pages
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .filter((page) => page.extract && page.fullurl)
      .map((page) => ({ kind: "wiki" as const, title: page.title, url: page.fullurl!, site: `${lang}.wikipedia.org`, text: page.extract!.trim() }));
  } catch {
    return [];
  }
}

/* Filtre de pertinence des sources — déterministe, pas une opinion de modèle.
   Une source trouvée par la recherche n'est gardée (et donc ni affichée ni
   citable) que si son titre recoupe AU MOINS 2 mots distincts de la question
   (1 seul quand la question est très courte). C'est le correctif du cas réel
   « traduire texte anglais conserver chiffres » : Google News ramenait des
   articles Boursorama sur le « chiffre d'affaires » — un seul mot commun
   (« chiffre »), zéro rapport — affichés comme sources. Les pages liées par
   l'utilisateur ne sont jamais filtrées : il les a choisies lui-même. */
function relevanceWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9؀-ۿ ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

/* Pont bilingue minimal : l'utilisateur écrit en français, une bonne source
   peut être en anglais (« translate / numbers » contre « traduire /
   chiffres » ne partagent aucun mot). Chaque groupe élargit la question
   avant le comptage — sinon le filtre jetterait les bonnes sources EN. */
const BRIDGE: string[][] = [
  ["traduire", "traduction", "translate", "translation", "translator"],
  ["texte", "text", "document", "documents"],
  ["chiffres", "chiffre", "nombres", "nombre", "numbers", "number", "digits", "figures"],
  ["conserver", "garder", "preserving", "preserve", "keep", "keeping", "intacts", "intact", "unchanged"],
  ["anglais", "english", "francais", "français", "french"],
  ["prix", "price", "prices", "cout", "coût", "cost", "tarif", "pricing"],
  ["meteo", "météo", "weather", "forecast", "temperature", "température"],
  ["sante", "santé", "health", "medical", "médical", "maladie", "disease"],
  ["code", "coding", "programmation", "programming", "developer", "développeur"],
  ["loi", "law", "legal", "légal", "droit", "juridique"],
  ["recette", "recipe", "cuisine", "cooking"],
  ["voyage", "travel", "vol", "flight", "hotel", "hôtel"],
  ["travail", "emploi", "job", "work", "carriere", "carrière", "career"],
  ["ecole", "école", "school", "universite", "université", "university", "etudes", "études", "studies"],
  ["argent", "money", "banque", "bank", "finance", "bourse", "stock", "stocks"],
  ["guerre", "war", "armee", "armée", "army", "military"],
  ["climat", "climate", "rechauffement", "réchauffement", "warming", "environnement", "environment"],
  ["seisme", "séisme", "earthquake", "tremblement", "زلزال"],
  ["match", "football", "sport", "sports", "game"],
  ["film", "movie", "cinema", "cinéma", "serie", "série", "series"],
];

function expandQuestion(question: string): Set<string> {
  const q = relevanceWords(question);
  for (const group of BRIDGE) {
    const norm = group.map((w) => [...relevanceWords(w)][0] ?? w);
    if (norm.some((w) => q.has(w))) for (const w of norm) q.add(w);
  }
  return q;
}

export function sourceRelevance(title: string, text: string, question: string): number {
  const q = expandQuestion(question);
  const t = relevanceWords(`${title} ${text.slice(0, 300)}`);
  let score = 0;
  for (const w of q) if (t.has(w)) score += 1;
  return score;
}

export function keepSource(title: string, text: string, question: string): boolean {
  const qSize = relevanceWords(question).size;
  return sourceRelevance(title, text, question) >= (qSize <= 2 ? 1 : 2);
}

function todayText(): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
}

/** Turns the conversation into a short search query (any free model of the chain writes it). */
async function searchQuery(turns: ChatMessage[], signal?: AbortSignal): Promise<{ query: string; lang: Lang }> {
  const last = [...turns].reverse().find((turn) => turn.role === "user")?.content ?? "";
  const fallback = { query: last.replace(URL_IN_TEXT, " ").replace(/\s+/g, " ").trim().slice(0, 120), lang: "fr" as Lang };
  const recent = turns
    .filter((turn) => turn.role !== "system")
    .slice(-4)
    .map((turn) => `${turn.role === "user" ? "User" : "Assistant"}: ${turn.content.replace(/```[\s\S]*?(```|$)/g, "[code]").slice(0, 600)}`)
    .join("\n");
  try {
    const timeout = AbortSignal.timeout(10_000);
    const result = await routeChatComplete(
      "auto",
      [
        {
          role: "system",
          content:
            `Today is ${todayText()}. Turn the user's latest message into a news/encyclopedia search query. ` +
            'Reply with JSON only: {"query": "...", "lang": "fr" | "en" | "ar"}. The query has 1-6 keywords: the names, places and topic only. ' +
            "Never add words like news, latest, actualités, récent, aujourd'hui or the current year (the search already returns the newest results first). " +
            "Messages in Darija or about Morocco: French keywords and lang fr. International topics: English and lang en.",
        },
        { role: "user", content: recent || last },
      ],
      { temperature: 0, maxTokens: 400, signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
    );
    const json = /\{[\s\S]*\}/.exec(result.content)?.[0];
    const parsed = json ? (JSON.parse(json) as { query?: unknown; lang?: unknown }) : null;
    const query = typeof parsed?.query === "string" ? parsed.query.trim().slice(0, 120) : "";
    const lang = parsed?.lang === "en" || parsed?.lang === "ar" ? parsed.lang : "fr";
    return query ? { query, lang } : fallback;
  } catch {
    return fallback;
  }
}

export interface WebContext {
  query?: string;
  sources: WebSource[];
  /** text added to the system prompt; empty when nothing was found */
  context: string;
}

export async function gatherWeb(turns: ChatMessage[], options: { search: boolean; signal?: AbortSignal }): Promise<WebContext> {
  const last = [...turns].reverse().find((turn) => turn.role === "user")?.content ?? "";
  const links = linksIn(last);
  const [pages, searched] = await Promise.all([
    Promise.all(
      links.map(async (url) => {
        const page = await readPage(url, options.signal).catch(() => null);
        return { url, page };
      }),
    ),
    options.search
      ? (async () => {
          const { query, lang } = await searchQuery(turns, options.signal);
          if (!query) return { query, found: [] as Omit<Found, "n">[] };
          const [news, wiki] = await Promise.all([
            googleNews(query, lang, options.signal).catch(() => []),
            wikipedia(query, lang === "ar" ? "ar" : lang, options.signal).catch(() => []),
          ]);
          /* nothing in Arabic or French: the English Wikipedia often has it */
          const moreWiki = !wiki.length && lang !== "en" ? await wikipedia(query, "en", options.signal).catch(() => []) : [];
          return { query, found: [...news, ...wiki, ...moreWiki] };
        })()
      : Promise.resolve(null),
  ]);

  const found: Found[] = [];
  for (const { url, page } of pages) {
    found.push({ n: 0, kind: "page", title: page?.title || siteOf(url), url, site: siteOf(url), text: page?.text ?? "" });
  }
  /* Les résultats de recherche passent le filtre de pertinence ; le critère
     est la question réelle de l'utilisateur (+ la requête générée), pas le
     seul titre accrocheur d'un flux d'actualités. */
  const relevanceQuestion = `${last} ${searched?.query ?? ""}`;
  let droppedIrrelevant = 0;
  for (const item of searched?.found ?? []) {
    if (keepSource(item.title, item.text, relevanceQuestion)) found.push({ ...item, n: 0 });
    else droppedIrrelevant += 1;
  }
  found.forEach((item, index) => (item.n = index + 1));
  if (!found.length && !searched) return { sources: [], context: "" };

  const lines: string[] = [];
  const opened = found.filter((item) => item.kind === "page");
  if (opened.length) {
    lines.push("PAGES THE USER LINKED (opened just now):");
    for (const item of opened) {
      lines.push(`[${item.n}] ${item.title} — ${item.url}`);
      lines.push(item.text ? item.text : "(this page could not be opened — say so if it matters)");
    }
  }
  if (searched) {
    const results = found.filter((item) => item.kind !== "page");
    lines.push(`WEB SEARCH — searched just now for “${searched.query}” (latest news + Wikipedia):`);
    if (!results.length)
      lines.push(
        droppedIrrelevant
          ? "(results existed but none was actually about the question — a deterministic relevance filter dropped them; answer from what you know, do NOT cite or mention those dropped results, and do not present any source for this point)"
          : "(no results — answer from what you know and say the search found nothing recent)",
      );
    for (const item of results) {
      lines.push(
        item.kind === "news"
          ? `[${item.n}] ${item.title} — ${item.site ?? ""}${item.date ? `, ${item.date}` : ""}`
          : `[${item.n}] Wikipedia: ${item.title}\n${item.text}`,
      );
    }
  }
  lines.push(
    "Use these sources for facts and cite them inline like [1] or [2][3]. Prefer the most recent news for anything current, " +
      "mention dates when they matter, and say plainly when the sources do not answer the question. Do not invent sources.",
  );
  return {
    query: searched?.query,
    sources: found.map(({ n, kind, title, url, site, date }) => ({ n, kind, title, url, ...(site ? { site } : {}), ...(date ? { date } : {}) })),
    context: lines.join("\n"),
  };
}
