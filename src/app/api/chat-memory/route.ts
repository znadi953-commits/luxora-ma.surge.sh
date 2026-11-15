import { unauthorized, userFromRequest } from "@/auth/current";
import { clearMemories, listMemories } from "@/router/chat-memory";

/* /api/chat-memory — la mémoire que le chat garde sur LE visiteur connecté.
   Chacun ne voit et n'efface que la sienne (user_id de la session, jamais
   un paramètre). C'est le pendant vérifiable des gestes du chat
   (« retiens que… », « qu'est-ce que tu retiens de moi ? », « oublie tout »). */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const memories = await listMemories(user.id);
  return Response.json({ memories: memories.map((m) => ({ text: m.text, since: m.created_at })) });
}

export async function DELETE(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const cleared = await clearMemories(user.id);
  return Response.json({ cleared });
}
