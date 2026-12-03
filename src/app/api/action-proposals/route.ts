import { unauthorized, userFromRequest } from "@/auth/current";
import { decideProposal, listProposals } from "@/router/action-proposals";

/* /api/action-proposals — les actions externes graduées du visiteur :
   relire ses propositions numérotées et décider (approuver/rejeter).
   Décider ne déclenche aucune exécution automatique : le statut change,
   l'exécution reste un geste humain ou un outil validé du studio. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  return Response.json({ proposals: await listProposals(user.id) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { id?: number; decision?: string };
  if (typeof body.id !== "number" || (body.decision !== "approuvée" && body.decision !== "rejetée")) {
    return Response.json({ error: "id numérique et décision (approuvée|rejetée) requis" }, { status: 400 });
  }
  const ok = await decideProposal(user.id, body.id, body.decision);
  return Response.json({ ok, proposals: await listProposals(user.id) });
}
