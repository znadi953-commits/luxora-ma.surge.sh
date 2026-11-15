/* Retrieval, for real — the four stages the architecture poster names, in one place.
 *
 * The poster's layer 2 is: ingest → chunk → embed → vector store → hybrid search → rerank →
 * metadata filter. The site had the first two (`src/context/pack.ts` splits a document on its own
 * headings) and a lexical scorer, and said out loud that it had no vector store. This is that layer:
 *
 *   embed   a deterministic hashing embedder (below) — no key, no GPU, no network, 0 ms, and it is
 *           NOT a neural model: it maps words and character trigrams into a fixed 256-dimension
 *           space with signed hashing. It captures morphology and shared stems; it does not capture
 *           meaning the way a trained encoder does, and every screen that shows it says so.
 *   index   BM25 over the same corpus (real idf, real length normalisation)
 *   fuse    Reciprocal Rank Fusion of the two rankings — the standard way to combine a keyword
 *           search and a vector search without pretending their scores are on the same scale
 *   rerank  a second, slower look at the top of the fused list: query-term coverage, proximity,
 *           heading match, and a length penalty — the cheap half of a cross-encoder
 *   filter  metadata (heading, source, seq range) applied before the ranking, as a real index does
 *
 * Why a hashing embedder instead of a model: a serverless function here has no key for an embedding
 * API in every deployment, and a feature that silently degrades because a key is missing is the kind
 * of thing this studio refuses. So the default is honest, offline and fast; `EMBEDDING_URL` swaps in
 * any OpenAI-compatible embedding endpoint and the pipeline keeps the same interface.
 *
 * The benchmarks are in `bench.ts` and the numbers come from the code, never from a claim.
 */

import { STOP_WORDS } from "./stop";

export type Doc = { id: string; text: string; source?: string; heading?: string; meta?: Record<string, string> };
export type Chunk = {
  id: string;
  docId: string;
  seq: number;
  heading: string;
  source: string;
  body: string;
  tokens: number;
  meta: Record<string, string>;
  vector?: Float32Array;
};
export type Stage = "keyword" | "vector" | "fused" | "reranked";

export type Hit = {
  chunk: Chunk;
  /** every score that contributed, so a person can see WHY it came back */
  bm25?: number;
  cosine?: number;
  fused?: number;
  rerank?: number;
  terms?: string[];
};

export const EMBED_DIM = 256;

/* ── tokens ──────────────────────────────────────────────────────────────────────────────────── */

/* the function words live in their own file, because they are a recogniser and not output */
const STOP = STOP_WORDS;

export function tokenize(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** A light stemmer: enough to make "retrieval" and "retrieve" meet, honest about being a stemmer. */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/(isations?|izations?|ements?|ement|ments?)$/u, "")
    .replace(/(ing|ed|es|s)$/u, "")
    .replace(/(er|ir|re)$/u, "");
}

/** Signed hashing into EMBED_DIM: word unigrams, word bigrams and character trigrams.
 *  Deterministic across runs and machines (FNV-1a), so an index built yesterday still scores the same. */
export function hash(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function embed(
  text: string,
  weight = { word: 1, bigram: 0.6, trigram: 0.35 },
  idf?: Map<string, number>,
): Float32Array {
  const vector = new Float32Array(EMBED_DIM);
  const raw = tokenize(text);
  const stems = raw.map(stem);
  for (let i = 0; i < stems.length; i += 1) {
    const word = stems[i];
    /* rarity weighting: without it a hashing embedder lets "le site" outvote "TVA" or "sherlock" */
    const rare = idf ? Math.max(0.35, Math.min(4, idf.get(word) ?? 1)) : 1;
    const slot = hash(`w:${word}`) % EMBED_DIM;
    vector[slot] += (hash(`s:${word}`) % 2 === 0 ? 1 : -1) * weight.word * rare;
    if (i + 1 < stems.length) {
      const slot2 = hash(`b:${word} ${stems[i + 1]}`) % EMBED_DIM;
      vector[slot2] += (hash(`sb:${word}`) % 2 === 0 ? 1 : -1) * weight.bigram * rare;
    }
    const padded = `^${word}$`;
    for (let k = 0; k + 3 <= padded.length; k += 1) {
      const gram = padded.slice(k, k + 3);
      const slot3 = hash(`t:${gram}`) % EMBED_DIM;
      vector[slot3] += (hash(`st:${gram} ${word}`) % 2 === 0 ? 1 : -1) * weight.trigram;
    }
  }
  let norm = 0;
  for (let i = 0; i < EMBED_DIM; i += 1) norm += vector[i] * vector[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBED_DIM; i += 1) vector[i] /= norm;
  return vector;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < EMBED_DIM; i += 1) sum += a[i] * b[i];
  return sum;
}

