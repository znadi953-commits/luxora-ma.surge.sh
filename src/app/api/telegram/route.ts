import { unauthorized, userFromRequest } from "@/auth/current";
import { notifyTelegram } from "@/router/telegram";

/* /api/telegram — tester l'alerte sortante vers le Telegram du propriétaire. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { text?: string };
  const result = await notifyTelegram(body.text ?? "🔔 Alerte de test — Luxora Studio");
  return Response.json(result);
}
