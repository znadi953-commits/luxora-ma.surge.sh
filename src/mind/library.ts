/* المكتبة — the studio's own knowledge, made searchable.
 *
 * The complaint this answers: the agent has 61 tools, 100+ methods, 64 pages and a shelf of reports,
 * and yet it answered "how do I do X" from the model's memory — which is where a small free model is
 * weakest. The knowledge was already here; nothing was reading it.
 *
 * So the library is built from the code itself, at import time, with no database and no embedding
 * service:
 *
 *   METHOD  every skill brief in src/skills/library.ts — what to do, in what order, what "done" is
 *   TOOL    every tool in the registry — its name, its signature, and what it actually returns
 *   PAGE    every page on the site — what it is for, and the words a person would type to find it
 *
 * ONE index, BM25-ish, no dependencies. It answers in Arabic, Darija, French and English at once
 * because the tokeniser normalises all four: Arabic letters are folded (أ إ آ → ا, ى → ي, ة → ه, the
 * tashkeel dropped), Darija in Latin letters is read through the same dictionary the voice uses, and
 * Latin terms are lowercased with their diacritics stripped.
 *
 * What it is NOT: a vector store. There is no embedding key in this project's free stack, and a
 * 4,000-document lexical index with an IDF that is honest about rare words beats a bad embedding on
 * a corpus this small. Everything here is testable, which is the point.
 */

import { TOOLS } from "@/agent/tools";
import { PLACES } from "@/nav/sitemap";
import { expandToken } from "./keywords";
import { SKILLS } from "@/skills/library";

export type DocKind = "method" | "tool" | "page";

export type Doc = {
  id: string;
  kind: DocKind;
  title: string;
  /** the one line a person reads in a result list */
  line: string;
  /** what the agent gets when the doc is retrieved */
  body: string;
  /** extra words that should find this doc (Arabic, Darija, English) */
  keywords: string;
};

/* ── the corpus ─────────────────────────────────────────────────────────────
   Built once per lambda. ~4k documents would be a problem; this corpus is a few hundred, and the
   whole thing is strings that were already in the bundle. */

function buildCorpus(): Doc[] {
  const docs: Doc[] = [];

  for (const skill of SKILLS) {
    docs.push({
      id: `method:${skill.id}`,
      kind: "method",
      title: skill.name,
      line: `${skill.area} · ${skill.when}`,
      body: [
        `METHOD ${skill.name} (${skill.area}) — use it when: ${skill.when}.`,
        `It produces: ${skill.output}.`,
        skill.brief,
      ].join("\n"),
      keywords: `skill method طريقة منهج ${skill.area} ${skill.name} ${skill.when}`,
    });
  }

  for (const tool of TOOLS) {
    /* brain_search is not part of the library: it is the way INTO the library, it is already in every
       agent prompt as a tool, and leaving it in made it the top hit for the broadest questions simply
       because it quotes every other document's vocabulary */
    if (tool.name === "brain_search") continue;
    docs.push({
      id: `tool:${tool.name}`,
      kind: "tool",
      title: tool.name,
      line: tool.description.slice(0, 160),
      body: `TOOL ${tool.name} — takes ${tool.signature}\n${tool.description}`,
      keywords: `tool أداة adawat ${tool.name} ${tool.label ?? ""}`,
    });
  }

  for (const place of PLACES) {
    docs.push({
      id: `page:${place.href}`,
      kind: "page",
      title: `${place.label} (${place.href})`,
      line: place.desc,
      body: `PAGE ${place.href} — ${place.label}: ${place.desc}\nOpen it at ${place.href}. Section: ${place.section}.`,
      keywords: `${(place.tags ?? []).join(" ")} صفحة ${place.label} ${place.href}`,
    });
  }

  return docs;
}

/* Built on first USE, never at import.
 *
 * `buildCorpus()` reads TOOLS from the tool registry, and the tool registry imports this module back
 * to expose `brain_search`. Import-time construction therefore ran *inside* that cycle and died with
 * "Cannot access 'aH' before initialization" the first time a page reached the agent — a Temporal
 * Dead Zone error that only shows up in a production build. Deferring the build costs nothing: the
 * corpus is a few hundred strings and nothing asks for it before a request arrives. */
let corpus: Doc[] | null = null;

export function LIBRARY(): Doc[] {
  if (!corpus) corpus = buildCorpus();
  return corpus;
}

/* ── the tokeniser: four languages, one alphabet ───────────────────────────── */

const AR_DIACRITICS = /[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED]/g;

/** Fold Arabic to one spelling, and Latin to lowercase ASCII. */
export function foldToken(raw: string): string {
  let word = raw.toLowerCase().replace(AR_DIACRITICS, "");
  word = word
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}_]+/gu, "");
  return word;
}