/* ── chunking ────────────────────────────────────────────────────────────────────────────────── */

export type Strategy = "fixed" | "semantic" | "hierarchical";

/** Three ways to cut, because the poster names three and the choice measurably changes recall.
 *  Every chunk keeps its heading and its source, which is what makes a citation possible at all. */
export function chunk(docs: Doc[], options: { size?: number; overlap?: number; strategy?: Strategy } = {}): Chunk[] {
  const size = Math.max(200, Math.min(4000, options.size ?? 900));
  const overlap = Math.max(0, Math.min(Math.floor(size / 2), options.overlap ?? Math.floor(size / 8)));
  const strategy = options.strategy ?? "hierarchical";
  const out: Chunk[] = [];
  const push = (doc: Doc, heading: string, body: string) => {
    const text = body.trim();
    if (!text) return;
    out.push({
      id: `${doc.id}#${out.length.toString().padStart(3, "0")}`,
      docId: doc.id,
      seq: out.length,
      heading: heading.slice(0, 160),
      source: doc.source ?? doc.id,
      body: text,
      tokens: Math.round(text.length / 3.6),
      meta: doc.meta ?? {},
    });
  };
  const windows = (doc: Doc, heading: string, body: string) => {
    if (body.length <= size) {
      push(doc, heading, body);
      return;
    }
    for (let start = 0; start < body.length; start += size - overlap) {
      push(doc, heading, body.slice(start, start + size));
      if (start + size >= body.length) break;
    }
  };

  for (const doc of docs) {
    const text = (doc.text ?? "").replace(/\r\n/g, "\n").trim();
    if (!text) continue;
    if (strategy === "fixed") {
      windows(doc, doc.heading ?? "", text);
      continue;
    }
    if (strategy === "semantic") {
      /* paragraphs kept whole while they fit, then packed together — a paragraph is the smallest
         unit that argues one thing, so cutting inside one is what breaks an answer */
      let buffer = "";
      for (const paragraph of text.split(/\n\s*\n/)) {
        const clean = paragraph.trim();
        if (!clean) continue;
        if ((buffer + "\n\n" + clean).length <= size) {
          buffer = buffer ? `${buffer}\n\n${clean}` : clean;
          continue;
        }
        if (buffer) push(doc, doc.heading ?? "", buffer);
        buffer = clean.length > size ? "" : clean;
        if (clean.length > size) windows(doc, doc.heading ?? "", clean);
      }
      if (buffer) push(doc, doc.heading ?? "", buffer);
      continue;
    }
    /* hierarchical: the document's own headings first, its windows last */
    const hasHeadings = /^#{1,4}\s+\S/m.test(text) || /^[A-Z][^\n]{2,80}$/m.test(text.split("\n")[0] ?? "");
    if (!hasHeadings) {
      windows(doc, doc.heading ?? "", text);
      continue;
    }
    const parts = /^#{1,4}\s+\S/m.test(text) ? text.split(/\n(?=#{1,4}\s+\S)/) : [text];
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const firstLine = trimmed.split("\n")[0] ?? "";
      const heading = firstLine.replace(/^#{1,4}\s*/, "").trim() || doc.heading || "";
      windows(doc, heading, trimmed);
    }
  }
  return out;
}

