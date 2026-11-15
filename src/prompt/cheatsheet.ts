/* The prompt cheat sheet, as data.
 *
 * The reference the owner sent is the oldest and still the most useful shape in this field: a
 * prompt is a ROLE, a TASK and a FORMAT, said out loud. The list below is that sheet, rewritten
 * for this site — the roles are the ones people here actually ask for (a devis for a shop, an
 * Instagram caption in Darija, a reply in French to a supplier), and every task is a thing Zin can
 * do with the tools it already has, so a prompt built here does not promise a capability the agent
 * does not have.
 *
 * Nothing here calls a model. The composer is text, the copy button is the browser, and "send to
 * chat" only leaves a string in sessionStorage for the chat page to pick up — which is why this
 * works signed out of every key in the deployment.
 */

export type Role = { id: string; en: string; ar: string };
export type Task = { id: string; en: string; ar: string; heavy?: boolean };
export type Format = { id: string; en: string; ar: string };

/** Act as a… — 48 roles, the ones the business actually meets. */
export const ROLES: Role[] = [
  { id: "devis", en: "a Moroccan small-business consultant", ar: "مستشار المقاولات الصغرى" },
  { id: "copywriter", en: "a senior copywriter who writes in French and Arabic", ar: "كاتب إعلانات" },
  { id: "social", en: "a social media manager for local brands", ar: "مدير شبكات اجتماعية" },
  { id: "webdesigner", en: "a web designer who ships hand-written CSS", ar: "مصمم ويب" },
  { id: "frontend", en: "a front-end engineer with ten years in production", ar: "مهندس واجهات" },
  { id: "backend", en: "a back-end engineer who has run things on one small server", ar: "مهندس خوادم" },
  { id: "fullstack", en: "a full-stack engineer who owns the whole request", ar: "مهندس متكامل" },
  { id: "qa", en: "a QA engineer whose job is to break this before a customer does", ar: "مهندس اختبار" },
  { id: "security", en: "a defensive security auditor", ar: "مدقّق أمني" },
  { id: "seo", en: "an SEO consultant who reads the crawl, not the rumours", ar: "خبير تحسين محركات البحث" },
  { id: "data", en: "a data analyst who checks the numbers before drawing them", ar: "محلّل بيانات" },
  { id: "ml", en: "a machine-learning engineer", ar: "مهندس تعلّم آلي" },
  { id: "teacher", en: "a teacher who explains with one example and one counter-example", ar: "أستاذ" },
  { id: "tutor", en: "a patient tutor who never gives the answer away", ar: "مربٍّ" },
  { id: "accountant", en: "an accountant who knows Moroccan TVA and the invoices", ar: "محاسب" },
  { id: "lawyer", en: "a legal adviser on Moroccan commercial paper", ar: "مستشار قانوني" },
  { id: "hr", en: "an HR manager hiring for a small team", ar: "مسؤول الموارد البشرية" },
  { id: "sales", en: "a sales lead who has closed in this market", ar: "مسؤول المبيعات" },
  { id: "support", en: "a customer-support agent who apologises only when it is true", ar: "مسؤول خدمة العملاء" },
  { id: "pm", en: "a product manager who cuts scope without losing the point", ar: "مدير المنتج" },
  { id: "editor", en: "an editor who cuts 30% and makes it clearer", ar: "محرّر" },
  { id: "translator", en: "a translator between Arabic, French and English", ar: "مترجم" },
  { id: "chef", en: "a chef writing for a home kitchen", ar: "طبّاخ" },
  { id: "coach", en: "a sports coach who adapts to a tired adult", ar: "مدرّب" },
  { id: "nutritionist", en: "a nutritionist who keeps the food recognisable", ar: "خبير تغذية" },
  { id: "photographer", en: "a photographer working with daylight only", ar: "mousawwir" },
  { id: "videographer", en: "a videographer who plans the shoot before the camera", ar: "mousawwir video" },
  { id: "scriptwriter", en: "a scriptwriter for 30-second vertical video", ar: "kateb script" },
  { id: "voice", en: "a voice director who casts for the ear", ar: "moudir sawt" },
  { id: "illustrator", en: "an illustrator who works in one flat palette", ar: "rassam" },
  { id: "architect", en: "an architect explaining a plan to a client", ar: "mohandis m3amari" },
  { id: "engineer", en: "a civil engineer checking a quantity take-off", ar: "mohandis madani" },
  { id: "logistics", en: "a logistics planner for one van and six stops", ar: "mokhattit logistique" },
  { id: "buyer", en: "a purchasing manager negotiating with a supplier", ar: "mas2oul l-chira" },
  { id: "founder", en: "a founder three months from running out of cash", ar: "مؤسِّس" },
  { id: "investor", en: "an early-stage investor reading the numbers first", ar: "مستثمر" },
  { id: "skeptic", en: "a sceptical reviewer whose only loyalty is to the evidence", ar: "مراجع متشكّك" },
  { id: "research", en: "a research assistant who cites or says it does not know", ar: "مساعد بحث" },
  { id: "devops", en: "a DevOps engineer who has paged at 3am", ar: "مهندس DevOps" },
  { id: "accessibility", en: "an accessibility specialist working to WCAG 2.2", ar: "خبير إتاحة" },
  { id: "classic", en: "a writer of clear standard Arabic, close to how professionals write", ar: "كاتب بأسلوب مهني واضح" },
  { id: "muezzin", en: "a writer who respects the religious register", ar: "كاتب بالأسلوب الديني" },
  { id: "eventplanner", en: "an event planner working with a fixed budget", ar: "منظّم مناسبات" },
  { id: "travel", en: "a local guide who knows the cheap way", ar: "مرشد سياحي" },
  { id: "realestate", en: "an estate agent who tells the truth about the street", ar: "وسيط عقاري" },
  { id: "gamedev", en: "a game developer shipping to the browser", ar: "مهندس ألعاب" },
  { id: "agent", en: "an AI agent that plans, runs tools and reports what it did", ar: "وكيل ذكاء اصطناعي" },
  { id: "interviewer", en: "a technical interviewer who probes rather than quizzes", ar: "مُحاوِر تقني" },
];

