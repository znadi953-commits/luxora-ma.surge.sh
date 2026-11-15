import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { PHONE_GUARD_PROMPT } from "@/phone-guard/prompt";

/* Phone Guard — l'agent sécurité téléphone, en direct.
   Un seul appel modèle par message (routeChatComplete, le routeur du studio), pas d'outil,
   pas de compte demandé : la page est l'échantillon. La route se limite elle-même
   (30 messages par heure et par adresse) et ne stocke rien — la conversation vit dans le navigateur. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 30; // messages per hour per address
const WINDOW = 3_600_000;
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
  if (!allow(address)) {
    return Response.json({ error: "Trop de messages pour le moment — réessayez dans un moment, ou prenez rendez-vous avec un technicien." }, { status: 429 });
  }

  let body: { messages?: unknown };
  try {
    body = (await request.json()) as { messages?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const raw = Array.isArray(body.messages) ? body.messages : [];
  const turns: ChatMessage[] = raw
    .filter((item): item is { role: string; content: string } => Boolean(item) && typeof item === "object")
    .map((item): ChatMessage => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.content ?? "").slice(0, 4_000),
    }))
    .filter((item) => item.content.trim())
    .slice(-10);
  if (!turns.some((t) => t.role === "user")) {
    return Response.json({ error: "Écrivez d'abord votre problème." }, { status: 400 });
  }

  const started = Date.now();
  try {
    const done = await routeChatComplete("gemini-3.1-flash-lite", [{ role: "system", content: PHONE_GUARD_PROMPT }, ...turns], {
      strong: false,
      signal: request.signal,
    });
    const text = done.content.trim();
    if (!text) return Response.json({ error: "Réponse vide — réessayez." }, { status: 502 });
    return Response.json({ text, model: done.model, ms: Date.now() - started });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Le service ne répond pas." }, { status: 502 });
  }
}