/* ── the index ──────────────────────────────────────────────────────────────────────────────── */

export type Built = {
  chunks: Chunk[];
  idf: Map<string, number>;
  avgLength: number;
  builtMs: number;
};

export function build(docs: Doc[], options: { size?: number; overlap?: number; strategy?: Strategy } = {}): Built {
  const began = Date.now();
  const chunks = chunk(docs, options);
  const df = new Map<string, number>();
  let total = 0;
  for (const item of chunks) {
    const seen = new Set(tokenize(`${item.heading} ${item.body}`).map(stem));
    for (const term of seen) df.set(term, (df.get(term) ?? 0) + 1);
    total += tokenize(item.body).length;
  }
  const idf = new Map<string, number>();
  const N = Math.max(1, chunks.length);
  for (const [term, count] of df) idf.set(term, Math.log(1 + (N - count + 0.5) / (count + 0.5)));
  /* the vectors are computed WITH the corpus statistics, because that is what makes them comparable */
  for (const item of chunks) item.vector = embed(`${item.heading} ${item.heading} ${item.body}`, undefined, idf);
  return { chunks, idf, avgLength: chunks.length ? total / chunks.length : 0, builtMs: Date.now() - began };
}

const K1 = 1.5;
const B = 0.75;

export function bm25(index: Built, query: string, chunk: Chunk): number {
  const terms = tokenize(query).map(stem);
  if (!terms.length) return 0;
  const content = tokenize(`${chunk.heading} ${chunk.heading} ${chunk.body}`).map(stem);
  const length = Math.max(1, tokenize(chunk.body).length);
  const counts = new Map<string, number>();
  for (const term of content) counts.set(term, (counts.get(term) ?? 0) + 1);
  let score = 0;
  for (const term of new Set(terms)) {
    const tf = counts.get(term) ?? 0;
    if (!tf) continue;
    const idf = index.idf.get(term) ?? 0.4;
    score += idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * length) / Math.max(1, index.avgLength))));
  }
  return score;
}

/* ── the four stages ───────────────────────────────────────────────────────────────────────── */

export type Filter = { source?: string; heading?: string; seqFrom?: number; seqTo?: number };

function passes(chunk: Chunk, filter?: Filter): boolean {
  if (!filter) return true;
  if (filter.source && !chunk.source.toLowerCase().includes(filter.source.toLowerCase())) return false;
  if (filter.heading && !chunk.heading.toLowerCase().includes(filter.heading.toLowerCase())) return false;
  if (filter.seqFrom !== undefined && chunk.seq < filter.seqFrom) return false;
  if (filter.seqTo !== undefined && chunk.seq > filter.seqTo) return false;
  return true;
}

export type Stages = {
  keyword: Hit[];
  vector: Hit[];
  fused: Hit[];
  reranked: Hit[];
};

/** The whole layer 2 in one call, and every stage is returned — the page shows them side by side,
 *  so "hybrid" is not a word a person has to take on faith. */
