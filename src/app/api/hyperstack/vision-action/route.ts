import { runVisionToAction } from "@/hyperstack/vision-action";

/* /api/hyperstack/vision-action — Grounding visuel VLM + génération Playwright & PyAutoGUI. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 25;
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

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  if (!allow(ip)) {
    return Response.json({ error: "Limite atteinte (25 analyses / heure)." }, { status: 429 });
  }

  let body: { goal?: unknown; targetUrl?: unknown; imageDataUrl?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }

  const goal = String(body.goal ?? "").trim();
  if (!goal) {
    return Response.json({ error: "Indiquez l'action souhaitée (`goal`)." }, { status: 400 });
  }

  const targetUrl = typeof body.targetUrl === "string" ? body.targetUrl : undefined;
  const imageDataUrl =
    typeof body.imageDataUrl === "string" && body.imageDataUrl.length < 6_000_000
      ? body.imageDataUrl
      : undefined;

  try {
    const out = await runVisionToAction({
      goal,
      targetUrl,
      imageDataUrl,
      signal: request.signal,
    });
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Erreur Vision-to-Action" },
      { status: 500 }
    );
  }
}
