/* A bridge between the words a person types in Arabic (or Darija) and the words this code is
 * written in.
 *
 * The library is 170 documents and almost all of them speak English: `build_website`, "security
 * audit", "dashboard". A Moroccan who types «كيف أبني موقع لمطعم» is asking for exactly the document
 * called `build_website`, and a lexical index will never find it, because no shared token exists.
 *
 * There is no translation model in the free stack that is fast enough to run inside a request, and a
 * wrong translation is worse than none. So this is a curated table: the 200 words people actually use
 * when they ask this studio for work, mapped to the words the corpus uses. It is boring, it is honest,
 * and it is testable — every line here can be checked against a query.
 *
 * Arabic is written in one folded spelling (see foldToken): no hamza forms, ة → ه, ى → ي. The article
 * prefixes (ال، ل، ب، ف، و) are stripped before the lookup, so «للمطعم», «المطعم» and «مطعم» all land
 * on the same row.
 */

export const AR_GLOSSARY: Record<string, string[]> = {
  /* ── asking for something ─────────────────────────────────────────────── */
  "ابني": ["build", "website"],
  "بناء": ["build", "website", "create"],
  "صاوب": ["build", "create", "make"],
  "دير": ["make", "build", "do"],
  "انشئ": ["create", "generate"],
  "ولد": ["generate"],
  "كتب": ["write"],
  "اكتب": ["write"],
  "صمم": ["design"],
  "تصميم": ["design"],
  "حلل": ["analyze", "audit"],
  "منافس": ["competitor", "competition"],
  "منافسين": ["competitors", "competition"],
  "سوق": ["market", "marketing"],
  "تسويق": ["marketing", "campaign", "ads"],
  "حمله": ["campaign"],
  "خطه": ["plan", "planning"],
  "خطة": ["plan", "planning"],
  "شحال": ["price", "how much"],
  "تمن": ["price"],
  "نبيع": ["sell", "price"],
  "بيع": ["sell", "price"],
  "خدمه": ["service"],
  "تست": ["test", "qa"],
  "اختبار": ["test", "qa"],
  /* T128: the words of "is that number real?" — a question this studio now has a method for */
  "تاكد": ["verify", "check", "claims"],
  "تأكد": ["verify", "check", "claims"],
  "رقم": ["number", "price", "claims"],
  "ارقام": ["numbers", "claims", "figures"],
  "أرقام": ["numbers", "claims", "figures"],
  "صحيح": ["correct", "verify"],
  "خطا فالجواب": ["hallucination", "claims", "verify"],
  "كذوب": ["hallucination", "claims"],
  "افحص": ["audit", "check"],
  "دقق": ["audit"],
  "اصلح": ["fix"],
  "طور": ["improve"],
  "حسن": ["improve", "seo"],
  "ابحث": ["search", "research"],
  "لخص": ["summary", "summarize"],
  "اشرح": ["explain"],
  "ترجم": ["translate", "convert"],

  /* ── the things the studio makes ──────────────────────────────────────── */
  "موقع": ["site", "website"],
  "صفحه": ["page"],
  "ويب": ["web", "website"],
  "تطبيق": ["app"],
  "لوحه": ["dashboard"],
  "لوحة": ["dashboard"],
  "متجر": ["shop", "site", "ecommerce"],
  "مطعم": ["restaurant", "business", "site"],
  "مقهى": ["cafe", "business", "leads"],
  "شركه": ["company", "business"],
  "زبون": ["client", "leads", "crm"],
  "زبناء": ["clients", "leads"],
  "صوره": ["image", "picture"],
  "صور": ["images", "pictures"],
  "فيديو": ["video", "clip"],
  "مونتاج": ["montage", "video", "edit"],
  "صوت": ["voice", "audio", "speech"],
  "نطق": ["voice", "speech"],
  "قراءه": ["read", "voice"],
  "موسيقى": ["music", "audio"],
  "رسم": ["paint", "image", "draw"],
  "شعار": ["logo", "design"],
  /* T126 probe: «صاوب ليا لوغو» and «دير لي شعار» are the same request in two spellings, and the
     Latin spelling is the one Moroccans type most */
  "لوغو": ["logo", "brand"],
  "لوگو": ["logo"],
  "علامه": ["brand", "logo"],
  "براند": ["brand", "logo"],
  "هويه": ["brand", "identity"],
  "محتوى": ["content", "copy"],
  "مقال": ["article", "write"],
  "سيره": ["cv", "resume"],
  "درس": ["lesson", "class", "teach"],
  "دروس": ["lessons", "class"],
  "كورس": ["course", "class", "lesson"],
  "تعلم": ["learn", "teach", "study"],
  "بحث": ["research", "paper", "find"],
  "ورقه": ["paper", "document"],
  "تقرير": ["report"],
  "بيانات": ["data", "database", "backend"],
  "قاعده": ["database"],
  "جدول": ["table", "spreadsheet", "excel"],
  "اكسل": ["excel", "spreadsheet"],
  "كود": ["code", "programming"],
  "برمجه": ["programming", "code"],
  "مشكل": ["bug", "fix", "debug"],
  "خطا": ["error", "bug", "debug"],

  /* ── growth and money ─────────────────────────────────────────────────── */
  "سيو": ["seo", "search"],
  "اشهار": ["ad", "marketing"],
  "اعلان": ["ad", "ads"],
  "انستغرام": ["instagram", "social"],
  "فيسبوك": ["facebook", "social"],
  "واتساب": ["whatsapp", "message"],
  "منشور": ["post", "instagram"],
  "منشورات": ["posts", "instagram"],
  "هوك": ["hook", "ads"],
  "ربح": ["profit", "pricing"],
  "ثمن": ["price", "pricing"],
  "اسعار": ["pricing", "price"],
  "فلوس": ["money", "pricing", "payment"],
  "فاتوره": ["invoice", "billing"],
  "زبون محتمل": ["leads", "prospect"],
  "هاتف": ["phone", "leads"],
  "نمره": ["phone", "number", "leads"],

  /* ── security and the machine ─────────────────────────────────────────── */
  "امن": ["security"],
  "امان": ["security"],
  "حمايه": ["security", "protect"],
  "اختراق": ["security", "penetration", "exploit"],
  "ثغره": ["vulnerability", "security"],
  "كلمه السر": ["password", "security"],
  "نسخه احتياطيه": ["backup"],
  "سيرفر": ["server", "hosting", "deploy"],
  "نشر": ["deploy", "publish"],
  "استضافه": ["hosting", "deploy"],
  "دومين": ["domain"],
  "ادوات": ["tools"],
  "اداه": ["tool"],
  "وكيل": ["agent"],
  "ذكاء": ["ai"],
  "ذكاء اصطناعي": ["ai", "model"],
  "موديل": ["model"],
  "مفتاح": ["key", "api", "token"],
  "توكن": ["token"],
  "تصميم الموقع": ["design", "site"],
  "خريطه": ["map", "site map"],

  /* ── research and knowledge ───────────────────────────────────────────── */
  "مصدر": ["source", "paper", "reference"],
  "مراجع": ["references", "papers"],
  "جامعه": ["academic", "university", "paper"],
  "مذكره": ["thesis", "academic"],
  "منهجيه": ["method", "methodology"],
  "تحليل": ["analyze", "analysis"],

  /* ── the site's own words (so a question about the studio finds the page) ── */
  "الموقع": ["site", "page"],
  "الصفحات": ["pages"],
  "المكتبه": ["library"],
  "الرئيسيه": ["home", "dashboard"],
  "الحساب": ["account"],
  "الخطه": ["plan", "pricing"],
  "الاشتراك": ["plan", "billing"],
  "الادمن": ["admin"],
  "المالك": ["owner", "admin"],
};

