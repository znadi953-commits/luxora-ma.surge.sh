import type { Lang } from "@/i18n/lang";

import { MIN_SUBJECT_OVERLAP, subjectOverlap, terms } from "./text";
import type { Source } from "./types";

/* La recherche de l'atelier — sans clé, sans modèle, sans facture.
 *
 * Deux sources publiques suffisent à étayer une idée quand on ne veut pas payer un moteur de
 * recherche : le fil d'actualité de Google (RSS, gratuit et sans clé) et Wikipédia (API publique).
 * C'est le même couple que le chat utilise pour le bouton 🌐, mais ici sans le détour par un modèle :
 * les variantes sont des mots du brief du client, pas une reformulation générée.
 *
 * Ce que cette étape ne fait pas : elle ne lit pas un livre entier, elle ne cite pas une formation
 * payante. Pour ça il y a `study_vault` (une source longue, dans le compte) et `brain_search` (les
 * notes déjà apprises) — deux outils, appelés en mode « exécuter » seulement.
 */

const UA = "Mozilla/5.0 (compatible; LuxoraStudio/1.0; +https://luxora-studio-blush.vercel.app)";
const WIKI_CHARS = 1_400;

/** The words worth searching for, with Arabic normalization and instruction words removed. */
export function keywords(query: string): string[] {
  return terms(query);
}

async function fetchText(url: string, ms: number, signal?: AbortSignal): Promise<string | null> {
  const timeout = AbortSignal.timeout(ms);
  try {
    const response = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,application/json,application/xml" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const hl = (lang: Lang) => (lang === "ar" ? "ar" : lang === "en" ? "en" : "fr");

/** the news of the last month on this subject — title, link and the feed's own summary */
export async function newsSources(query: string, lang: Lang, signal?: AbortSignal): Promise<Source[]> {
  const feed = (q: string) =>
    `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hl(lang)}&gl=MA&ceid=MA:${hl(lang)}`;

  /* A long editorial brief is a poor search string. Keep short queries intact, but search a long
   * one by its first meaningful subject words; the scorer still vets every returned article. */
  const words = keywords(query);
  const focused = words.length > 6 ? words.slice(0, 6).join(" ") : query;
  const loose = words.slice(0, 6).join(" ") || query;
  let xml = await fetchText(feed(`${focused} when:30d`), 9_000, signal);
  if (!xml || (xml.match(/<item>/g) ?? []).length < 2) {
    xml = (await fetchText(feed(focused), 9_000, signal)) ?? xml;
  }
  if (!xml || (xml.match(/<item>/g) ?? []).length < 2) {
    const fallback = await fetchText(feed(loose), 9_000, signal);
    if (fallback) xml = fallback;
  }
  if (!xml) return [];

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 6);
  return items
    .map((match) => {
      const block = match[1];
      const pick = (tag: string) => stripTags(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block)?.[1] ?? "");
      const title = pick("title");
      const link = (/<link>([\s\S]*?)<\/link>/.exec(block)?.[1] ?? "").trim();
      const summary = pick("description");
      return {
        title,
        url: link,
        line: summary.slice(0, 400) || title,
        engine: "news" as const,
      };
    })
    .filter((source) => source.title && /^https?:/.test(source.url));
}

/** The encyclopaedia: a few pages, their intro, which is the part that carries the definitions. */
async function wikiOnce(query: string, lang: Lang, signal?: AbortSignal): Promise<Source[]> {
  const wiki = lang === "ar" ? "ar" : lang === "en" ? "en" : "fr";
  const url =
    `https://${wiki}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=4` +
    `&gsrsearch=${encodeURIComponent(query)}&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=${WIKI_CHARS}`;
  const body = await fetchText(url, 8_000, signal);
  if (!body) return [];
  try {
    const pages = Object.values(
      (JSON.parse(body) as { query?: { pages?: Record<string, unknown> } }).query?.pages ?? {},
    ) as { title: string; extract?: string; fullurl?: string }[];
    return pages
      .filter((page) => page.extract && page.fullurl)
      .map((page) => ({
        title: page.title,
        url: page.fullurl as string,
        line: (page.extract ?? "").slice(0, 400),
        engine: "wiki" as const,
      }));
  } catch {
    return [];
  }
}

/** Ask the encyclopaedia with focused subject queries and keep every candidate for the scorer.
 * Returning the first non-empty search response is unsafe: Wikipedia can return a real page that
 * has nothing to do with the brief. Retrieval finds candidates; `rank` decides relevance. */
export async function wikiSources(query: string, lang: Lang, signal?: AbortSignal): Promise<Source[]> {
  const words = keywords(query);
  const core = words.slice(0, 6);
  const focused = core.join(" ");
  const short = words.slice(0, 3).join(" ");
  const tail = words.slice(-2).join(" ");
  const anchors = core.slice(0, 2);
  const anchorQueries = core.slice(2).map((word) => [...anchors, word].join(" "));
  const tries = [
    words.length > 6 ? focused : query,
    /* A short anchor query prevents a long sentence from burying the distinctive constraint. */
    ...anchorQueries.slice(-1),
    focused,
    short,
    ...anchorQueries.slice(0, -1),
    tail,
  ].filter((value, index, list) => value && list.indexOf(value) === index).slice(0, 7);

  const sources: Source[] = [];
  const seen = new Set<string>();
  const add = (found: Source[]) => {
    for (const source of found) {
      if (seen.has(source.url)) continue;
      seen.add(source.url);
      sources.push(source);
    }
  };
  const hasRelevantCandidate = () => sources.some(
    (source) => subjectOverlap(query, `${source.title} ${source.line}`) >= MIN_SUBJECT_OVERLAP,
  );
  const fetchBatch = async (batch: string[]) => {
    /* Independent reads run together, but a later fallback is only needed while no candidate has
     * passed the same topical gate used by the scorer. Non-empty is not the same as relevant. */
    const results = await Promise.all(batch.map((attempt) => wikiOnce(attempt, lang, signal).catch(() => [])));
    results.forEach(add);
  };

  /* Always give the focused query and the short distinctive-anchor query a chance. Then stop as
   * soon as they produced topical evidence instead of padding the report with broad side results. */
  await fetchBatch(tries.slice(0, 2));
  for (let index = 2; index < tries.length && !hasRelevantCandidate(); index += 2) {
    await fetchBatch(tries.slice(index, index + 2));
  }
  return sources;
}

/** both engines, in parallel, collapsed into one honest list */
export async function webSources(query: string, lang: Lang, signal?: AbortSignal): Promise<Source[]> {
  const [news, wiki] = await Promise.all([
    newsSources(query, lang, signal).catch(() => []),
    wikiSources(query, lang, signal).catch(() => []),
  ]);
  const seen = new Set<string>();
  return [...wiki, ...news].filter((source) => {
    if (!source.url || seen.has(source.url)) return false;
    seen.add(source.url);
    return true;
  });
}