export function retrieve(index: Built, query: string, options: { k?: number; filter?: Filter; rerank?: boolean } = {}): Stages {
  const k = Math.max(1, Math.min(50, options.k ?? 5));
  const pool = index.chunks.filter((item) => passes(item, options.filter));
  const queryVector = embed(query, undefined, index.idf);

  const keyword = pool
    .map((item) => ({ chunk: item, bm25: bm25(index, query, item) }))
    .filter((hit) => (hit.bm25 ?? 0) > 0)
    .sort((a, b) => (b.bm25 ?? 0) - (a.bm25 ?? 0));

  const vector = pool
    .map((item) => ({ chunk: item, cosine: cosine(queryVector, item.vector ?? embed(item.body)) }))
    .sort((a, b) => (b.cosine ?? 0) - (a.cosine ?? 0));

  /* Reciprocal Rank Fusion, k = 60: the standard constant. It only ever looks at POSITIONS, so the
     two scores never have to be put on the same scale — which is exactly why it is the honest way to
     combine a keyword search and a vector search. */
  const RRF = 60;
  const merged = new Map<string, Hit>();
  const fusedScore = new Map<string, number>();
  const take = (hit: Hit, position: number, fields: Partial<Hit>) => {
    const current = merged.get(hit.chunk.id) ?? { chunk: hit.chunk };
    merged.set(hit.chunk.id, { ...current, ...fields, chunk: hit.chunk });
    fusedScore.set(hit.chunk.id, (fusedScore.get(hit.chunk.id) ?? 0) + 1 / (RRF + position));
  };
  keyword.slice(0, 30).forEach((hit, index) => take(hit, index + 1, { bm25: hit.bm25 }));
  vector.slice(0, 30).forEach((hit, index) => take(hit, index + 1, { cosine: hit.cosine }));
  const fused = [...merged.values()]
    .map((hit) => ({ ...hit, fused: Number(((fusedScore.get(hit.chunk.id) ?? 0) * 1000).toFixed(3)) }))
    .sort((a, b) => (b.fused ?? 0) - (a.fused ?? 0));

  const reranked = options.rerank === false ? fused.slice(0, k) : rerank(query, fused, k);
  return { keyword: keyword.slice(0, k), vector: vector.slice(0, k), fused: fused.slice(0, k), reranked };
}

/** The cheap half of a cross-encoder: every query term that the chunk really contains, how close
 *  together they sit, whether the heading carries one, and a penalty for padding.
 *  It re-orders the top of the fused list; it never invents a chunk that no stage returned. */
export function rerank(query: string, hits: Hit[], k: number): Hit[] {
  const terms = [...new Set(tokenize(query).map(stem))];
  /* the strongest lexical score in the pool, used to put BM25 on a 0–1 scale instead of letting a
     long chunk win because its score happens to be big */
  const topBm25 = Math.max(1e-6, ...hits.map((hit) => hit.bm25 ?? 0));
  const scored = hits.map((hit) => {
    const body = tokenize(hit.chunk.body).map(stem);
    const heading = tokenize(hit.chunk.heading).map(stem);
    const found = terms.filter((term) => body.includes(term) || heading.includes(term));
    const coverage = terms.length ? found.length / terms.length : 0;
    const inHeading = terms.filter((term) => heading.includes(term)).length;
    /* proximity: the smallest window that holds every query term, in words */
    let proximity = 0;
    if (found.length > 1) {
      let best = Infinity;
      for (let i = 0; i < body.length; i += 1) {
        if (!found.includes(body[i])) continue;
        const seen = new Set<string>();
        for (let j = i; j < Math.min(body.length, i + 60); j += 1) {
          if (found.includes(body[j])) seen.add(body[j]);
          if (seen.size === found.length) {
            best = Math.min(best, j - i + 1);
            break;
          }
        }
      }
      proximity = Number.isFinite(best) ? Math.max(0, 1 - best / 90) : 0;
    }
    const lexical = (hit.bm25 ?? 0) / topBm25;
    const penalty = body.length > 260 ? 0.94 : 1;
    const score =
      (0.42 * coverage + 0.16 * proximity + 0.14 * Math.min(1, inHeading / Math.max(1, terms.length)) + 0.28 * lexical) * penalty;
    return { ...hit, rerank: Number(score.toFixed(4)), terms: found };
  });
  return scored.sort((a, b) => (b.rerank ?? 0) - (a.rerank ?? 0) || (b.fused ?? 0) - (a.fused ?? 0)).slice(0, k);
}

/** A citation is only a citation if the reader can check it: this is what the answer carries. */
export function cite(hit: Hit, max = 240): string {
  const body = hit.chunk.body.replace(/\s+/g, " ").trim();
  return body.length > max ? `${body.slice(0, max)}…` : body;
}