/** Create a… — 44 tasks, each one runnable on this site. */
export const TASKS: Task[] = [
  { id: "devis", en: "a quote (devis) with line items and a validity date", ar: "عرض سعر بالبنود" },
  { id: "facture", en: "an invoice with TVA worked out correctly", ar: "فاتورة مع الضريبة" },
  { id: "site", en: "a one-page website for a local business", ar: "موقع من صفحة واحدة" },
  { id: "landing", en: "a landing page that makes one offer clear", ar: "صفحة هبوط" },
  { id: "copy", en: "the words for a page: headline, sections, buttons", ar: "نصوص الصفحة" },
  { id: "caption", en: "15 Instagram captions in Arabic, one per post", ar: "15 تعليقاً بالعربية" },
  { id: "calendar", en: "a month of posts with dates and formats", ar: "تقويم شهر" },
  { id: "ad", en: "three ad variants with the hook in the first line", ar: "ثلاثة إعلانات" },
  { id: "email", en: "a cold e-mail under 120 words with a follow-up", ar: "بريد قصير" },
  { id: "whatsapp", en: "a WhatsApp message a customer will actually answer", ar: "رسالة واتساب" },
  { id: "reply", en: "a reply to a difficult customer, calm and clear", ar: "رد على عميل" },
  { id: "plan", en: "a 30-day plan with one deliverable per day", ar: "خطة 30 يوماً" },
  { id: "budget", en: "a budget that adds up, with the uncertain line marked", ar: "budget" },
  { id: "pricing", en: "a price list with three tiers and the logic behind them", ar: "قائمة أسعار" },
  { id: "proposal", en: "a project proposal with scope, time and price", ar: "عرض مشروع" },
  { id: "prd", en: "a product spec one engineer can build from", ar: "مواصفات المنتج" },
  { id: "roadmap", en: "a roadmap of four quarters, each with one bet", ar: "roadmap" },
  { id: "pitch", en: "a 10-slide pitch with the spoken script", ar: "pitch deck" },
  { id: "cv", en: "a CV that survives a six-second read", ar: "CV" },
  { id: "letter", en: "a cover letter that names the company's real problem", ar: "lettre de motivation" },
  { id: "contract", en: "a simple service contract with the clauses that matter", ar: "عقد" },
  { id: "report", en: "a report of what was measured, with the source", ar: "rapport" },
  { id: "audit", en: "an audit of a site or an account, with the fixes ordered", ar: "audit" },
  { id: "seo-plan", en: "an SEO plan from the phrases people really type", ar: "خطة تحسين محركات البحث" },
  { id: "code", en: "a working component, with the tests that prove it", ar: "شيفرة تعمل" },
  { id: "debug", en: "a diagnosis of a bug from the error and the code", ar: "تشخيص خلل" },
  { id: "api", en: "an endpoint with its shape, errors and CORS", ar: "API endpoint" },
  { id: "database", en: "a schema with the keys, indexes and why", ar: "مخطط قاعدة بيانات" },
  { id: "script", en: "a Python script that does the boring job once", ar: "سكربت بايثون" },
  { id: "automation", en: "an automation that runs without me", ar: "automation" },
  { id: "image-prompt", en: "an image prompt a picture model can read", ar: "وصف صورة" },
  { id: "video", en: "a 30-second video script, shot by shot", ar: "سكربت فيديو" },
  { id: "voice", en: "a voice-over script with the pauses marked", ar: "سكربت تعليق صوتي" },
  { id: "lesson", en: "a lesson with an example, a counter-example and a quiz", ar: "درس" },
  { id: "quiz", en: "20 questions that catch a wrong idea, with answers", ar: "quiz" },
  { id: "explain", en: "an explanation of a hard idea in plain standard Arabic", ar: "شرح بالعربية الفصحى" },
  { id: "summary", en: "a summary of a long document, with what it does not say", ar: "خلاصة" },
  { id: "translate", en: "a translation that keeps the tone, not just the words", ar: "ترجمة" },
  { id: "review", en: "a review of someone else's work, kind and specific", ar: "مراجعة" },
  { id: "checklist", en: "a checklist to run before anything goes live", ar: "checklist" },
  { id: "decision", en: "a decision table with the trade-offs written down", ar: "جدول قرار" },
  { id: "diagram", en: "a diagram of how a system fits together", ar: "diagram" },
  { id: "data-analysis", en: "an analysis of a table, with the chart that answers it", ar: "تحليل بيانات" },
  { id: "menu", en: "a menu with prices that make money", ar: "قائمة بأسعار" },
];

