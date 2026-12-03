import { isAdmin, userFromRequest } from "@/auth/current";
import { sendWeeklyReport } from "@/telegram/report";

/* /api/cron/rapport — التقرير الأسبوعي للاكتشافات إلى Telegram المالك
 * (vercel.json : الاثنين 07:00، من بعد Cron الامتحانات 06:00 اللي كيولد
 * البطاقات). الحارس : Bearer CRON_SECRET، أو المالك بنفسه. التقرير
 * كيلخص فقط — التطبيق كيبقى بضغطة المالك على الأزرار. */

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
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!chatId) return Response.json({ error: "TELEGRAM_CHAT_ID non configuré." }, { status: 503 });
  const result = await sendWeeklyReport(chatId);
  return Response.json({ ok: true, ...result });
}
