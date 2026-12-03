import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { runSelfAudit } from "@/router/self-audit";

/* /api/self-audit — l'auto-audit proactif du chat, côté propriétaire :
   batterie déterministe (registres, aiguillages étalons, compteurs) relancée
   à la demande. Admin uniquement. Rien ne se corrige tout seul : chaque
   constat propose un correctif, le propriétaire décide. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user || !isAdmin(user)) return unauthorized();
  return Response.json({ audit: runSelfAudit() });
}
