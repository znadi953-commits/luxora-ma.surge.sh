import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { generateRevisionCards, listRevisionCards, setRevisionStatus } from "@/router/chat-revisions";

/* /api/chat-revisions — pilier N4 n°2, côté propriétaire : générer les
   fiches depuis le journal, les appliquer (elles deviennent des leçons du
   chat) ou les rejeter. Admin uniquement. */

export const dynamic = "force-dynamic";

async function admin(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return null;
  return isAdmin(user) ? user : null;
}

export async function GET(request: Request) {
  if (!(await admin(request))) return unauthorized();
  return Response.json({ revisions: await listRevisionCards() });
}

export async function POST(request: Request) {
  if (!(await admin(request))) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { action?: string; id?: number };
  if (body.action === "generate") return Response.json({ revisions: await generateRevisionCards() });
  if ((body.action === "apply" || body.action === "reject") && typeof body.id === "number") {
    const ok = await setRevisionStatus(body.id, body.action === "apply" ? "appliquée" : "rejetée");
    return Response.json({ ok, revisions: await listRevisionCards() });
  }
  return Response.json({ error: "action inconnue" }, { status: 400 });
}
