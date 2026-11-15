import type { Lang } from "@/i18n/lang";
import { CATALOG_COPY } from "./catalog-copy";
import { relatedFor } from "./related";

/* The thin sales band under the bar, in three languages.
 *
 * It sits on every internal page, so a French sentence there would put a French band under an Arabic
 * page — the exact defect this pass exists to remove. The sentences are per page (related.ts decides
 * *why* a page points at an offer); this file says the same thing in each language. A page with no
 * sentence of its own falls back to the offer's own line from the price list, in the same language —
 * never to French.
 */

type RibbonCopy = {
  /** the door */
  ask: string;
  dismiss: string;
  /** the band's accessible name */
  label: string;
  lines: Record<string, string>;
};

const fr: RibbonCopy = {
  ask: "Demander un devis",
  dismiss: "Masquer ce bandeau",
  label: "Service lié à cette page",
  /* French lives in related.ts — the page-specific sentences stay where they were written */
  lines: {},
};

const en: RibbonCopy = {
  ask: "Get a quote",
  dismiss: "Hide this band",
  label: "Offer linked to this page",
  lines: {
    verify: "What you just read is free and runs on your machine. The Audit offer is a person looking at the file: the original asked for, the recompression chain traced, and a signed report that cites its sources.",
    security: "This audit is the free one — it looks, it scores, it does not fix. The Audit offer is the report kept, the fixes in order, and a re-scan after your corrections that says what moved.",
    seo: "The score is public and free. The Audit offer adds security to the same report, fixes ranked by severity, and the re-scan that proves the score went up.",
    content: "This engine writes the thirty pieces. The Content pack is the same work framed on your brand: your angles approved, your covers rendered, and the month's publishing calendar.",
    diagram: "The diagram explains a site. The Brochure site offer builds one that passes the audit: five pages, mobile first, a real form, and both reports delivered with it.",
    studio: "Here you render the image. The Identity offer decides first: the exact words on the cover, two colours, the composition, and the prompts ready to render.",
    films: "157 styles, applied to your shoot.",
    montage: "The edit happens here — the Video offer writes in advance what to shoot, in what order, with which subtitles and export settings.",
    math: "These five scenes are computed here, free. The Video offer writes the series: which scenes, in what order, the formulas said aloud, the timed subtitles — and the export delivered.",
    motion: "Animated text is tuned here. The Video offer gives the five scripts of fifteen to forty-five seconds that deserve animating.",
    animate: "One photo, one movement. The Video offer starts earlier: the shot sheet that says which photos to take.",
    media: "Free shots, ready to cut. The Video offer says which to choose and in what order to edit them.",
    stock: "The b-roll is free. The Video offer writes the sequence: shots, timed subtitles, music, export.",
    agents: "This agent team runs here. The Custom tool offer puts the same machinery into your trade: a written scope, a database, tests, and the code at your end.",
    agent: "The agent does the task. The Custom tool offer turns a repeated task into a tool that runs without you.",
    terminal: "The whole studio fits in one line here. The Custom tool offer puts that line in your team: a dashboard, an API, an internal tool.",
    code: "Code is written here. The Custom tool offer goes all the way: database, tests, deployment, documentation so you can take it over.",
    data: "One endpoint per page, with its keys and its CORS. The Custom tool offer writes the scope before the first line, then delivers the whole app.",
    sandbox: "Testing a snippet is free. The Custom tool offer delivers the whole program, tested, deployed, with its documentation.",
    flow: "A chain is drawn here. The Custom tool offer makes it solid: errors handled, history kept, and nobody to wake up at night.",
    brain: "This brain is the studio's memory. The Training offer teaches your team to use it on your own copy, in two hours.",
    learn: "The tracks are free. The Training offer adapts them to your team, on your tools, and answers what is left.",
    skills: "49 method briefs, free. The Content offer applies them to your brand and hands you thirty pieces ready to publish.",
    class: "A lesson is read here. The Training offer takes two hours by video on your real work, and leaves a written track.",
    read: "Reading and learning is free. The Training offer frames what your team needs to know by next month.",
    leads: "Contacts are found here. The Content offer writes the thirty pieces that speak to them — and the Site offer builds the page they land on.",
    insta: "Captions and carousels are written here. The Content offer delivers the whole month: angles, scripts, covers, captions, figures.",
    queue: "The queue publishes in your place. The Content offer fills the upstream: what goes out, in what order, at what time.",
    prompt: "A good prompt is composed here. The Content offer writes the thirty pieces — the prompt is only the tool, not the deliverable.",
    mascot: "The character is drawn in code. The Identity offer holds it across your images: two colours, the exact words, the prompts.",
    gamedev: "The game kit is free. The Custom tool offer builds the tool around your production: pipeline, dashboard, export.",
    free: "Free hosting is explained here. The Brochure site offer configures it for you: domain connected, SSL, and the round of fixes.",
    tools: "The toolbox is free. The Training offer teaches your team the six commands that really matter in your trade.",
    commands: "Commands are learned here. The Training offer puts them in your team's hands, on your own files.",
  },
};

