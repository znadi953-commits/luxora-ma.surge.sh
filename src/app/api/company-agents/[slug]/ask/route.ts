import { askCompanyAgent, getCompanyAgentBySlug, type DeviceKind } from "@/chatagent/store";

/* /api/company-agents/[slug]/ask — Passerelle Universelle (CORS ouvert) :
 * Connecte l'agent d'entreprise à n'importe quelle plateforme (Site Web, WhatsApp/n8n/Make,
 * Telegram, Shopify, CRM) et n'importe quel appareil (PC, Mobile, Smartwatch, ESP32/Raspberry Pi IoT, Caisse POS).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Type",
};

const LIMIT = 45; // requêtes / minute / IP
const seen = new Map<string, { count: number; reset: number }>();

function allow(ip: string): boolean {
  const now = Date.now();
  const cell = seen.get(ip);
  if (!cell || now > cell.reset) {
    seen.set(ip, { count: 1, reset: now + 60_000 });
    return true;
  }
  if (cell.count >= LIMIT) return false;
  cell.count += 1;
  return true;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) {
    return Response.json({ error: "Agent introuvable." }, { status: 404, headers: CORS_HEADERS });
  }
  return Response.json(
    {
      ok: true,
      agent: {
        slug: agent.slug,
        companyName: agent.companyName,
        agentName: agent.agentName,
        emoji: agent.emoji,
        sector: agent.sector,
        welcomeMsg: agent.welcomeMsg,
        docsCount: agent.docsCount,
        sources: agent.sources,
        connectors: agent.connectors,
      },
    },
    { headers: { ...CORS_HEADERS, "cache-control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allow(ip)) {
    return Response.json(
      { error: "Trop de requêtes — réessayez dans un instant." },
      { status: 429, headers: CORS_HEADERS }
    );
  }

  const { slug } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400, headers: CORS_HEADERS });
  }

  const question = String(body.question ?? body.message ?? body.text ?? "").trim();
  if (!question) {
    return Response.json({ error: "Champ `question` requis." }, { status: 400, headers: CORS_HEADERS });
  }

  const rawDevice = String(
    body.device ?? request.headers.get("x-device-type") ?? "web"
  ).toLowerCase();
  const validDevices: DeviceKind[] = ["web", "mobile", "watch", "iot", "whatsapp", "pos", "api"];
  const device: DeviceKind = (validDevices.includes(rawDevice as DeviceKind)
    ? rawDevice
    : "api") as DeviceKind;

  const history = Array.isArray(body.history)
    ? (body.history as { role: "user" | "assistant"; content: string }[])
    : [];

  try {
    const out = await askCompanyAgent(slug, {
      question,
      history,
      device,
      signal: request.signal,
    });
    return Response.json(out, { headers: { ...CORS_HEADERS, "cache-control": "no-store" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur serveur.";
    return Response.json(
      { error: msg },
      { status: msg.includes("introuvable") ? 404 : 500, headers: CORS_HEADERS }
    );
  }
}
