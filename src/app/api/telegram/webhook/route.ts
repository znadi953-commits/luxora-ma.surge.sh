import { handleTelegramTask, sendTelegram } from "@/telegram/bot";
import { analyzePhoto, telegramFileBytes, transcribeVoice } from "@/telegram/richmedia";
import { sendWeeklyReport } from "@/telegram/report";
import { listRevisionCards, setRevisionStatus } from "@/router/chat-revisions";
import { leadsSummaryText, setLeadStatus } from "@/leads/inbound";

/* /api/telegram/webhook — باب وكيل Telegram (2026-11-23) : المالك يكتب
 * المهمة من Telegram، الوكيل ينفذ ويرجع الخلاصة. الحماية بطبقتين :
 *  1) x-telegram-bot-api-secret-token == TELEGRAM_WEBHOOK_SECRET
 *     (إلا كان مهيأً — Telegram كيبعثو مع كل تحديث) ؛
 *  2) chat_id == TELEGRAM_CHAT_ID : غير محادثة المالك كتجاوب، الباقي
 *     كيتجاهل بصمت (200 بلا معلومة).
 * منع التكرار : update_id محفوظ في الذاكرة (Telegram كيعاود المحاولة).
 * الغنى 2026-12-06 (openclaw-parity): أصوات ← transcription بالدارجة/العربية/FR/EN،
 * صور ← vision، و/image ← سلسلة الصور المجانية ديال الاستوديو. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const seen = new Set<number>();

type TgMessage = {
  text?: string;
  caption?: string;
  chat?: { id?: number | string };
  voice?: { file_id?: string; mime_type?: string; duration?: number };
  photo?: { file_id?: string; width?: number; height?: number }[];
};

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (secret && request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return Response.json({ ok: false }, { status: 403 });
  }
  const update = (await request.json().catch(() => null)) as
    | { update_id?: number; message?: TgMessage }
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

  const message = update.message;
  const chatId = message?.chat?.id !== undefined ? String(message.chat.id) : "";
  if (!chatId || !message) return Response.json({ ok: true });
  /* الحاجز ديال المالك قبل أي تحميل وسائط — ما خصرناش GPU/api quota على أغلفة ماشي المالك */
  if (ownerChat && chatId !== ownerChat) return Response.json({ ok: true });

  const origin = new URL(request.url).origin;
  const text = message.text?.trim() ?? message.caption?.trim() ?? "";

  /* 🎤 رسالة صوتية → نص → نفس خط الأنابيب. */
  if (message.voice?.file_id) {
    await sendTelegram(chatId, "🎤 وصلتني الرسالة — كانحولها لنص…");
    const file = await telegramFileBytes(message.voice.file_id);
    const transcript = file ? await transcribeVoice(file.bytes, file.mime) : null;
    if (!transcript) {
      await sendTelegram(chatId, "⚠️ ما فهمتش المقطع — عاود أو كتب ليا الطلب نص.");
      return Response.json({ ok: true });
    }
    await sendTelegram(chatId, `🎤 سمعت: «${transcript.slice(0, 200)}»`);
    const reply = await handleTelegramTask(transcript, { origin, chatId });
    await sendTelegram(chatId, reply);
    return Response.json({ ok: true });
  }

  /* 🖼 صورة → تحليل بالرؤية. الـ caption هو السؤال (إن وجد). */
  if (Array.isArray(message.photo) && message.photo.length > 0) {
    const largest = message.photo[message.photo.length - 1];
    if (largest?.file_id) {
      const file = await telegramFileBytes(largest.file_id);
      if (!file) {
        await sendTelegram(chatId, "⚠️ ما قدرتش نجيب الصورة — عاود حاول.");
        return Response.json({ ok: true });
      }
      const question = text || "شنو هاد الصورة؟ وصفها وحللها باختصار.";
      await sendTelegram(chatId, "🖼 كنشوف الصورة…");
      try {
        const analysis = await analyzePhoto(file.bytes, file.mime, question);
        await sendTelegram(chatId, analysis || "ما فهمتش الصورة — عاود بسؤال محدد.");
      } catch {
        await sendTelegram(chatId, "⚠️ الرؤية فشلت هاد المرة — عاود حاول ولا كتب ليا السؤال.");
      }
      return Response.json({ ok: true });
    }
  }

  if (!text) return Response.json({ ok: true });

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
    const reply = await handleTelegramTask(text, { origin, chatId });
    await sendTelegram(chatId, reply);
  } catch {
    await sendTelegram(chatId, "⚠️ وقع مشكل في التنفيذ — عاود المحاولة، وإلا استمر قولي « /statut » باش نتأكد من الحالة.");
  }
  return Response.json({ ok: true });
}