const ar: RibbonCopy = {
  ask: "اطلب عرض سعر",
  dismiss: "أخفِ هذا الشريط",
  label: "عرض مرتبط بهذه الصفحة",
  lines: {
    verify: "ما قرأته للتوّ مجاني ويعمل عندك. عرض التدقيق هو نظر إنسان إلى الملف: الأصل المطلوب، سلسلة إعادة الضغط مُقتفاة، وتقرير موقَّع يذكر مصادره.",
    security: "هذا التدقيق هو المجاني — ينظر، ويقيّم، ولا يصحّح. عرض التدقيق هو التقرير المحفوظ، والإصلاحات بالترتيب، وإعادة فحص بعد تصحيحاتك تقول ما تغيّر.",
    seo: "الدرجة عمومية ومجانية. عرض التدقيق يضيف الأمان إلى التقرير نفسه، والإصلاحات مرتَّبة حسب الخطورة، وإعادة الفحص التي تُثبت أن الدرجة ارتفعت.",
    content: "هذا المحرّك يكتب الثلاثين قطعة. رزمة المحتوى هي العمل نفسه مؤطَّراً على علامتك: زواياك مُعتمدة، أغلفتك مُصدَّرة، وتقويم نشر الشهر.",
    diagram: "المخطط يشرح موقعاً. عرض الموقع التعريفي يبني موقعاً يجتاز التدقيق: خمس صفحات، المحمول أولاً، استمارة حقيقية، والتقريران يُسلَّمان معه.",
    studio: "هنا تُصيَّر الصورة. عرض الهوية يقرّر قبل: الكلمات الدقيقة على الغلاف، لونان، التركيب، والتوجيهات جاهزة للتصيير.",
    films: "157 نمطاً، مطبَّقة على تصويرك.",
    montage: "المونتاج يتم هنا — عرض الفيديو يكتب قبل ما يُصوَّر، وبأي ترتيب، وبأي ترجمة وإعدادات تصدير.",
    math: "هذه المشاهد الخمسة تُحسب هنا، مجاناً. عرض الفيديو يكتب السلسلة: أي مشاهد، وبأي ترتيب، والصيغ منطوقة، والترجمة موقوتة — والتصدير مُسلَّم.",
    motion: "النص المتحرّك يُضبط هنا. عرض الفيديو يعطي النصوص الخمسة من خمس عشرة إلى خمس وأربعين ثانية التي تستحق التحريك.",
    animate: "صورة واحدة، حركة واحدة. عرض الفيديو يبدأ أبكر: ورقة التصوير التي تقول أي صور تُلتقط.",
    media: "لقطات مجانية، جاهزة للقطع. عرض الفيديو يقول أيها تختار وبأي ترتيب تمونتج.",
    stock: "لقطات الخلفية مجانية. عرض الفيديو يكتب التسلسل: لقطات، ترجمة موقوتة، موسيقى، تصدير.",
    agents: "فريق الوكلاء هذا يعمل هنا. عرض الأداة حسب الحاجة يضع الآلية نفسها في مهنتك: نطاق مكتوب، قاعدة، اختبارات، والكود عندك.",
    agent: "الوكيل ينفّذ المهمة. عرض الأداة حسب الحاجة يحوّل مهمة متكررة إلى أداة تعمل دونك.",
    terminal: "الاستوديو كله في سطر واحد هنا. عرض الأداة حسب الحاجة يضع ذلك السطر في فريقك: لوحة، API، أداة داخلية.",
    code: "الكود يُكتب هنا. عرض الأداة حسب الحاجة يمضي إلى النهاية: قاعدة بيانات، اختبارات، نشر، وتوثيق لتأخذ زمام الأمر.",
    data: "نقطة وصول لكل صفحة، بمفاتيحها وCORS. عرض الأداة حسب الحاجة يكتب النطاق قبل أول سطر، ثم يسلّم التطبيق كاملاً.",
    sandbox: "اختبار مقطع مجاني. عرض الأداة حسب الحاجة يسلّم البرنامج كاملاً، مُختبراً، منشوراً، مع توثيقه.",
    flow: "السلسلة تُرسم هنا. عرض الأداة حسب الحاجة يجعلها صلبة: أخطاء مُعالَجة، تاريخ محفوظ، ولا أحد تُوقظه ليلاً.",
    brain: "هذا العقل ذاكرة الاستوديو. عرض التدريب يعلّم فريقك كيف يستعمله على نصوصك، في ساعتين.",
    learn: "المسارات مجانية. عرض التدريب يلائمها لفريقك، على أدواتك، ويجيب عن الباقي.",
    skills: "49 موجز طريقة، مجاناً. عرض المحتوى يطبّقها على علامتك ويسلّمك ثلاثين قطعة جاهزة للنشر.",
    class: "الدرس يُقرأ هنا. عرض التدريب يأخذ ساعتين بالفيديو على عملك الحقيقي، ويترك مساراً مكتوباً.",
    read: "القراءة والتعلّم مجانيان. عرض التدريب يؤطّر ما يجب أن يعرفه فريقك قبل الشهر القادم.",
    leads: "جهات الاتصال تُوجد هنا. عرض المحتوى يكتب الثلاثين قطعة التي تخاطبهم — وعرض الموقع يبني الصفحة التي يصلون إليها.",
    insta: "التعاليق والكاروسيل تُكتب هنا. عرض المحتوى يسلّم الشهر كله: زوايا، نصوص، أغلفة، تعاليق، أرقام.",
    queue: "الطابور ينشر بدلاً منك. عرض المحتوى يملأ المنبع: ما يخرج، بأي ترتيب، وفي أي ساعة.",
    prompt: "التوجيه الجيد يُركَّب هنا. عرض المحتوى يكتب الثلاثين قطعة — والتوجيه أداة فقط، لا التسليم.",
    mascot: "الشخصية تُرسم بالكود. عرض الهوية يثبّتها على صورك: لونان، الكلمات الدقيقة، التوجيهات.",
    gamedev: "عدة اللعبة مجانية. عرض الأداة حسب الحاجة يبني الأداة حول إنتاجك: خط الأنابيب، اللوحة، التصدير.",
    free: "الاستضافة المجانية مشروحة هنا. عرض الموقع التعريفي يهيّئها لك: نطاق موصول، SSL، وجولة تصحيحات.",
    tools: "صندوق الأدوات مجاني. عرض التدريب يعلّم فريقك الأوامر الستة التي تهم فعلاً في مهنتك.",
    commands: "الأوامر تُتعلّم هنا. عرض التدريب يضعها في يد فريقك، على ملفاتك.",
  },
};

export const RIBBON: Record<Lang, RibbonCopy> = { fr, en, ar };

/** The one sentence the band shows for a page, always in the reader's language. */
export function ribbonLine(lang: Lang, page: string | undefined): { line: string; service: string; ask: string; dismiss: string; label: string } {
  const copy = RIBBON[lang];
  const related = relatedFor(page);
  const fallback = CATALOG_COPY[lang].offers[related.service as keyof typeof CATALOG_COPY[Lang]["offers"]]?.line;
  const line = lang === "fr" ? related.line : (copy.lines[page ?? ""] ?? fallback ?? related.line);
  return { line, service: related.service, ask: copy.ask, dismiss: copy.dismiss, label: copy.label };
}