const STOP = new Set([
  /* English */
  "the", "and", "for", "with", "that", "this", "from", "what", "how", "why", "can", "you", "your", "are", "was",
  "have", "has", "not", "but", "all", "any", "one", "two", "use", "using", "into", "out", "its", "our", "who",
  /* Arabic / Darija */
  "من", "في", "على", "عن", "الى", "إلى", "او", "أو", "و", "ثم", "كما", "هذا", "هذه", "ذلك", "التي", "الذي", "ما",
  "هل", "لا", "ان", "أن", "كان", "هو", "هي", "كيف", "لماذا", "اي", "أي", "كل", "بعد", "قبل", "مع",
  "dyal", "dial", "bghit", "wach", "kifach", "3lach", "hada", "hadi", "3la", "m3a", "chi", "haja", "kolchi",
]);

export function tokenize(text: string): string[] {
  return text
    .split(/[^\p{L}\p{N}_]+/u)
    .map(foldToken)
    .filter((word) => word.length > 1 && !STOP.has(word));
}

/* ── the index ─────────────────────────────────────────────────────────────── */

type Entry = { doc: Doc; tokens: Map<string, number>; length: number; norm: string };

function buildIndex(docs: Doc[]): { entries: Entry[]; df: Map<string, number>; avg: number } {
  const entries: Entry[] = [];
  const df = new Map<string, number>();
  let total = 0;
  for (const doc of docs) {
    const text = `${doc.title} ${doc.line} ${doc.keywords} ${doc.body}`;
    const list = tokenize(text);
    const tokens = new Map<string, number>();
    for (const token of list) tokens.set(token, (tokens.get(token) ?? 0) + 1);
    for (const token of tokens.keys()) df.set(token, (df.get(token) ?? 0) + 1);
    total += list.length;
    entries.push({ doc, tokens, length: list.length, norm: foldToken(doc.title) });
  }
  return { entries, df, avg: total / Math.max(1, docs.length) };
}

/* same reason as the corpus: built on first search, memoised for the life of the lambda */
let indexCache: { entries: Entry[]; df: Map<string, number>; avg: number } | null = null;

function indexed(): { entries: Entry[]; df: Map<string, number>; avg: number } {
  if (!indexCache) indexCache = buildIndex(LIBRARY());
  return indexCache;
}

export type Hit = { doc: Doc; score: number; why: string };

/** BM25-lite: a rare word counts for more, a long document does not win by being long, and a query
 *  that matches the title gets a bonus — the same shape a search engine uses, in thirty lines. */
export function searchLibrary(query: string, limit = 6): Hit[] {
  const raw = [...new Set(tokenize(query))];
  if (!raw.length) return [];
  const INDEX = indexed();
  /* every token is searched with its own weight, and with the words the glossary bridges it to
     (Arabic request → the English the corpus is written in) at a lower weight: an exact match must
     still beat a guess */
  const terms: { word: string; weight: number }[] = [];
  for (const word of raw) {
    terms.push({ word, weight: 1 });
    for (const extra of expandToken(word)) {
      const folded = foldToken(extra);
      if (folded && !raw.includes(folded)) terms.push({ word: folded, weight: 0.55 });
    }
  }
  const hits: Hit[] = [];
  const total = INDEX.entries.length;
  const k1 = 1.4;
  const b = 0.72;

  for (const entry of INDEX.entries) {
    let score = 0;
    const matched: string[] = [];
    for (const { word, weight } of terms) {
      const tf = entry.tokens.get(word);
      if (!tf) continue;
      const df = INDEX.df.get(word) ?? 1;
      const idf = Math.log(1 + (total - df + 0.5) / (df + 0.5));
      score += weight * idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * entry.length) / INDEX.avg)));
      matched.push(word);
      if (entry.norm.includes(word)) score += weight * idf * 0.6;
    }
    if (score <= 0) continue;
    hits.push({ doc: entry.doc, score, why: matched.slice(0, 6).join(" · ") });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 20)));
}

/** What the agent is handed: short, citable, and never the whole corpus. */
export function libraryBrief(hits: Hit[], maxChars = 3_200): string {
  if (!hits.length) return "";
  const blocks = hits.map((hit, index) => `[${index + 1}] ${hit.doc.kind.toUpperCase()} — ${hit.doc.title}\n${hit.doc.body.slice(0, 700)}`);
  return blocks.join("\n\n").slice(0, maxChars);
}

export function libraryStats(): { total: number; methods: number; tools: number; pages: number; words: number } {
  const docs = LIBRARY();
  const words = docs.reduce((sum, doc) => sum + tokenize(doc.body).length, 0);
  return {
    total: docs.length,
    methods: docs.filter((doc) => doc.kind === "method").length,
    tools: docs.filter((doc) => doc.kind === "tool").length,
    pages: docs.filter((doc) => doc.kind === "page").length,
    words,
  };
}
