import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { listExamRuns, runExam } from "@/router/chat-exams";
import { listQuality } from "@/router/chat-memory";

/* /api/chat-exams — les examens rejoués du chat et le journal de qualité.
   Réservé au propriétaire (admin) : c'est son tableau de bord d'amélioration,
   pas une fonction de visiteur. POST relance la batterie fixe (quelques
   appels modèles au plus), GET rend l'historique scoré + le journal. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!isAdmin(user)) return Response.json({ error: "Réservé au propriétaire du studio." }, { status: 403 });
  const [runs, quality] = await Promise.all([listExamRuns(12), listQuality(50)]);
  return Response.json({ runs, quality });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!isAdmin(user)) return Response.json({ error: "Réservé au propriétaire du studio." }, { status: 403 });
  const run = await runExam();
  return Response.json(run);
}
