import { arabicShare, cleanRepair, languageDrifted, scriptDrifted, SCRIPT_REPAIR_PROMPT, LANGUAGE_REPAIR_PROMPT, writesDarija } from "@/agent/script-guard";
import { routeChatComplete } from "@/router/engine";

/* A lesson, written — not a link to someone else's repository.
 *
 * The /learn path is made of real pages of real free curricula, and that is the right map. But a
 * person who writes "I want to learn X" is asking to be taught, not to be handed a folder of links
 * and told to walk. So every step can be turned into a lesson: a page they read here, with an
 * explanation in their own language, a worked example, an exercise, and three questions that prove
 * they understood it — and they can download it as a file to keep.
 *
 * The model writes the words; the source page keeps the credit and the depth. If the free models do
 * not answer, the lesson is not blank: it says what happened and hands back the source, honestly.
 */

export type LessonSection = { heading: string; body: string; example?: string };
export type Lesson = {
  title: string;
  promise: string;
  minutes: number;
  sections: LessonSection[];
  exercise: string;
  check: string[];
  recap: string[];
  next: string;
};

/** The language the learner wrote in — the lesson has to be in it, not in the studio's English. */
export function languageOf(text: string): "darija" | "french" | "arabic" | "english" {
  const said = ` ${text.toLowerCase()} `;
  if (/[\u0600-\u06FF]/.test(text)) return "arabic";
  const darija = ["baghi", "bghit", "bghina", "nweli", "n3lem", "n9der", "kifach", "chno", "wakha", "khassni", "3ndi", "dyal", "mabghitch", "wach", "sawb", "liya", "daba", "ghadi", "mzyan", "3afak", "9bl", "mn ba3d", "7it", "3lach", "ch7al", "bezzaf", "chwiya", "kayn", "makanch", "nfs", "dyali"];
  if (darija.some((word) => said.includes(` ${word} `) || said.includes(` ${word}`))) return "darija";
  const french = ["je ", "je veux", "apprendre", "devenir", "comment", "pourquoi", "avec", "pour ", "les ", "des ", "une ", "développeur", "developpeur", "je suis", "mon ", "ma ", "faire"];
  if ([...french].some((word) => said.includes(word)) || /[àâçéèêëîïôûùüÿœ]/.test(said)) return "french";
  return "english";
}

const LANGUAGE_ORDER: Record<string, string> = {
  darija:
    "LANGUAGE: the learner wrote in Latin-script Moroccan Darija. Write the whole lesson in Latin-script Darija — 3 for ع, 7 for ح, 9 for ق, 2 for ء, kh, gh, ch — " +
    "the way they write it. Keep technical words in English (component, request, database, deploy). Never write Arabic script.",
  arabic: "LANGUAGE: the learner wrote in Arabic script. Write the lesson in Modern Standard Arabic, technical words in English as they are.",
  french: "LANGUAGE: the learner wrote in French. Write the whole lesson in French, technical words as they are used in French.",
  english: "LANGUAGE: the learner wrote in English. Write the lesson in plain English.",
};

export type LessonRequest = {
  goal: string;
  topic: string;
  level?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  sourceNote?: string;
  minutesPerDay?: number;
};

const BRIEF =
  "You are a teacher at Zin, an AI studio used by people in Morocco who are learning to build things. You write one lesson that a person can read in one sitting " +
  "and act on the same day. Rules:\n" +
  "1. Teach the thing, do not describe where to read about it. No 'visit this repository', no 'read the docs'.\n" +
  "2. Concrete: real names of files, commands, functions, numbers. One worked example per section.\n" +
  "3. Short sentences. No filler, no motivational paragraph, no emoji, no 'as an AI'.\n" +
  "4. The exercise must be something they can finish in the time they have, and the check questions must be answerable from the lesson itself.\n" +
  "5. Reply in the language the learner wrote in. If they wrote Latin-script Darija, write Latin-script Darija with the technical words left in English. " +
  "If they wrote French, write French. Never answer a Latin-script question in Arabic script.\n" +
  "6. Four to six sections. Not two: a lesson with two headings is a note.\n" +
  "7. Output JSON only, no code fence, exactly this shape:\n" +
  '{"title":"...","promise":"one line: what they can do after this lesson","minutes":25,' +
  '"sections":[{"heading":"...","body":"3 to 6 sentences","example":"a command, a snippet or a small table — optional"}],' +
  '"exercise":"one task with a clear finish line","check":["question","question","question"],' +
  '"recap":["point","point","point"],"next":"one line: the next lesson and why"}';

function shape(raw: string): Lesson | null {
  const cut = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (cut === -1 || end <= cut) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(cut, end + 1));
  } catch {
    return null;
  }
  const one = parsed as Record<string, unknown>;
  const text = (value: unknown, max = 2_000) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const list = (value: unknown, max = 8) => (Array.isArray(value) ? value.map((item) => text(item, 400)).filter(Boolean).slice(0, max) : []);
  const sections = Array.isArray(one.sections)
    ? (one.sections as Record<string, unknown>[])
        .map((section) => ({ heading: text(section.heading, 160), body: text(section.body, 3_000), example: text(section.example, 1_200) || undefined }))
        .filter((section) => section.heading && section.body)
        .slice(0, 9)
    : [];
  if (!text(one.title) || sections.length < 2) return null;
  return {
    title: text(one.title, 160),
    promise: text(one.promise, 300),
    minutes: Math.max(5, Math.min(180, Number(one.minutes) || 20)),
    sections,
    exercise: text(one.exercise, 900),
    check: list(one.check, 5),
    recap: list(one.recap, 5),
    next: text(one.next, 400),
  };
}

