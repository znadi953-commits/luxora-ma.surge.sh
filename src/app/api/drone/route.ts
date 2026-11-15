import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { dronePrompt, DRONE_SECTORS, type DroneSector } from "@/drone/prompt";

/* DroneInsight — analyse d'une image drone par le modèle de vision du routeur.
   Image redimensionnée côté navigateur (max ~1024px, JPEG), rien n'est stocké,
   20 analyses par heure et par adresse. Le rapport est une pré-analyse visuelle :
   la confirmation se fait au sol, par un humain. Le pilotage, lui, appartient
   au pilote agréé — ce service ne fait que le cerveau (analyse + rapport). */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 20;
const WINDOW = 3_600_000;
const MAX_IMAGE_CHARS = 3_500_000; // ~2.6 MB en base64
const seen = new Map<string, { count: number; reset: number }>();

function allow(address: string): boolean {
  const now = Date.now();
  const cell = seen.get(address);
  if (!cell || now > cell.reset) {
    seen.set(address, { count: 1, reset: now + WINDOW });
    return true;
  }
  cell.count += 1;
  return cell.count <= LIMIT;
}

export async function POST(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allow(address)) return Response.json({ error: "Trop d'analyses pour le moment — réessayez dans un moment." }, { status: 429 });

  let body: { image?: unknown; sector?: unknown };
  try {
    body = (await request.json()) as { image?: unknown; sector?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const image = String(body.image ?? "");
  if (!image.startsWith("data:image/") || image.length > MAX_IMAGE_CHARS) {
    return Response.json({ error: "Image manquante ou trop lourde — choisissez une image de moins de ~2,5 Mo." }, { status: 400 });
  }
  const sector: DroneSector = DRONE_SECTORS.includes(body.sector as DroneSector) ? (body.sector as DroneSector) : "solaire";

  try {
    const done = await routeChatComplete("gemini-3.1-flash-lite", [
      { role: "system", content: dronePrompt(sector) },
      { role: "user", content: "Analyse cette image d'inspection et produis le rapport JSON demandé.", images: [image] },
    ] as ChatMessage[], { strong: false, signal: request.signal });

    const match = done.content.match(/\{[\s\S]*\}/);
    if (!match) return Response.json({ error: "Le modèle n'a pas renvoyé de rapport lisible — réessayez avec une image plus nette." }, { status: 502 });
    const report = JSON.parse(match[0]) as Record<string, unknown>;
    return Response.json({ report, model: done.model, sector });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Le service ne répond pas." }, { status: 502 });
  }
}
