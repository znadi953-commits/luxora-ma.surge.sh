import { handleTelegramTask, sendTelegram } from "@/telegram/bot";
import { sendWeeklyReport } from "@/telegram/report";
import { listRevisionCards, setRevisionStatus } from "@/router/chat-revisions";
import { leadsSummaryText, setLeadStatus } from "@/leads/inbound";

/* /api/telegram/webhook — باب وكيل Telegram (2026-11-23) : المالك يكتب
 * المهمة من Telegram، الوكيل ينفذ ويرجع الخلاصة. الحماية بطبقتين :
 *  1) x-telegram-bot-api-secret-token == TELEGRAM_WEBHOOK_SECRET
 *     (إلا كان مهيأً — Telegram كيبعثو مع كل تحديث) ؛
 *  2) chat_id == TELEGRAM_CHAT_ID : غير محادثة المالك كتجاوب، الباقي
 *     كيتجاهل بصمت (200 بلا معلومة).
 * منع التكرار : update_id محفوظ في الذاكرة (Telegram كيعاود المحاولة). */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const seen = new Set<number>();

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (secret && request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return Response.json({ ok: false }, { status: 403 });
  }
  const update = (await request.json().catch(() => null)) as
    | { update_id?: number; message?: { text?: string; chat?: { id?: number | string } } }
    | null;
  if (!update) return Response.json({ ok: true });

  if (typeof update.update_id === "number") {
    if (seen.has(update.update_id)) return Response.json({ ok: true });
    seen.add(update.update_id);
    if (seen.size > 500) { const first = seen.values().next().value; if (first !== undefined) seen.delete(first); }
  }

  const ownerChat = process.env.TELEGRAM_CHAT_ID?.trim();

  /* أزرار الموافقة ديال التقرير الأسبوعي : قرار المالك على الدروس. */
  const cb = (update as { callback_query?: { id?: string; data?: string; message?: { chat?: { id?: number | string } } } }).callback_query;
  if (cb?.data) {
    const cbChat = cb.message?.chat?.id !== undefined ? String(cb.message.chat.id) : "";
    if (ownerChat && cbChat !== ownerChat) return Response.json({ ok: true });
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const answer = async (msg: string) => {
      if (!token || !cb.id) return;
      await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callback_query_id: cb.id, text: msg }),
      }).catch(() => null);
    };
    if (cb.data === "apply_all") {
      const cards = (await listRevisionCards(30)).filter((c) => c.status === "proposée");
      let n = 0;
      for (const c of cards) if (await setRevisionStatus(c.id, "appliquée")) n++;
      await answer(`✅ تطبقو ${n} دروس`);
      await sendTelegram(cbChat, `✅ صافي — تطبقو ${n} دروس ولّاو قانون عند الوكلاء من دابا.`);
    } else {
      const lm = cb.data.match(/^(leadqual|leadcall|leadskip):(\d+)$/);
      if (lm) {
        const status = lm[1] === "leadqual" ? "qualifié" : lm[1] === "leadcall" ? "à appeler" : "ignoré";
        const ok = await setLeadStatus(Number(lm[2]), status);
        await answer(ok ? `📥 lead #${lm[2]} → ${status}` : "⚠️ ما تلقاش");
        if (ok) await sendTelegram(cbChat, `📥 صافي — الـ lead #${lm[2]} ولا « ${status} » في الـ CRM.`);
      }
      const m = cb.data.match(/^(apply|reject):(\d+)$/);
      if (m) {
        const ok = await setRevisionStatus(Number(m[2]), m[1] === "apply" ? "appliquée" : "rejetée");
        await answer(ok ? (m[1] === "apply" ? "✅ تطبق الدرس" : "❌ ترمى الدرس") : "⚠️ ما تلقاش");
        if (ok) await sendTelegram(cbChat, m[1] === "apply" ? `✅ الدرس #${m[2]} تطبق — الوكلاء غادي يخدمو بيه من دابا.` : `❌ الدرس #${m[2]} ترمى — ما غاديش يتستعمل.`);
      }
    }
    return Response.json({ ok: true });
  }

  const chatId = update.message?.chat?.id !== undefined ? String(update.message.chat.id) : "";
  const text = update.message?.text?.trim() ?? "";
  if (!chatId || !text) return Response.json({ ok: true });
  if (ownerChat && chatId !== ownerChat) return Response.json({ ok: true }); // ماشي المالك — تجاهل صامت

  /* التقرير الأسبوعي عند الطلب — مع أزرار، بلا رسالة « كنخدم » قبلو. */
  if (/^\/rapport\b/.test(text.toLowerCase())) {
    await sendWeeklyReport(chatId);
    return Response.json({ ok: true });
  }

  /* آخر leads ديال الموقع — الـ CRM خفيف ديال المالك. */
  if (/^\/leads\b/.test(text.toLowerCase())) {
    await sendTelegram(chatId, await leadsSummaryText());
    return Response.json({ ok: true });
  }

  await sendTelegram(chatId, "⏳ وصلاتني المهمة — كنختار الأدوات وكنخدم…");
  try {
    const reply = await handleTelegramTask(text);
    await sendTelegram(chatId, reply);
  } catch {
    await sendTelegram(chatId, "⚠️ وقع مشكل في التنفيذ — عاود المحاولة، وإلا استمر قولي « /statut » باش نتأكد من الحالة.");
  }
  return Response.json({ ok: true });
}