/** The prefixes Arabic glues onto a word, longest first. */
const PREFIXES = ["وال", "بال", "كال", "فال", "لل", "ال", "و", "ف", "ب", "ل", "ك"];

/** English ↔ Arabic pairs for the everyday technical words, both directions, so a query in either
 *  language finds a document written in the other. */
export const EN_GLOSSARY: Record<string, string[]> = {
  website: ["site", "page", "build"],
  site: ["website", "page"],
  app: ["application", "site"],
  image: ["picture", "photo", "generate"],
  picture: ["image", "photo"],
  video: ["clip", "montage", "film"],
  voice: ["speech", "audio", "say", "tts"],
  audio: ["voice", "music"],
  security: ["audit", "vulnerability", "protect"],
  audit: ["security", "review", "check"],
  seo: ["search", "ranking", "google"],
  leads: ["prospect", "business", "phone", "client"],
  client: ["customer", "leads"],
  dashboard: ["design", "ui", "admin"],
  code: ["programming", "build", "sandbox"],
  data: ["database", "backend", "table"],
  excel: ["spreadsheet", "table"],
  lesson: ["class", "teach", "course"],
  research: ["paper", "study", "source"],
  translate: ["convert", "script"],
  price: ["pricing", "cost", "billing"],
  deploy: ["publish", "hosting", "vercel"],
};

function stripPrefix(token: string): string {
  for (const prefix of PREFIXES) {
    if (token.length > prefix.length + 2 && token.startsWith(prefix)) return token.slice(prefix.length);
  }
  return token;
}

/** The extra terms a token should search with, in either language. Empty when we know nothing: a
 *  wrong expansion is worse than none. */
export function expandToken(token: string): string[] {
  const out: string[] = [];
  const direct = AR_GLOSSARY[token] ?? EN_GLOSSARY[token];
  if (direct) out.push(...direct);
  const bare = stripPrefix(token);
  if (bare !== token) {
    const stripped = AR_GLOSSARY[bare] ?? EN_GLOSSARY[bare];
    if (stripped) out.push(...stripped);
  }
  return out;
}