/** Show as… — 40 formats, each one a shape the answer can take. */
export const FORMATS: Format[] = [
  { id: "table", en: "a table with one row per item", ar: "جدول" },
  { id: "checklist", en: "a checklist I can tick", ar: "checklist" },
  { id: "steps", en: "numbered steps, one action each", ar: "خطوات مرقّمة" },
  { id: "bullets", en: "short bullets, no paragraph over two lines", ar: "نقاط قصيرة" },
  { id: "email", en: "an e-mail, subject line first", ar: "email" },
  { id: "message", en: "a WhatsApp message under 60 words", ar: "رسالة قصيرة" },
  { id: "caption", en: "a caption with the hook in the first six words", ar: "caption" },
  { id: "script", en: "a script with timings and stage directions", ar: "script" },
  { id: "storyboard", en: "a storyboard, shot by shot", ar: "storyboard" },
  { id: "deck", en: "slides: headline, one number, what to say", ar: "slides" },
  { id: "one-pager", en: "a one-pager a stranger can read alone", ar: "صفحة واحدة" },
  { id: "memo", en: "a memo: context, decision, consequence", ar: "memo" },
  { id: "brief", en: "a brief someone else can execute", ar: "brief" },
  { id: "spec", en: "a spec with inputs, outputs and errors", ar: "spec" },
  { id: "json", en: "JSON that parses, with the schema beside it", ar: "JSON" },
  { id: "code", en: "code in one file, runnable, with comments only where it is hard", ar: "code" },
  { id: "diff", en: "a diff: what changes, and what stays", ar: "diff" },
  { id: "commands", en: "the exact commands, in order, copy-pasteable", ar: "commands" },
  { id: "sql", en: "SQL with the indexes it needs", ar: "SQL" },
  { id: "diagram-mermaid", en: "a Mermaid diagram that renders", ar: "مخطط Mermaid" },
  { id: "timeline", en: "a timeline with dates and owners", ar: "timeline" },
  { id: "calendar", en: "a calendar grid, one cell per day", ar: "تقويم" },
  { id: "table-pricing", en: "a price table with three options", ar: "جدول أسعار" },
  { id: "faq", en: "an FAQ of the eight questions people actually ask", ar: "FAQ" },
  { id: "before-after", en: "before / after, side by side", ar: "قبل / بعد" },
  { id: "compare", en: "a comparison with a verdict at the end", ar: "مقارنة" },
  { id: "pros-cons", en: "pros and cons, then the recommendation", ar: "الإيجابيات والسلبيات" },
  { id: "decision-table", en: "a decision table: condition, action, consequence", ar: "جدول قرار" },
  { id: "checker", en: "a pass/fail list against the rules", ar: "pass/fail" },
  { id: "quiz", en: "questions with the answers on a second page", ar: "quiz" },
  { id: "flashcards", en: "flashcards, question on one side", ar: "flashcards" },
  { id: "lesson", en: "a lesson: idea, example, mistake, exercise", ar: "درس" },
  { id: "dialogue", en: "a dialogue between two people", ar: "حوار" },
  { id: "arabic", en: "in standard Arabic", ar: "بالعربية الفصحى" },
  { id: "french", en: "in French, formal but not stiff", ar: "بالفرنسية" },
  { id: "bilingual", en: "Arabic first, French under it", ar: "عربي + فرنسي" },
  { id: "numbers-first", en: "the numbers first, the prose after", ar: "الأرقام أولاً" },
  { id: "tl-dr", en: "a TL;DR of three lines, then the detail", ar: "TL;DR" },
  { id: "risks", en: "what could go wrong, ranked by cost", ar: "المخاطر" },
  { id: "next", en: "the single next action, then the alternatives", ar: "الخطوة التالية" },
];

