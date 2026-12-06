/* وكيل Telegram ديال المالك (2026-11-23، طلب المالك) : يكتب المهمة من
 * Telegram — الوكيل يختار الأدوات المناسبة بوحدو (نفس محرك وكلاء الشات:
 * مخطط + متخصصون + أدوات)، ينفذ، ويرجع خلاصة قصيرة. أوامر صريحة للمهام
 * السريعة (/check /audit /sentinel /clients /statut)، وباقي النصوص مهام
 * حرة. دفاعي وقانوني: الفحوصات على ما يملكه المالك أو يصرح به فقط. */

import { listClients } from "@/security/sentinel-keys";
import { listSentinel } from "@/security/sentinel-store";
import { securityAudit, severityLine } from "@/security/audit";
import { analyzeRequest } from "@/security/sentinel";
import { SPECIALISTS_TOTAL } from "@/router/chat-agents48";
import { runAgentPipeline } from "@/router/chat-agent";
import { routeChatComplete } from "@/router/engine";

export async function sendTelegram(chatId: string, text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  // Telegram: ‏4096 حرفًا كحد أقصى لكل رسالة — كنقطعو بلا ما نفسدو المعنى.
  const chunks = text.slice(0, 12_000).match(/[\s\S]{1,3900}/g) ?? [text];
  for (const chunk of chunks) {
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: chunk }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch { /* Telegram injoignable — l'alerte suivante réessaiera */ }
  }
}

/** بعت صورة عادية برابط (الاستوديو كيولدها فالسلسلة المجانية وTelegram كيجيبها براسها). */
export async function sendTelegramPhoto(chatId: string, photoUrl: string, caption?: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, photo: photoUrl, ...(caption ? { caption: caption.slice(0, 900) } : {}) }),
      signal: AbortSignal.timeout(30_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** رسالة مع أزرار موافقة (inline keyboard) — لقرارات المالك. */
export async function sendTelegramKeyboard(
  chatId: string,
  text: string,
  buttons: { text: string; callback_data: string }[][],
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 3900),
        ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch { /* injoignable */ }
}

const MENU = `🤖 ZIN — وكيل Luxora في Telegram
اكتب ليا أي مهمة وسنختار الأدوات المناسبة ونرجع ليك الخلاصة.

أوامر سريعة:
• /audit <url> — فحص أمني لموقعك (هيدرز، TLS، ملفات مكشوفة…)
• /check <هدف> — فحص SENTINEL فوري (حكم + بصمة أداة)
• /sentinel — آخر الهجمات المكتشفة على موقعك
• /clients — عملاء خدمة SENTINEL واستعمالهم
• /image <وصف> — صورة من المكتبة المجانية ديال الاستوديو (جرب: /image مقهى تقليدي فمراكش)
• /statut — حالة الاستوديو
• /rapport — تقرير الاكتشافات (شنو تعلم + شنو مقترح + أزرار موافقة)
• /leads — آخر leads ديال الموقع (التصنيف والوضعية)

🎤 صوت: سجل ليا أي رسالة صوتية — كنحولها لنص (دارجة/عربية/فرنسية/إنجليزية) وكننفذها بحال النص.
🖼 صورة: صيفط ليا أي صورة (مع سؤال في الـ caption) — كنحللها بالرؤية ونرجع ليك الجواب.
أو اكتب المهمة حرة، مثل: «فحص ليا هاد الموقع example.com وقول ليا شنو نصلح أولًا» / «لخص ليا…» / «قلب ليا على…».`;