function fallback(request: LessonRequest, why: string): Lesson {
  const darija = writesDarija(request.goal);
  return {
    title: request.topic,
    promise: darija ? "La leçon vient de la page source elle-même — le modèle n’a pas répondu à l’instant." : "A lesson from the source page itself — the model did not answer just now.",
    minutes: 15,
    sections: [
      {
        heading: request.sourceTitle ?? request.topic,
        body: darija
          ? `${why}\n\nVoici ce que la source dit de cette leçon. La page d’origine contient l’explication complète — lisez-la, et redemandez-moi pour que j’écrive la leçon moi-même.`
          : `${why}\n\nThe source page is the real material for this step — read it, then ask me again and I will write the lesson around it.`,
        example: request.sourceUrl,
      },
    ],
    exercise: "Write three sentences: what you understood from the page, and what is still unclear.",
    check: [],
    recap: [],
    next: "Ask for the lesson again from /learn in a moment.",
  };
}

/** The lesson for one step of a path. */
export async function buildLesson(request: LessonRequest): Promise<{ lesson: Lesson; model: string; wrote: boolean }> {
  const goal = request.goal.trim().slice(0, 300);
  const topic = request.topic.trim().slice(0, 200);
  if (!topic) return { lesson: fallback(request, "No topic."), model: "none", wrote: false };

  const level = ["beginner", "intermediate", "advanced"].includes(request.level ?? "") ? request.level : "beginner";
  const minutes = Math.max(10, Math.min(90, Number(request.minutesPerDay) || 45));
  const language = languageOf(goal || topic);
  const ask =
    `${LANGUAGE_ORDER[language]}\n` +
    `LEARNER'S GOAL: ${goal}\n` +
    `THIS LESSON: ${topic}\n` +
    `THEIR LEVEL: ${level}\n` +
    `THEY HAVE: about ${minutes} minutes today\n` +
    (request.sourceTitle ? `THE PAGE THIS STEP STANDS ON (credit it in the lesson, do not send them away for the explanation): ${request.sourceTitle}${request.sourceUrl ? ` — ${request.sourceUrl}` : ""}\n` : "") +
    (request.sourceNote ? `WHAT THAT PAGE IS ABOUT: ${request.sourceNote.slice(0, 600)}\n` : "") +
    "Write the lesson now. JSON only.";

  let answer = "";
  let model = "";
  try {
    const completion = await routeChatComplete("auto", [
      { role: "system", content: BRIEF },
      { role: "user", content: ask },
    ], { temperature: 0.45, maxTokens: 2_400, signal: AbortSignal.timeout(65_000) });
    answer = completion.content;
    model = completion.model;
  } catch (error) {
    return { lesson: fallback(request, `The free models did not answer (${error instanceof Error ? error.message.slice(0, 90) : "unknown"}).`), model: "none", wrote: false };
  }

  let lesson = shape(answer);
  if (!lesson) {
    /* a free model that wrapped it in prose gets one more chance with the shape shown back to it */
    try {
      const retry = await routeChatComplete("auto", [
        { role: "system", content: BRIEF },
        { role: "user", content: `${ask}\n\nYour previous reply could not be read as JSON. Reply with the JSON object only, starting with { and ending with }.` },
      ], { temperature: 0.25, maxTokens: 2_400, signal: AbortSignal.timeout(60_000) });
      lesson = shape(retry.content);
      model = retry.model;
      answer = retry.content || answer;
    } catch {
      /* keep the fallback */
    }
  }
  if (!lesson) return { lesson: fallback(request, "The answer came back in a shape I could not read."), model: model || "none", wrote: false };

  /* the language rule is the one a free model breaks: repair it once, in the learner's own words */
  const sample = [lesson.title, lesson.promise, lesson.sections.map((section) => `${section.heading}\n${section.body}`).join("\n"), lesson.exercise].join("\n");
  const wanted = language;
  const wrongScript = scriptDrifted(sample, goal) || (wanted !== "arabic" && arabicShare(sample) > 0.02);
  const wrongLanguage = wanted === "darija" && languageOf(sample) !== "darija" ? true : languageDrifted(sample, goal);
  if (wrongScript || wrongLanguage) {
    try {
      const fixed = await routeChatComplete("auto", [
        { role: "system", content: `${wrongScript ? SCRIPT_REPAIR_PROMPT : LANGUAGE_REPAIR_PROMPT}\n\n${LANGUAGE_ORDER[wanted]}\n\nKeep the JSON shape exactly (same keys, four to six sections). Output JSON only.` },
        { role: "user", content: `THE LEARNER WROTE (their own language):\n${goal}\n\nTHE LESSON, AS JSON, TO REWRITE IN THAT LANGUAGE:\n${JSON.stringify(lesson)}` },
      ], { temperature: 0.2, maxTokens: 2_400, signal: AbortSignal.timeout(55_000) });
      const repaired = shape(cleanRepair(fixed.content));
      if (repaired) lesson = repaired;
    } catch {
      /* a wrong script is worse than a plain one, but not worth failing the request over */
    }
  }

  return { lesson, model, wrote: true };
}