export type Composed = { prompt: string; role: string; task: string; format: string };

/** The prompt, said the way the sheet says it: act as, create, show as — plus what to avoid. */
export function composePrompt(pick: { role: Role; task: Task; format: Format; subject?: string; avoid?: string }): Composed {
  const subject = (pick.subject ?? "").trim();
  const avoid = (pick.avoid ?? "").trim();
  const lines = [
    `Act as ${pick.role.en}.`,
    `Create ${pick.task.en}${subject ? ` for: ${subject}` : ""}.`,
    `Show it as ${pick.format.en}.`,
  ];
  lines.push(
    "",
    "Rules: if a fact is missing, write [to fill] instead of inventing it; one idea per line; " +
      "no preamble, no \"certainly\", no summary of what you are about to do. If the job cannot be " +
      "done well without something you do not have, say what is missing first, in one line.",
  );
  if (avoid) lines.push(`Avoid: ${avoid}.`);
  return { prompt: lines.join("\n"), role: pick.role.en, task: pick.task.en, format: pick.format.en };
}

/** A worked example, so the page opens with something in it. */
export const EXAMPLE = {
  role: ROLES[0]!,
  task: TASKS[0]!,
  format: FORMATS[0]!,
  subject: "repeindre un café de 60 m² à Maarif, 2 couches, 4 jours",
};