function checkTarget(target: string): string {
  let pathname = target.trim();
  let search = "";
  let host = "";
  try {
    if (/^https?:\/\//i.test(pathname)) { const u = new URL(pathname); host = u.host; pathname = u.pathname; search = u.search; }
    else if (pathname.includes("?")) { const [p, q] = pathname.split("?"); pathname = p.startsWith("/") ? p : `/${p}`; search = `?${q}`; }
    else if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  } catch { /* نحلل الخام */ }
  const threats = analyzeRequest({ method: "GET", pathname, search, userAgent: "" });
  if (!threats.length) return `🟢 SENTINEL${host ? ` (${host})` : ""}: حتى تهديد في « ${target} » — allow.`;
  const lines = threats.map((t) => `• ${t.kind} (${t.severity}) — ${t.detail}`);
  return `🛡️ SENTINEL على « ${target} »:\n${lines.join("\n")}\nالحكم: ${threats.some((t) => t.severity === "high") ? "⛔ block" : "🐌 tarpit"}`;
}

export async function handleTelegramTask(rawText: string, opts: { origin?: string; chatId?: string } = {}): Promise<string> {
  const text = rawText.trim();
  if (!text) return MENU;
  const lower = text.toLowerCase();

  if (/^\/(start|aide|help|menu)\b/.test(lower) || text === "مساعدة") return MENU;

  /* /image <وصف> — صورة من السلسلة المجانية ديال الاستوديو (FLUX/Pollinations/…) بلا توكنز ديالك. */
  const imageMatch = /^\/(?:image|photo|صورة)\s+([\s\S]+)/i.exec(text);
  if (imageMatch) {
    const prompt = imageMatch[1].trim().slice(0, 900);
    if (!prompt) return "الاستعمال: /image <وصف ديال الصورة> — مثلاً: /image مقهى تقليدي فمراكش، ضوء الغروب";
    try {
      const [{ pictureWithFallbacks }, { freeDimensions, freeHdDimensions }, { storeFreeMedia }] = await Promise.all([
        import("@/generation/free/image-chain"),
        import("@/generation/catalog/free"),
        import("@/generation/free/results"),
      ]);
      const picture = await pictureWithFallbacks({ prompt, keyless: freeDimensions("1:1"), hd: freeHdDimensions("1:1") });
      const name = `tg_${Date.now().toString(36)}.${picture.ext ?? "png"}`;
      const stored = await storeFreeMedia(name, picture.bytes, picture.contentType ?? "image/png", prompt);
      const absolute = /^https?:\/\//i.test(stored) ? stored : new URL(stored, opts.origin ?? "https://luxora-studio-blush.vercel.app").toString();
      const sent = opts.chatId ? await sendTelegramPhoto(opts.chatId, absolute, `🎨 ${prompt.slice(0, 120)}`) : false;
      return sent ? `🎨 تصايب الصورة (${picture.provider}).` : `🎨 الصورة هنا: ${absolute}`;
    } catch (error) {
      return `⚠️ الصورة ما طلعتش: ${error instanceof Error ? error.message.slice(0, 200) : "فشل غير متوقع"} — عاود بوصف آخر.`;
    }
  }

  if (/^\/statut\b/.test(lower) || lower === "الحالة") {
    const s = await listSentinel(5).catch(() => ({ events: [], blocks: [] }));
    return `📊 حالة Luxora Studio:\n• المتخصصون: ${SPECIALISTS_TOTAL}\n• هجمات SENTINEL الأخيرة في الذاكرة/DB: ${s.events.length} معروضة\n• IP محظورة دابا: ${s.blocks.length}\nالموقع والخدمات خدامين. /sentinel للتفاصيل.`;
  }

  if (/^\/sentinel\b/.test(lower)) {
    const s = await listSentinel(8).catch(() => ({ events: [], blocks: [] }));
    if (!s.events.length) return "🛡️ SENTINEL: حتى هجوم مسجل مؤخرًا. الهدوء مزيان.";
    const lines = s.events.map((e) => `• ${e.created_at.slice(0, 16).replace("T", " ")} — ${e.kind} (${e.severity}) من ${e.ip || "؟"} على ${e.path}${e.blocked ? " ⛔" : ""}`);
    return `🛡️ آخر هجمات SENTINEL:\n${lines.join("\n")}${s.blocks.length ? `\n⛔ محظورون دابا: ${s.blocks.map((b) => b.ip).join(", ")}` : ""}`;
  }

  if (/^\/clients\b/.test(lower)) {
    const clients = await listClients().catch(() => []);
    if (!clients.length) return "👥 حتى عميل SENTINEL مسجل باقي. التسجيل من موقع zinjan.";
    const lines = clients.slice(0, 10).map((c) => `• ${c.name} (${c.site}) — ${c.plan} · ${c.month_used} فحص هاد الشهر · ${c.active ? "🟢" : "🔴 موقوف"}`);
    return `👥 عملاء SENTINEL (${clients.length}):\n${lines.join("\n")}`;
  }

  const checkMatch = text.match(/^\/check\s+(.+)$/i) ?? text.match(/^(?:فحص سريع|check)\s+(.+)$/i);
  if (checkMatch) return checkTarget(checkMatch[1]);

  const urlInText = text.match(/https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+(?:com|net|org|io|ma|dev|app|site|online|store|tech)\b[^\s]*/i)?.[0];
  const auditMatch = text.match(/^\/audit\s+(.+)$/i);
  const wantsAudit = Boolean(auditMatch) || (Boolean(urlInText) && /(audit|فحص أمني|افحص|فحص|security|sécurité|ثغرات|vuln)/i.test(text));
  if (wantsAudit) {
    const target = (auditMatch?.[1] ?? urlInText ?? "").trim();
    if (!target) return "الاستعمال: /audit https://example.com — خاص يكون موقعك أو عندك إذن مولاه.";
    const audit = await securityAudit({ url: target });
    if ("ok" in audit && audit.ok === false) return `⚠️ ما قدرتش نفحص ${target}: ${audit.error}`;
    const a = audit as Extract<typeof audit, { ok: true }>;
    const top = a.findings.slice(0, 6).map((f) => `• [${f.severity}] ${f.title} — ${f.fix}`);
    return `🔍 فحص أمني ${a.url}\n${severityLine(a)}\n${top.length ? `أول الإصلاحات:\n${top.join("\n")}` : "حتى نتيجة خطيرة في الفحوصات المجراة."}\n(فحص خارجي فقط — ماشي اختبار اختراق.)`;
  }

  /* مهمة حرة : المحرك يخطط ويختار الأدوات والمتخصصين بوحدو. */
  const run = await runAgentPipeline(text, undefined, () => {});
  const agentsLine = run.agents.length ? `الأدوات/المتخصصون المستعملون: ${run.agents.map((a) => a.name).join("، ")}` : "";
  const planLine = run.plan.length ? `الخطة: ${run.plan.map((s) => s.label).join(" ← ")}` : "";
  const completion = await routeChatComplete("auto", [
    { role: "system", content: "أنت ZIN، وكيل Luxora. عندك نتائج أدوات منفذة فعلًا على مهمة المالك. لخص بالدارجة المغربية (حروف لاتينية) في جواب قصير ومباشر: شنو تلقى، وشنو الخطوة الجاية إلا كاينة. بلا اختراع أرقام، بلا مقدمات. تحت 1200 حرف." },
    { role: "user", content: `المهمة: ${text}\n\nنتائج التنفيذ:\n${run.ground.slice(0, 9000)}` },
  ]).catch(() => null);
  const body = completion?.content?.trim() || run.toolText.slice(0, 3000) || "سالينا ولكن حتى نتيجة ما رجعات — عاود بصياغة أخرى.";
  return `${planLine ? `🧭 ${planLine}\n` : ""}${agentsLine ? `🤝 ${agentsLine}\n` : ""}\n${body}`.slice(0, 3900);
}
