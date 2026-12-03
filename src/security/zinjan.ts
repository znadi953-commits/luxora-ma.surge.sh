/* ZINJAN — الباب السري ديال المالك في الشات (2026-11-23، طلب المالك حرفيًا).
 *
 * البروتوكول : العميل/المالك كيكتب « /JAN » ← الشات كيسول « شكون معايا؟ »
 * ← الجواب « ZINJAN » كيفتح الصلاحية في هاد المحادثة : أوامر SENTINEL
 * الدفاعية + كاطالوگ Kali Linux الكامل، اللي ما كيبانوش حتى لعميل عادي
 * (الصفحات تخبات من الموقع الرئيسي، والخدمة تعيش في موقع zinjan المستقل).
 *
 * ملاحظة أمنية صريحة : هادي كلمة سر مشتركة ضد الفضوليين، ماشي مصادقة
 * قوية — الحماية الحقيقية ديال اللوحات كتبقى حساب الـ admin. شكون عرف
 * الكلمة يقدر يشوف الكاطالوگ والأدوات الدفاعية، لا بيانات عملاء ولا مفاتيح.
 * الأوامر : ‎/sentinel ‎/kali ‎/check <هدف> ‎/lock */

import { CATEGORIES } from "@/linux/catalog";
import { analyzeRequest } from "./sentinel";
import { TOOL_SIGNATURES } from "./tool-signatures";

export const ZINJAN_CHALLENGE = "شكون معايا؟";
const UNLOCK_MARKER = "صلاحية ZINJAN مفعّلة";

type Turn = { role: string; content: string };

const norm = (s: string) => s.trim().replace(/\s+/g, " ");

export function isZinjanUnlocked(turns: Turn[]): boolean {
  return turns.some((t) => t.role === "assistant" && t.content.includes(UNLOCK_MARKER));
}

function checkReply(arg: string): string {
  const target = arg.trim();
  if (!target) return "الاستعمال: `/check /product?id=1 UNION SELECT …` أو `/check https://example.com/wp-login.php` — كنحلل الهدف ونقول ليك الحكم وبصمة الأداة إلا كانت.";
  let pathname = target;
  let search = "";
  try {
    if (/^https?:\/\//i.test(target)) {
      const u = new URL(target);
      pathname = u.pathname; search = u.search;
    } else if (target.includes("?")) {
      const [p, q] = target.split("?");
      pathname = p.startsWith("/") ? p : `/${p}`; search = `?${q}`;
    } else if (!target.startsWith("/")) pathname = `/${target}`;
  } catch { /* نحلل الخام */ }
  const threats = analyzeRequest({ method: "GET", pathname, search, userAgent: "" });
  if (threats.length === 0) return `🟢 SENTINEL: حتى تهديد ما تبان في « ${target} » — داز (allow).`;
  const lines = threats.map((t) => `• ${t.kind} (${t.severity}, +${t.score}) — ${t.detail}`);
  const action = threats.some((t) => t.severity === "high") ? "⛔ block" : "🐌 tarpit";
  return `🛡️ SENTINEL على « ${target} »:\n${lines.join("\n")}\nالحكم: ${action}.`;
}

function kaliReply(): string {
  const total = CATEGORIES.reduce((a, c) => a + c.repos.length, 0);
  const lines = CATEGORIES.map((c) => `• **${c.label}** — \`${c.meta}\` (${c.repos.length} أدوات)`);
  return `🐉 Kali Linux — الكاطالوگ الكامل (${CATEGORIES.length} فئات، ${total} أداة موثقة):\n${lines.join("\n")}\n\nالقاعدة الذهبية: كل أداة قانونية على جهازك، وممنوعة على أجهزة الناس بلا إذن كتابي. التفاصيل والتثبيت في موقع zinjan.`;
}

function sentinelReply(): string {
  return `🛡️ SENTINEL — الوكيل الدفاعي (${TOOL_SIGNATURES.length} بصمة أداة معروفة):\n• \`/check <هدف>\` — فحص فوري: حكم allow/tarpit/block/decoy + سمية الأداة\n• \`/kali\` — كاطالوگ Kali Linux الكامل\n• \`/lock\` — سكّر الصلاحية\n• اللوحات والمفاتيح تعيش في موقع zinjan المستقل (ما بقاتش في الموقع الرئيسي).\nالأدوات المعروفة: ${TOOL_SIGNATURES.slice(0, 10).map((t) => t.tool).join(", ")}…`;
}

/** خطوة بروتوكول ZINJAN : كيرجع جوابًا جاهزًا أو null (خليه للشات العادي). */
export function zinjanStep(turns: Turn[]): string | null {
  const lastUserIdx = turns.map((t) => t.role).lastIndexOf("user");
  if (lastUserIdx < 0) return null;
  const last = norm(String(turns[lastUserIdx].content ?? ""));

  if (/^\/?JAN$/i.test(last)) return ZINJAN_CHALLENGE;

  const prevAssistant = [...turns.slice(0, lastUserIdx)].reverse().find((t) => t.role === "assistant");
  if (prevAssistant && norm(prevAssistant.content) === ZINJAN_CHALLENGE) {
    if (/^ZINJAN$/i.test(last)) {
      return `🔓 ${UNLOCK_MARKER}. مرحبا بيك.\nالأوامر ديالك:\n• \`/sentinel\` — حالة الوكيل الدفاعي وأدواته\n• \`/kali\` — كاطالوگ Kali Linux الكامل\n• \`/check <هدف>\` — فحص دفاعي فوري\n• \`/lock\` — سكّر الصلاحية\nشنو بغيتي نخدم ليك؟`;
    }
    return "❌ ماشي هو الجواب. الصلاحية ما تفتحاتش.";
  }

  if (isZinjanUnlocked(turns)) {
    if (/^\/?lock$/i.test(last)) return "🔒 تسكّرات الصلاحية. /JAN ترجّعها.";
    if (/^\/?sentinel\b/i.test(last)) return sentinelReply();
    if (/^\/?kali\b/i.test(last)) return kaliReply();
    if (/^\/?check\b/i.test(last)) return checkReply(last.replace(/^\/?check\b/i, ""));
  }
  return null;
}
