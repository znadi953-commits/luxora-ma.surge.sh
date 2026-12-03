import {
  MULTIMODAL_DEMO_DOCS,
  parseUploadedMultimodalFile,
  runRagAnything,
  type Modality,
} from "@/rag/rag-anything";
import { readPage } from "@/router/web";

/* /api/rag/anything — Endpoint Multimodal & Knowledge Graph (architecture HKUDS/RAG-Anything + LightRAG).
 * - Accepte `application/json` (corpus démo, texte/tableaux/LaTeX collés ou URL)
 *   OU `multipart/form-data` (jusqu'à 6 fichiers PDF, DOCX, PPTX, XLSX, CSV, MD, TXT, PNG, JPG, WEBP).
 * - Plafonné à 30 requêtes / minute / IP pour protéger le VLM et les embeddings neuronaux.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 30;
const WINDOW_MS = 60_000;
const seen = new Map<string, { count: number; reset: number }>();

function allow(ip: string): boolean {
  const now = Date.now();
  const cur = seen.get(ip);
  if (!cur || now > cur.reset) {
    seen.set(ip, { count: 1, reset: now + WINDOW_MS });
    return true;
  }
  if (cur.count >= LIMIT) return false;
  cur.count += 1;
  return true;
}

export async function GET() {
  return Response.json(
    {
      ok: true,
      engine: "Luxora RAG-Anything Serverless",
      supportedFormats: ["pdf", "docx", "pptx", "xlsx", "xls", "csv", "md", "txt", "json", "png", "jpg", "webp"],
      modalities: ["text", "table", "equation", "image"],
      stages: ["keyword", "vector", "graph", "fused", "reranked"],
      demoDocs: MULTIMODAL_DEMO_DOCS.map((d) => ({ id: d.id, source: d.source, heading: d.heading })),
    },
    { headers: { "cache-control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allow(ip)) {
    return Response.json(
      { error: "Trente requêtes par minute maximum — réessayez dans quelques secondes." },
      { status: 429 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  let question = "";
  let k = 5;
  let chunkSize = 700;
  let modalityFilter: Modality | "all" = "all";
  let synthesize = false;
  let dryRunEmbeddings = false;
  const docs: {
    id: string;
    source: string;
    heading?: string;
    text: string;
    forcedModality?: Modality;
    imageDataUrl?: string;
  }[] = [];

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      question = String(form.get("question") ?? "").trim();
      k = Math.max(1, Math.min(12, Number(form.get("k") ?? 5) || 5));
      chunkSize = Math.max(250, Math.min(2500, Number(form.get("chunkSize") ?? 700) || 700));
      const mf = String(form.get("modalityFilter") ?? "all");
      if (mf === "text" || mf === "table" || mf === "equation" || mf === "image") modalityFilter = mf;
      synthesize = form.get("synthesize") === "true" || form.get("synthesize") === "1";
      dryRunEmbeddings = form.get("dryRunEmbeddings") === "true";

      const pasted = String(form.get("text") ?? "").trim();
      if (pasted) {
        docs.push({
          id: "texte-colle",
          source: "Texte / Tableau / LaTeX collé",
          heading: "Contenu collé",
          text: pasted.slice(0, 150_000),
        });
      }

      const rawUrl = String(form.get("url") ?? "").trim();
      if (/^https?:\/\//i.test(rawUrl)) {
        const page = await readPage(rawUrl).catch(() => null);
        if (page?.text) {
          docs.push({
            id: "web-url",
            source: rawUrl,
            heading: page.title || rawUrl,
            text: page.text,
          });
        }
      }

      const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      let totalBytes = 0;
      for (const file of files.slice(0, 6)) {
        totalBytes += file.size;
        if (totalBytes > 10 * 1024 * 1024) {
          return Response.json(
            { error: "Taille totale des fichiers limitée à 10 Mo en mode Serverless." },
            { status: 413 }
          );
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        const parsed = await parseUploadedMultimodalFile(file.name, file.type, buf, {
          useVlm: true,
          signal: request.signal,
        });
        docs.push(...parsed);
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      question = typeof body.question === "string" ? body.question.trim() : "";
      if (typeof body.k === "number") k = Math.max(1, Math.min(12, Math.round(body.k)));
      if (typeof body.chunkSize === "number") chunkSize = Math.max(250, Math.min(2500, Math.round(body.chunkSize)));
      if (
        body.modalityFilter === "text" ||
        body.modalityFilter === "table" ||
        body.modalityFilter === "equation" ||
        body.modalityFilter === "image"
      ) {
        modalityFilter = body.modalityFilter;
      }
      synthesize = Boolean(body.synthesize);
      dryRunEmbeddings = Boolean(body.dryRunEmbeddings);

      if (typeof body.text === "string" && body.text.trim()) {
        docs.push({
          id: "texte-colle",
          source: "Texte / Tableau / LaTeX collé",
          heading: "Contenu collé",
          text: body.text.slice(0, 150_000),
        });
      }
      if (typeof body.url === "string" && /^https?:\/\//i.test(body.url.trim())) {
        const page = await readPage(body.url.trim()).catch(() => null);
        if (!page) {
          return Response.json(
            { error: "Cette page web n'a pas répondu — collez le contenu ou importez un fichier." },
            { status: 422 }
          );
        }
        docs.push({
          id: "web-url",
          source: body.url.trim(),
          heading: page.title || body.url.trim(),
          text: page.text,
        });
      }
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Impossible de lire les documents fournis." },
      { status: 400 }
    );
  }

  if (!question) {
    return Response.json(
      { error: "Posez une question (en Darija, Arabe, Français ou Anglais) pour lancer la recherche multimodale." },
      { status: 400 }
    );
  }

  try {
    const result = await runRagAnything({
      question,
      docs: docs.length > 0 ? docs : undefined,
      k,
      chunkSize,
      modalityFilter,
      synthesize,
      dryRunEmbeddings,
      signal: request.signal,
    });
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'exécution RAG-Anything." },
      { status: 500 }
    );
  }
}
