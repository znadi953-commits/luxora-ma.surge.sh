import { userFromRequest } from "@/auth/current";
import {
  createCompanyAgent,
  listCompanyAgents,
  type CompanyDocInput,
} from "@/chatagent/store";
import { parseUploadedMultimodalFile } from "@/rag/rag-anything";
import { readPage } from "@/router/web";

/* /api/company-agents — Liste et création d'agents d'entreprise entraînés sur leurs propres données. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const CREATE_LIMIT = 20; // par heure par IP
const seenCreate = new Map<string, { count: number; reset: number }>();

function allowCreate(ip: string): boolean {
  const now = Date.now();
  const cell = seenCreate.get(ip);
  if (!cell || now > cell.reset) {
    seenCreate.set(ip, { count: 1, reset: now + 3_600_000 });
    return true;
  }
  if (cell.count >= CREATE_LIMIT) return false;
  cell.count += 1;
  return true;
}

export async function GET(request: Request) {
  const user = await userFromRequest(request).catch(() => null);
  const agents = await listCompanyAgents(user?.id);
  return Response.json({ ok: true, agents }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allowCreate(ip)) {
    return Response.json(
      { error: "Limite atteinte (20 créations d'agents / heure). Réessayez plus tard." },
      { status: 429 }
    );
  }

  const user = await userFromRequest(request).catch(() => null);
  const contentType = request.headers.get("content-type") ?? "";

  let companyName = "";
  let agentName = "";
  let emoji = "🤖";
  let sector = "";
  let welcomeMsg = "";
  let instructions = "";
  let sopRules = "";
  let whatsappHandoff = "";
  let connectors: string[] = [];
  const initialDocs: CompanyDocInput[] = [];

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      companyName = String(form.get("companyName") ?? "").trim();
      agentName = String(form.get("agentName") ?? "").trim();
      emoji = String(form.get("emoji") ?? "🤖").trim() || "🤖";
      sector = String(form.get("sector") ?? "").trim();
      welcomeMsg = String(form.get("welcomeMsg") ?? "").trim();
      instructions = String(form.get("instructions") ?? "").trim();
      sopRules = String(form.get("sopRules") ?? "").trim();
      whatsappHandoff = String(form.get("whatsappHandoff") ?? "").trim();
      const rawConn = String(form.get("connectors") ?? "");
      if (rawConn) connectors = rawConn.split(",").map((s) => s.trim()).filter(Boolean);

      const pastedData = String(form.get("companyData") ?? "").trim();
      if (pastedData) {
        initialDocs.push({
          sourceName: "Données & Catalogue Entreprise",
          heading: `Base officielle — ${companyName || "Entreprise"}`,
          modality: pastedData.includes("| ---") ? "table" : "text",
          content: pastedData,
        });
      }

      const siteUrl = String(form.get("companyUrl") ?? "").trim();
      if (/^https?:\/\//i.test(siteUrl)) {
        const page = await readPage(siteUrl).catch(() => null);
        if (page?.text) {
          initialDocs.push({
            sourceName: siteUrl,
            heading: page.title || siteUrl,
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
          return Response.json({ error: "Fichiers limités à 10 Mo au total." }, { status: 413 });
        }
        const parsed = await parseUploadedMultimodalFile(
          file.name,
          file.type,
          new Uint8Array(await file.arrayBuffer()),
          { useVlm: true, signal: request.signal }
        );
        for (const p of parsed) {
          initialDocs.push({
            sourceName: p.source,
            heading: p.heading,
            modality: p.forcedModality ?? (p.text.includes("| ---") ? "table" : "text"),
            content: p.text,
          });
        }
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      companyName = String(body.companyName ?? "").trim();
      agentName = String(body.agentName ?? "").trim();
      emoji = String(body.emoji ?? "🤖").trim() || "🤖";
      sector = String(body.sector ?? "").trim();
      welcomeMsg = String(body.welcomeMsg ?? "").trim();
      instructions = String(body.instructions ?? "").trim();
      sopRules = String(body.sopRules ?? "").trim();
      whatsappHandoff = String(body.whatsappHandoff ?? "").trim();
      if (Array.isArray(body.connectors)) connectors = body.connectors.map(String);

      const pastedData = String(body.companyData ?? "").trim();
      if (pastedData) {
        initialDocs.push({
          sourceName: "Données & Catalogue Entreprise",
          heading: `Base officielle — ${companyName || "Entreprise"}`,
          modality: pastedData.includes("| ---") ? "table" : "text",
          content: pastedData,
        });
      }
      const siteUrl = String(body.companyUrl ?? "").trim();
      if (/^https?:\/\//i.test(siteUrl)) {
        const page = await readPage(siteUrl).catch(() => null);
        if (page?.text) {
          initialDocs.push({
            sourceName: siteUrl,
            heading: page.title || siteUrl,
            modality: "text",
            content: page.text,
          });
        }
      }
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Requête invalide." },
      { status: 400 }
    );
  }

  if (!companyName) {
    return Response.json({ error: "Indiquez le nom de l'entreprise." }, { status: 400 });
  }

  const created = await createCompanyAgent({
    ownerId: user?.id ?? "anon",
    companyName,
    agentName,
    emoji,
    sector,
    welcomeMsg,
    instructions,
    sopRules,
    whatsappHandoff,
    connectors,
    initialDocs,
  });

  return Response.json(
    {
      ok: true,
      agent: created.agent,
      apiKey: created.apiKey,
      links: {
        portal: `/c/${created.agent.slug}`,
        askApi: `/api/company-agents/${created.agent.slug}/ask`,
        trainApi: `/api/company-agents/${created.agent.slug}/train`,
        widgetJs: `/api/company-agents/${created.agent.slug}/widget.js`,
      },
    },
    { status: 201 }
  );
}
