import { runLangGraphSelfHeal } from "@/hyperstack/langgraph-engine";

/* /api/hyperstack/langgraph — Exécution du graphe cyclique d'auto-correction (Code → Test VM → Self-Heal). */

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
    return Response.json({ error: "Limite atteinte (25 exécutions / heure)." }, { status: 429 });
  }

  let body: {
    task?: unknown;
    brokenCode?: unknown;
    language?: unknown;
    maxCycles?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }

  const task = String(body.task ?? "").trim();
  if (!task) {
    return Response.json({ error: "Décrivez la tâche (`task`)." }, { status: 400 });
  }

  const brokenCode = typeof body.brokenCode === "string" ? body.brokenCode : undefined;
  const language = body.language === "html" ? "html" : "javascript";
  const maxCycles = typeof body.maxCycles === "number" ? body.maxCycles : 3;

  try {
    const out = await runLangGraphSelfHeal({
      task,
      brokenCode,
      language,
      maxCycles,
      signal: request.signal,
    });
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Erreur LangGraph" },
      { status: 500 }
    );
  }
}
