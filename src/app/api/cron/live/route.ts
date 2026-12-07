import { isAdmin, userFromRequest } from "@/auth/current";
import { generateShow } from "@/live/show";

/* /api/cron/live — تولد حلقة جديدة يومياً (vercel.json: 06:00 UTC ≈ 07:00 Casablanca).
   الحارس: Bearer CRON_SECRET أو المالك بنفسه. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const bearer = request.headers.get("authorization") ?? "";
  const viaCron = Boolean(secret) && bearer === `Bearer ${secret}`;
  if (!viaCron) {
    const user = await userFromRequest(request);
    if (!user || !isAdmin(user)) return Response.json({ error: "Cron ou propriétaire uniquement." }, { status: 401 });
  }
  const show = await generateShow();
  return Response.json({ ok: true, id: show.id, topic: show.topic, durationSec: show.durationSec });
}
