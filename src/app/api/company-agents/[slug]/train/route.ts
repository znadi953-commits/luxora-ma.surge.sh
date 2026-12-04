import { addCompanyAgentDocs, getCompanyAgentBySlug, type CompanyDocInput } from "@/chatagent/store";
import { parseUploadedMultimodalFile } from "@/rag/rag-anything";
import { readPage } from "@/router/web";

/* /api/company-agents/[slug]/train — Entraînement / enrichissement d'un agent d'entreprise
 * sur ses propres fichiers (PDF, Excel, Word, PowerPoint, Images), URLs ou catalogue texte.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 30;
const seen = new Map<string, { count: number; reset: number }>();

function allow(ip: string): boolean {
  const now = Date.now();
  const cell = seen.get(ip);
  if (!cell || now > cell.reset) {
    seen.set(ip, { count: 1, reset: now + 3_600_000 });
    return true;
  }
  if (cell.count >= LIMIT) return false;
  cell.count += 1;
  return true;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allow(ip)) {
    return Response.json({ error: "Trop d'imports de documents — réessayez plus tard." }, { status: 429 });
  }

  const { slug } = await context.params;
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) {
    return Response.json({ error: "Agent entreprise introuvable." }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  const docs: CompanyDocInput[] = [];

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const text = String(form.get("companyData") ?? "").trim();
      if (text) {
        docs.push({
          sourceName: String(form.get("sourceName") ?? "Données Entreprise").slice(0, 100),
          heading: `Données ajoutées — ${agent.companyName}`,
          modality: text.includes("| ---") ? "table" : "text",
          content: text,
        });
      }
      const rawUrl = String(form.get("companyUrl") ?? "").trim();
      if (/^https?:\/\//i.test(rawUrl)) {
        const page = await readPage(rawUrl).catch(() => null);
        if (page?.text) {
          docs.push({
            sourceName: rawUrl,
            heading: page.title || rawUrl,
            modality: "text",
            content: page.text,
          });
        }
      }
      const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      let totalBytes = 0;
      for (const file of files.slice(0, 6)) {
        totalBytes += file.size;
        if (totalBytes > 10 * 1024 * 1024) {
          return Response.json({ error: "Fichiers limités à 10 Mo." }, { status: 413 });
        }
        const parsed = await parseUploadedMultimodalFile(
          file.name,
          file.type,
          new Uint8Array(await file.arrayBuffer()),
          { useVlm: true, signal: request.signal }
        );
        for (const p of parsed) {
          docs.push({
            sourceName: p.source,
            heading: p.heading,
            modality: p.forcedModality ?? (p.text.includes("| ---") ? "table" : "text"),
            content: p.text,
          });
        }
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      const text = String(body.companyData ?? "").trim();
      if (text) {
        docs.push({
          sourceName: String(body.sourceName ?? "Catalogue & FAQ").slice(0, 100),
          heading: `Données — ${agent.companyName}`,
          modality: text.includes("| ---") ? "table" : "text",
          content: text,
        });
      }
      const rawUrl = String(body.companyUrl ?? "").trim();
      if (/^https?:\/\//i.test(rawUrl)) {
        const page = await readPage(rawUrl).catch(() => null);
        if (page?.text) {
          docs.push({
            sourceName: rawUrl,
            heading: page.title || rawUrl,
            modality: "text",
            content: page.text,
          });
        }
      }
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Impossible de traiter les données." },
      { status: 400 }
    );
  }

  if (!docs.length) {
    return Response.json(
      { error: "Ajoutez au moins un fichier (PDF/Excel/Word/Image), une URL ou du texte d'entreprise." },
      { status: 400 }
    );
  }

  const res = await addCompanyAgentDocs(slug, docs);
  return Response.json({ ok: true, slug, ...res });
}
