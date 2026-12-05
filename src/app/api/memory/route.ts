import { unauthorized, userFromRequest } from "@/auth/current";
import { loadConfig } from "@/router/config";
import { autoChain } from "@/router/engine";
import { addMemory, deleteMemory, listMemories } from "@/router/chat-memory";

/* /api/memory — la mémoire partagée du compte, lisible par la page Mémoires.
   Même table que les gestes du chat (chat_memories) : chaque modèle du router
   reçoit les mêmes souvenirs — c'est l'implémentation réelle de « one memory,
   every model ». Le visiteur ne voit et n'efface que les siens. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const memories = await listMemories(user.id);
  let models: string[] = [];
  try {
    models = autoChain(await loadConfig()).map((entry) => entry.model);
  } catch {
    /* la chaîne du router peut être vide hors config — la page affiche simplement 0 */
  }
  const cap = 20;
  const health = Math.round((Math.min(memories.length, cap) / cap) * 100);
  return Response.json({ memories, cap, health, models });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  let body: { text?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const text = (body.text ?? "").trim();
  if (text.length < 3) return Response.json({ error: "Écrivez au moins quelques mots." }, { status: 400 });
  const saved = await addMemory(user.id, text);
  return Response.json({ saved });
}

export async function DELETE(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const url = new URL(request.url);
  if (url.searchParams.get("all") === "1") {
    const { clearMemories } = await import("@/router/chat-memory");
    const cleared = await clearMemories(user.id);
    return Response.json({ cleared });
  }
  const id = Number(url.searchParams.get("id"));
  if (!Number.isFinite(id) || id <= 0) return Response.json({ error: "Id invalide." }, { status: 400 });
  const removed = await deleteMemory(user.id, id);
  return Response.json({ removed });
}
