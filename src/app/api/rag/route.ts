import { CORPUS, bench } from "@/rag/bench";
import { build, cite, retrieve, type Doc, type Strategy } from "@/rag/pipeline";
import { readPage } from "@/router/web";

/* The retrieval layer, as an endpoint — layer 2 of the architecture, the part that was missing.
 *
 *   POST { question, text?, url?, docs?, k?, size?, strategy?, filter? }
 *     → every stage of the pipeline, with its own ranking: keyword (BM25), vector (hashing embedder),
 *       fused (Reciprocal Rank Fusion) and reranked — plus the chunks, their scores and their citations.
 *
 *   GET  → the demo corpus size, and ?bench=1 runs the labelled benchmark (3 strategies × 3 chunk sizes
 *          × 4 stages, recall@3 and MRR) with no model involved.
 *
 * Public on purpose: it holds nothing of anyone's, costs no key, and a stranger deciding whether this
 * site can retrieve should be able to ask it a question. Rate-limited per address inside the route. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 60; // calls per minute per address
const seen = new Map<string, { count: number; reset: number }>();

function allow(address: string): boolean {
  const now = Date.now();
  const cell = seen.get(address);
  if (!cell || now > cell.reset) {
    seen.set(address, { count: 1, reset: now + 60_000 });
    return true;
  }
  if (cell.count >= LIMIT) return false;
  cell.count += 1;
  return true;
}

function corpusDocs(): Doc[] {
  return CORPUS.docs.map((doc) => ({ ...doc }));
}

let cache: { at: number; result: ReturnType<typeof bench> } | null = null;

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("bench") === "1") {
    if (!cache || Date.now() - cache.at > 10 * 60_000) cache = { at: Date.now(), result: bench() };
    return Response.json({ ok: true, ...cache.result, cached: cache.at !== Date.now() }, { headers: { "cache-control": "no-store" } });
  }
  return Response.json(
    {
      ok: true,
      demo: { docs: CORPUS.docs.length, questions: CORPUS.questions.length, sources: CORPUS.docs.map((doc) => doc.source) },
      stages: ["keyword", "vector", "fused", "reranked"],
      defaults: { k: 5, size: 600, strategy: "semantic" },
    },
    { headers: { "cache-control": "no-store" } },
  );
}

type Body = {
  question?: unknown;
  text?: unknown;
  url?: unknown;
  docs?: unknown;
  k?: unknown;
  size?: unknown;
  strategy?: unknown;
  filter?: unknown;
};

export async function POST(request: Request) {
  const address = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allow(address)) return Response.json({ error: "Soixante requêtes par minute : réessayez dans un instant." }, { status: 429 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return Response.json({ error: "Posez une question : c'est elle qui pilote la recherche." }, { status: 400 });

  const began = Date.now();
  const docs: Doc[] = [];
  if (Array.isArray(body.docs)) {
    for (const item of body.docs.slice(0, 40)) {
      const one = item as { id?: unknown; text?: unknown; source?: unknown; heading?: unknown };
      if (typeof one?.text === "string" && one.text.trim()) {
        docs.push({
          id: typeof one.id === "string" ? one.id : `doc-${docs.length + 1}`,
          text: one.text,
          source: typeof one.source === "string" ? one.source : undefined,
          heading: typeof one.heading === "string" ? one.heading : undefined,
        });
      }
    }
  }
  if (typeof body.text === "string" && body.text.trim()) {
    docs.push({ id: "paste", text: body.text.slice(0, 200_000), source: "texte collé", heading: "Texte collé" });
  }
  if (typeof body.url === "string" && /^https?:\/\//i.test(body.url.trim())) {
    const page = await readPage(body.url.trim()).catch(() => null);
    if (!page) return Response.json({ error: "Cette page n'a pas répondu : donnez le texte à la place." }, { status: 422 });
    docs.push({ id: "url", text: page.text, source: body.url.trim(), heading: page.title || body.url.trim() });
  }
  if (!docs.length) docs.push(...corpusDocs());

  const strategy: Strategy = body.strategy === "fixed" || body.strategy === "hierarchical" ? body.strategy : "semantic";
  const size = typeof body.size === "number" ? Math.max(200, Math.min(4000, Math.round(body.size))) : 600;
  const k = typeof body.k === "number" ? Math.max(1, Math.min(20, Math.round(body.k))) : 5;
  const filter = body.filter && typeof body.filter === "object" ? (body.filter as { source?: string; heading?: string }) : undefined;

  const index = build(docs, { strategy, size });
  const stages = retrieve(index, question, { k, filter });

  const shape = (hits: typeof stages.fused) =>
    hits.map((hit, position) => ({
      rank: position + 1,
      id: hit.chunk.id,
      source: hit.chunk.source,
      heading: hit.chunk.heading,
      tokens: hit.chunk.tokens,
      bm25: hit.bm25 !== undefined ? Number(hit.bm25.toFixed(3)) : null,
      cosine: hit.cosine !== undefined ? Number(hit.cosine.toFixed(3)) : null,
      fused: hit.fused ?? null,
      rerank: hit.rerank ?? null,
      terms: hit.terms ?? [],
      quote: cite(hit, 420),
    }));

  return Response.json(
    {
      ok: true,
      question,
      corpus: { docs: docs.length, chars: docs.reduce((sum, doc) => sum + doc.text.length, 0), chunks: index.chunks.length, strategy, size },
      embedder: { kind: "hashing (256d, signed, FNV-1a, idf-weighted)", key: false, dim: 256 },
      indexMs: index.builtMs,
      ms: Date.now() - began,
      stages: {
        keyword: shape(stages.keyword),
        vector: shape(stages.vector),
        fused: shape(stages.fused),
        reranked: shape(stages.reranked),
      },
      answerChunks: shape(stages.reranked),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