/* ----- what the learner takes away ----- */

export function lessonMarkdown(lesson: Lesson, meta: { goal: string; sourceTitle?: string; sourceUrl?: string }): string {
  const lines: string[] = [];
  lines.push(`# ${lesson.title}`, "");
  if (lesson.promise) lines.push(`> ${lesson.promise}`, "");
  lines.push(`**Goal:** ${meta.goal}  `, `**Time:** about ${lesson.minutes} minutes`, "");
  for (const section of lesson.sections) {
    lines.push(`## ${section.heading}`, "", section.body, "");
    if (section.example) lines.push("```", section.example, "```", "");
  }
  if (lesson.exercise) lines.push("## Do this now", "", lesson.exercise, "");
  if (lesson.check.length) lines.push("## Check yourself", "", ...lesson.check.map((item, index) => `${index + 1}. ${item}`), "");
  if (lesson.recap.length) lines.push("## In three lines", "", ...lesson.recap.map((item) => `- ${item}`), "");
  if (lesson.next) lines.push("## Next", "", lesson.next, "");
  if (meta.sourceTitle) lines.push("---", "", `Based on: ${meta.sourceTitle}${meta.sourceUrl ? ` — ${meta.sourceUrl}` : ""}`, "Written by Zin · luxora-studio-blush.vercel.app");
  else lines.push("---", "", "Written by Zin · luxora-studio-blush.vercel.app");
  return lines.join("\n");
}

const escape = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A page that prints as a clean A4 handout — the browser's own "Save as PDF" is the download. */
export function lessonHtml(lesson: Lesson, meta: { goal: string; sourceTitle?: string; sourceUrl?: string }): string {
  const paragraphs = (value: string) =>
    escape(value)
      .split(/\n{2,}/)
      .map((part) => `<p style="margin:0 0 10px">${part.replace(/\n/g, "<br>")}</p>`)
      .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(lesson.title)}</title>
<style>
 @page { size: A4; margin: 18mm 16mm; }
 body { margin:0 auto; max-width: 760px; padding: 32px 22px 60px; color:#16140f; background:#fff;
   font-family: Georgia, "Times New Roman", serif; font-size: 14.5px; line-height: 1.62; }
 h1 { font-size: 27px; line-height:1.2; margin: 0 0 6px; }
 .promise { font-size: 15px; color:#4d463a; font-style: italic; margin: 0 0 16px; }
 .meta { font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; color:#6b6355; border-top:1px solid #ddd6c6; border-bottom:1px solid #ddd6c6; padding:8px 0; margin-bottom:22px; }
 h2 { font-size: 17px; margin: 24px 0 8px; }
 pre { background:#f4f1e8; border-left:3px solid #b9ae94; padding:10px 12px; font-family: ui-monospace, Menlo, monospace; font-size:12px; white-space:pre-wrap; }
 ul, ol { padding-left: 20px; }
 .box { border:1px solid #ddd6c6; border-radius:8px; padding:12px 14px; margin:18px 0; background:#fbf9f3; }
 .foot { margin-top:30px; border-top:1px solid #ddd6c6; padding-top:10px; font-size:11.5px; color:#6b6355; }
 @media print { body { padding: 0; } .box, pre { break-inside: avoid; } }
</style></head><body>
<h1>${escape(lesson.title)}</h1>
${lesson.promise ? `<p class="promise">${escape(lesson.promise)}</p>` : ""}
<div class="meta">Goal: ${escape(meta.goal)} · about ${lesson.minutes} minutes · Zin lesson</div>
${lesson.sections
  .map(
    (section) =>
      `<h2>${escape(section.heading)}</h2>${paragraphs(section.body)}${section.example ? `<pre>${escape(section.example)}</pre>` : ""}`,
  )
  .join("")}
${lesson.exercise ? `<div class="box"><b>Do this now</b><br>${paragraphs(lesson.exercise)}</div>` : ""}
${lesson.check.length ? `<h2>Check yourself</h2><ol>${lesson.check.map((item) => `<li>${escape(item)}</li>`).join("")}</ol>` : ""}
${lesson.recap.length ? `<h2>In three lines</h2><ul>${lesson.recap.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>` : ""}
${lesson.next ? `<h2>Next</h2>${paragraphs(lesson.next)}` : ""}
<div class="foot">${meta.sourceTitle ? `Based on: ${escape(meta.sourceTitle)}${meta.sourceUrl ? ` — ${escape(meta.sourceUrl)}` : ""}<br>` : ""}Written by Zin · luxora-studio-blush.vercel.app</div>
</body></html>`;
}
