import { askJson } from "@/agent/json";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* One-click classrooms, after OpenMAIC (MIT, © 2026 THU-MAIC).

   OpenMAIC's move is: a topic or a document becomes a full lesson in minutes — slides with a
   teacher narrating them, AI classmates who ask the questions a learner actually has, a quiz, and
   one offline HTML file that plays the whole thing. It runs a Next.js server with a render worker,
   TTS models and a database to do that; Zin is one serverless function.

   So what travelled is the shape, not the machine: two model calls (outline+slides, then the
   classroom) and a deterministic deck rendered here, with narration the browser reads out loud
   (Web Speech, free) and a quiz with the reasons behind each answer. Nothing is copied from
   OpenMAIC's code or assets. */

export type Slide = {
  kicker: string;
  title: string;
  bullets: string[];
  narration: string;
  /** a one-line visual hint the teacher would draw on the whiteboard */
  board?: string;
};

export type ClassQuestion = { student: string; question: string; teacher: string };

export type QuizItem = { question: string; options: string[]; answer: number; why: string };

import { findTheme, themeFor, themeVars, type DeckTheme } from "./themes";

export type Lesson = {
  ok: true;
  topic: string;
  level: string;
  minutes: number;
  language: string;
  /** the look chosen for this deck (src/class/themes.ts) */
  theme: string;
  title: string;
  objectives: string[];
  slides: Slide[];
  questions: ClassQuestion[];
  quiz: QuizItem[];
  homework: string[];
  closing: string;
  ms: number;
  models: string[];
  deckHtml: string;
};

export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Level = (typeof LEVELS)[number];

export const LANGS: { id: string; label: string; rule: string }[] = [
  { id: "darija", label: "Darija", rule: "Moroccan Darija written in LATIN letters (3=ع, 7=ح, 9=ق, 2=ء). Never switch to Arabic script." },
  { id: "en", label: "English", rule: "Simple, clear English." },
  { id: "fr", label: "Français", rule: "Français simple et clair." },
  { id: "ar", label: "العربية", rule: "العربية الفصحى المبسطة." },
];

function ruleFor(language: string): string {
  return LANGS.find((entry) => entry.id === language)?.rule ?? LANGS[1].rule;
}

const text = (value: unknown, max = 600): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const list = (value: unknown, max = 6, chars = 200): string[] =>
  Array.isArray(value) ? value.map((item) => text(item, chars)).filter(Boolean).slice(0, max) : [];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Outline = {
  title?: string;
  objectives?: unknown;
  slides?: { kicker?: unknown; title?: unknown; bullets?: unknown; narration?: unknown; board?: unknown }[];
};

/* Free models do not always produce JSON, and a lesson that silently fails is worse than a plain
   one. So when the JSON pass gives nothing usable, the same job is asked for in flat labelled
   lines — a format every model can follow — and parsed here. */

function parseSlidesText(raw: string): { title: string; objectives: string[]; slides: Slide[] } {
  const out = { title: "", objectives: [] as string[], slides: [] as Slide[] };
  let slide: Slide | null = null;
  let field: "bullet" | "narration" | "board" | "kicker" | "title" | "" = "";
  const flush = () => {
    if (slide && slide.title) out.slides.push(slide);
    slide = null;
    field = "";
  };
  for (const line of raw.split(/\r?\n/)) {
    const clean = line.replace(/^[\s>#*]+/, "").trim();
    if (!clean) continue;
    const upper = clean.toUpperCase();
    if (upper === "SLIDE" || upper.startsWith("SLIDE ") || upper === "SLIDE:") {
      flush();
      slide = { kicker: "", title: "", bullets: [], narration: "" };
      continue;
    }
    if (upper.startsWith("END SLIDE")) {
      flush();
      continue;
    }
    const labelled = /^([A-Z][A-Z ]{2,14})\s*:\s*(.*)$/.exec(clean);
    if (labelled) {
      const key = labelled[1].trim();
      const value = labelled[2].trim();
      if (key === "TITLE" && !slide) out.title = value.slice(0, 160);
      else if (key === "OBJECTIVE" || key === "OBJECTIVES") out.objectives.push(...value.split(/[;•]/).map((item) => item.trim()).filter(Boolean));
      else if (slide) {
        if (key === "KICKER") slide.kicker = value.slice(0, 40);
        else if (key === "TITLE") slide.title = value.slice(0, 140);
        else if (key === "NARRATE" || key === "NARRATION") {
          slide.narration = (slide.narration ? `${slide.narration} ` : "") + value;
          field = "narration";
        } else if (key === "BOARD" && !/^(none|n\/a|-)$/i.test(value)) {
          slide.board = value.slice(0, 120);
          field = "board";
        }
      }
      continue;
    }
    if (!slide) continue;
    if (/^[-*•]/.test(clean)) {
      slide.bullets.push(clean.replace(/^[-*•]\s*/, "").slice(0, 240));
      field = "bullet";
    } else if (field === "narration") slide.narration = `${slide.narration} ${clean}`.slice(0, 900);
    else if (field === "board" && slide.board) slide.board = `${slide.board} ${clean}`.slice(0, 120);
    else if (!slide.title) slide.title = clean.slice(0, 140);
    else slide.bullets.push(clean.slice(0, 240));
  }
  flush();
  return { ...out, objectives: out.objectives.slice(0, 5) };
}

function parseClassroomText(raw: string): Classroom {
  const classroom: Classroom = { questions: [], quiz: [], homework: [], closing: "" };
  const questions: NonNullable<Classroom["questions"]> = [];
  const quiz: NonNullable<Classroom["quiz"]> = [];
  const homework: string[] = [];
  let question: { student?: unknown; question?: unknown; teacher?: unknown } | null = null;
  let item: { question?: unknown; options?: unknown; answer?: unknown; why?: unknown } | null = null;
  const closeQuestion = () => {
    if (question && question.question && question.teacher) questions.push(question);
    question = null;
  };
  const closeItem = () => {
    if (item && item.question && Array.isArray(item.options) && item.options.length >= 2) quiz.push(item);
    item = null;
  };
  for (const line of raw.split(/\r?\n/)) {
    const clean = line.replace(/^[\s>#*]+/, "").trim();
    if (!clean) continue;
    const upper = clean.toUpperCase();
    if (upper === "QUESTION" || upper === "QUESTION:") {
      closeQuestion();
      question = {};
      continue;
    }
    if (upper.startsWith("END QUESTION")) {
      closeQuestion();
      continue;
    }
    if (upper === "QUIZ" || upper === "QUIZ:") {
      closeQuestion();
      closeItem();
      item = { options: [] };
      continue;
    }
    if (upper.startsWith("END QUIZ")) {
      closeItem();
      continue;
    }
    const labelled = /^([A-Z][A-Z ]{2,14})\s*:\s*(.*)$/.exec(clean);
    if (labelled) {
      const key = labelled[1].trim();
      const value = labelled[2].trim();
      if (key === "STUDENT" && question) question.student = value;
      else if (key === "ASK" && question) question.question = value;
      else if (key === "ANSWER" && question) question.teacher = value;
      else if (key === "ASK" && item) item.question = value;
      else if (key === "OPTION" && item && Array.isArray(item.options)) item.options.push(value);
      else if (key === "RIGHT" && item) item.answer = Number(value) - 1;
      else if (key === "WHY" && item) item.why = value;
      else if (key === "HOMEWORK") homework.push(value);
      else if (key === "CLOSING") classroom.closing = value;
      continue;
    }
    if (question && !question.teacher && question.question) question.teacher = `${String(question.teacher ?? "")} ${clean}`.trim();
    else if (item && item.question && item.why) item.why = `${String(item.why)} ${clean}`.trim();
  }
  closeQuestion();
  closeItem();
  return { ...classroom, questions, quiz, homework };
}

type Classroom = {
  questions?: { student?: unknown; question?: unknown; teacher?: unknown }[];
  quiz?: { question?: unknown; options?: unknown; answer?: unknown; why?: unknown }[];
  homework?: unknown;
  closing?: unknown;
};

export async function buildLesson(input: {
  topic: string;
  level?: string;
  minutes?: number;
  language?: string;
  /** a style id from src/class/themes.ts, or empty: the topic then picks one, deterministically */
  theme?: string;
  signal?: AbortSignal;
}): Promise<Lesson | { ok: false; error: string }> {
  const topic = input.topic.trim().slice(0, 600);
  if (topic.length < 4) return { ok: false, error: "Say what the class is about (a topic, or a document you paste)." };
  const level: Level = LEVELS.includes(input.level as Level) ? (input.level as Level) : "beginner";
  const minutes = [10, 20, 30, 45].includes(Number(input.minutes)) ? Number(input.minutes) : 20;
  const language = LANGS.some((entry) => entry.id === input.language) ? (input.language as string) : "darija";
  const slidesWanted = minutes <= 10 ? 5 : minutes <= 20 ? 7 : minutes <= 30 ? 9 : 11;
  /* the look is decided before the outline is written, because it is the person's choice when they
     made one and the subject's otherwise — never a colour nobody asked for */
  const theme: DeckTheme = input.theme ? findTheme(input.theme) : themeFor(topic);
  const started = Date.now();
  const models: string[] = [];

  const outlinePrompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `You build one lesson for a ${level} learner that lasts ${minutes} minutes, in ${minutes <= 10 ? "about " : ""}${slidesWanted} slides. ` +
        `Write in this language: ${ruleFor(language)}\n` +
        "Answer with JSON only, no commentary:\n" +
        '{"title":"the lesson title","objectives":["3 to 5 things the learner can do after"],"slides":[{"kicker":"a 2-4 word label","title":"the slide title","bullets":["3 to 5 short points, each a fact or a step, never a heading alone"],"narration":"what the teacher says out loud over this slide, 2 to 4 sentences, spoken language, no markdown","board":"a tiny thing to sketch: a formula, a timeline, a diagram in words"}]}\n' +
        `First slide opens the lesson, the last one closes it with what to remember. Every bullet carries a real fact, number or example — no "introduction", no "conclusion", no filler. One idea per slide. If the topic is broad, cut it: better 7 sharp slides than 11 vague ones.`,
    },
    { role: "user", content: `Topic: ${topic}` },
  ];

  const outline = await askJson<Outline>(outlinePrompt, { temperature: 0.6, maxTokens: 3600, signal: input.signal, models });
  const fromJson: Slide[] = (outline?.slides ?? [])
    .map((slide) => ({
      kicker: text(slide.kicker, 40) || "Lesson",
      title: text(slide.title, 140),
      bullets: list(slide.bullets, 5, 240),
      narration: text(slide.narration, 900),
      board: text(slide.board, 120) || undefined,
    }))
    .filter((slide) => slide.title && (slide.bullets.length || slide.narration))
    .slice(0, 12);

  let slides = fromJson;
  let lessonTitle = text(outline?.title, 160);
  let objectives = list(outline?.objectives, 5, 220);

  if (slides.length < 3) {
    /* the flat format, same content, nothing to mis-parse */
    const plainPrompt: ChatMessage[] = [
      {
        role: "system",
        content:
          `Build one lesson for a ${level} learner, ${minutes} minutes, about ${slidesWanted} slides. Language: ${ruleFor(language)}\n` +
          "Reply in exactly this flat format and nothing else — no JSON, no fences, no commentary:\n" +
          "TITLE: the lesson title\nOBJECTIVE: one thing the learner can do after\nOBJECTIVE: another\n" +
          "SLIDE\nKICKER: 2-4 words\nTITLE: the slide title\n- a fact, number or step\n- another\n- another\nBOARD: one thing to sketch, or none\nNARRATE: 2 to 4 spoken sentences the teacher says\nEND SLIDE\n" +
          "Repeat the SLIDE block for each slide. Every bullet must carry a real fact, number or example. No filler, no 'introduction' slide.",
      },
      { role: "user", content: `Topic: ${topic}` },
    ];
    const plain = await routeChatComplete("auto", plainPrompt, { temperature: 0.5, maxTokens: 3200, signal: input.signal });
    models.push(plain.model);
    const parsed = parseSlidesText(plain.content);
    if (parsed.slides.length > slides.length) {
      slides = parsed.slides.slice(0, 12);
      lessonTitle = lessonTitle || parsed.title;
      objectives = parsed.objectives;
    }
  }

  if (slides.length < 3) return { ok: false, error: "The model did not return a usable lesson. Try again, or make the topic narrower." };

  const classroomPrompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `You are the classroom around a lesson titled "${text(outline?.title, 140) || topic}" for a ${level} learner. Language: ${ruleFor(language)}\n` +
        `The slides are:\n${slides.map((slide, index) => `${index + 1}. ${slide.title} — ${slide.bullets.join("; ")}`).join("\n")}\n\n` +
        "Answer with JSON only:\n" +
        '{"questions":[{"student":"a first name and one trait, e.g. Salma (never used a spreadsheet before)","question":"the question that learner really asks, about a concrete point","teacher":"the teacher\'s answer, 2-4 sentences, plain language, with the number or the step"}],"quiz":[{"question":"one question that tests understanding, not memory of the wording","options":["4 short options, exactly one right"],"answer":0,"why":"why that one is right and the tempting wrong one is wrong"}],"homework":["3 small things to do today"],"closing":"one sentence the teacher ends on"}\n' +
        `Exactly 4 questions from 4 different learners (one is a sceptic, one is lost, one is advanced, one asks "does this work in Morocco?") and 4 quiz questions. Every answer must be true for this lesson: invent nothing that the slides do not support.`,
    },
    { role: "user", content: `Build the classroom for: ${topic}` },
  ];

  let classroom: Classroom | null = null;
  try {
    classroom = await askJson<Classroom>(classroomPrompt, { temperature: 0.7, maxTokens: 2800, signal: input.signal, models });
  } catch {
    /* the classroom is a bonus: a lesson without it still teaches */
  }

  if (!classroom?.questions?.length && !classroom?.quiz?.length) {
    const plainPrompt: ChatMessage[] = [
      {
        role: "system",
        content:
          `You are the classroom around a lesson titled "${lessonTitle || topic}" for a ${level} learner. Language: ${ruleFor(language)}\n` +
          `The slides are:\n${slides.map((slide, index) => `${index + 1}. ${slide.title} — ${slide.bullets.join("; ")}`).join("\n")}\n\n` +
          "Reply in exactly this flat format and nothing else — no JSON, no fences:\n" +
          "QUESTION\nSTUDENT: a name and where they are (e.g. Salma, never used a spreadsheet)\nASK: the question that learner really asks\nANSWER: 2-4 sentences, plain language, with the number or the step\nEND QUESTION\n" +
          "(4 questions: a sceptic, someone lost, someone advanced, someone asking whether it works in Morocco)\n" +
          "QUIZ\nASK: a question that tests understanding\nOPTION: ...\nOPTION: ...\nOPTION: ...\nOPTION: ...\nRIGHT: 1-4 (which option is right)\nWHY: why that is right and the tempting wrong one is not\nEND QUIZ\n" +
          "(4 of those)\nHOMEWORK: one small thing to do today\nHOMEWORK: another\nCLOSING: one sentence to end on",
      },
      { role: "user", content: `Build the classroom for: ${topic}` },
    ];
    try {
      const plain = await routeChatComplete("auto", plainPrompt, { temperature: 0.7, maxTokens: 2800, signal: input.signal });
      models.push(plain.model);
      const parsed = parseClassroomText(plain.content);
      if ((parsed.questions?.length ?? 0) || (parsed.quiz?.length ?? 0)) classroom = parsed;
    } catch {
      /* no classroom, still a lesson */
    }
  }

  const questions: ClassQuestion[] = (classroom?.questions ?? [])
    .map((entry) => ({
      student: text(entry.student, 80) || "A learner",
      question: text(entry.question, 400),
      teacher: text(entry.teacher, 900),
    }))
    .filter((entry) => entry.question && entry.teacher)
    .slice(0, 6);

  const quiz: QuizItem[] = (classroom?.quiz ?? [])
    .map((entry) => {
      const options = list(entry.options, 4, 160);
      const answer = Number(entry.answer);
      return {
        question: text(entry.question, 400),
        options,
        answer: Number.isFinite(answer) && answer >= 0 && answer < options.length ? Math.floor(answer) : 0,
        why: text(entry.why, 600),
      };
    })
    .filter((entry) => entry.question && entry.options.length >= 2)
    .slice(0, 6);

  const lesson: Lesson = {
    ok: true,
    topic,
    level,
    minutes,
    language,
    theme: theme.id,
    title: lessonTitle || topic,
    objectives,
    slides,
    questions,
    quiz,
    homework: list(classroom?.homework, 4, 220),
    closing: text(classroom?.closing, 300),
    ms: Date.now() - started,
    models,
    deckHtml: "",
  };
  lesson.deckHtml = lessonToHtml(lesson);
  return lesson;
}

/** The offline classroom: one HTML file, arrow keys, narration read out loud by the browser,
    the classroom's quiz as scenes, answers revealed on click. No external asset, so it also
    plays from a downloaded file. */
export function lessonToHtml(lesson: Lesson): string {
  const theme = findTheme(lesson.theme);
  const scenes: Record<string, unknown>[] = [
    ...lesson.slides.map((slide) => ({ type: "slide", ...slide })),
    ...lesson.quiz.map((item, index) => ({ type: "quiz", index: index + 1, ...item })),
    ...(lesson.homework.length || lesson.closing
      ? [{ type: "end", homework: lesson.homework, closing: lesson.closing || "End of the class." }]
      : []),
  ];
  const data = JSON.stringify({ title: lesson.title, meta: `${lesson.level} · ${lesson.minutes} min · ${lesson.language}`, scenes }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="${escapeHtml(lesson.language === "ar" ? "ar" : lesson.language === "fr" ? "fr" : "en")}" dir="${lesson.language === "ar" ? "rtl" : "ltr"}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(lesson.title)}</title>
<style>
  :root { color-scheme: ${theme.bg.startsWith("#f") || theme.bg.startsWith("#e") ? "light" : "dark"}; ${themeVars(theme)} }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--ink);
    font: 16px/1.6 var(--body); display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-bottom: 1px solid var(--panel-edge); font-size: 13px; color: var(--ink-soft); }
  header strong { color: var(--ink); font-size: 14px; font-family: var(--head); }
  header .grow { flex: 1; }
  header button { background: var(--panel); color: var(--ink); border: 1px solid var(--panel-edge); border-radius: 10px; padding: 7px 12px; font: inherit; font-size: 13px; cursor: pointer; min-height: 36px; }
  header button[aria-pressed="true"] { background: var(--accent-soft); border-color: var(--accent); color: var(--ink); }
  main { flex: 1; display: grid; place-items: center; padding: 22px; }
  .slide { width: min(1000px, 100%); background: var(--panel); border: 1px solid var(--panel-edge); border-radius: 20px; padding: clamp(20px, 4vw, 44px); box-shadow: 0 24px 60px rgba(0,0,0,.18); }
  .kicker { display: inline-block; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); border: 1px solid var(--accent); background: var(--accent-soft); border-radius: 999px; padding: 4px 10px; }
  h1 { font-family: var(--head); font-weight: var(--weight); font-size: clamp(24px, 4.2vw, 40px); line-height: 1.15; margin: 14px 0 18px; letter-spacing: -.02em; }
  ul { margin: 0; padding-left: 22px; }
  li { margin: 10px 0; font-size: clamp(15px, 1.8vw, 19px); color: var(--ink); }
  li::marker { color: var(--accent); }
  .board { margin-top: 20px; border-left: 3px solid var(--board-edge); background: var(--board); color: var(--board-ink); padding: 10px 14px; border-radius: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13.5px; }
  .narration { margin-top: 20px; padding-top: 16px; border-top: 1px dashed var(--panel-edge); color: var(--ink-soft); font-size: 14px; line-height: 1.65; }
  .narration[hidden] { display: none; }
  footer { display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-top: 1px solid var(--panel-edge); }
  footer button { background: var(--panel); color: var(--ink); border: 1px solid var(--panel-edge); border-radius: 10px; padding: 9px 14px; font: inherit; cursor: pointer; min-height: 42px; }
  footer button:disabled { opacity: .45; cursor: default; }
  .bar { flex: 1; height: 4px; background: var(--panel-edge); border-radius: 99px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); width: 0; transition: width .25s ease; }
  .count { font-size: 12.5px; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
  .quiz { display: grid; gap: 8px; margin-top: 10px; }
  .quiz button { text-align: left; background: var(--bg); color: var(--ink); border: 1px solid var(--panel-edge); border-radius: 10px; padding: 11px 14px; font: inherit; font-size: 15px; cursor: pointer; }
  .quiz button[data-state="right"] { border-color: var(--accent); background: var(--accent-soft); }
  .quiz button[data-state="wrong"] { border-color: #8a3b3b; background: #2a1414; }
  .why { margin-top: 10px; color: var(--board-ink); font-size: 14px; }
  .end { margin-top: 12px; }
  body[data-dir="rtl"] ul { padding-left: 0; padding-right: 22px; }
  body[data-dir="rtl"] .board { border-left: 0; border-right: 3px solid var(--board-edge); }
</style>
<header>
  <strong id="brand"></strong>
  <span id="meta"></span>
  <span class="grow"></span>
  <button id="notes" type="button" aria-pressed="true">Speaker notes</button>
  <button id="speak" type="button" aria-pressed="false">Read aloud</button>
</header>
<main><section class="slide" id="slide" aria-live="polite"></section></main>
<footer>
  <button id="prev" type="button">← Back</button>
  <span class="bar"><i id="fill"></i></span>
  <span class="count" id="count"></span>
  <button id="next" type="button">Next →</button>
</footer>
<script id="lesson" type="application/json">${data}</script>
<script>
  var lesson = JSON.parse(document.getElementById("lesson").textContent);
  var scenes = lesson.scenes, index = 0, showNotes = true, speakOn = false;
  var el = document.getElementById("slide");
  document.getElementById("brand").textContent = lesson.title;
  document.getElementById("meta").textContent = lesson.meta;
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function draw() {
    var scene = scenes[index] || { type: "slide", title: "End", bullets: [] };
    var html = "";
    if (scene.type === "quiz") {
      html += '<span class="kicker">Check ' + scene.index + "</span><h1>" + esc(scene.question) + "</h1>";
      html += '<div class="quiz">' + scene.options.map(function (option, i) {
        return '<button type="button" data-i="' + i + '">' + esc(option) + "</button>";
      }).join("") + "</div>";
      html += '<div class="why" hidden>' + esc(scene.why || "") + "</div>";
    } else if (scene.type === "end") {
      html += '<span class="kicker">Done</span><h1>' + esc(scene.closing) + "</h1>";
      if (scene.homework && scene.homework.length) {
        html += '<div class="end"><strong>To do today</strong><ul>' + scene.homework.map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul></div>";
      }
    } else {
      html += '<span class="kicker">' + esc(scene.kicker) + "</span><h1>" + esc(scene.title) + "</h1>";
      if (scene.bullets && scene.bullets.length) html += "<ul>" + scene.bullets.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>";
      if (scene.board) html += '<div class="board">✎ ' + esc(scene.board) + "</div>";
      if (scene.narration) html += '<div class="narration"' + (showNotes ? "" : " hidden") + "><strong>Teacher:</strong> " + esc(scene.narration) + "</div>";
    }
    el.innerHTML = html;
    if (scene.type === "quiz") {
      var why = el.querySelector(".why");
      Array.prototype.forEach.call(el.querySelectorAll(".quiz button"), function (button) {
        button.onclick = function () {
          var chosen = Number(button.getAttribute("data-i"));
          Array.prototype.forEach.call(el.querySelectorAll(".quiz button"), function (other, i) {
            other.setAttribute("data-state", i === scene.answer ? "right" : i === chosen ? "wrong" : "");
          });
          why.hidden = false;
        };
      });
    }
    document.getElementById("count").textContent = (index + 1) + " / " + scenes.length;
    document.getElementById("fill").style.width = ((index + 1) / scenes.length) * 100 + "%";
    document.getElementById("prev").disabled = index === 0;
    document.getElementById("next").disabled = index === scenes.length - 1;
    if (speakOn) say(scene.type === "quiz" ? scene.question : scene.narration || scene.closing);
  }
  function say(text) {
    if (!text || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    var utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    speechSynthesis.speak(utter);
  }
  function move(step) {
    index = Math.min(scenes.length - 1, Math.max(0, index + step));
    draw();
  }
  document.getElementById("next").onclick = function () { move(1); };
  document.getElementById("prev").onclick = function () { move(-1); };
  document.getElementById("notes").onclick = function () {
    showNotes = !showNotes;
    this.setAttribute("aria-pressed", String(showNotes));
    draw();
  };
  document.getElementById("speak").onclick = function () {
    speakOn = !speakOn;
    this.setAttribute("aria-pressed", String(speakOn));
    this.textContent = speakOn ? "Stop reading" : "Read aloud";
    if (speakOn) say(scenes[index].narration || scenes[index].question || scenes[index].closing);
    else if (window.speechSynthesis) speechSynthesis.cancel();
  };
  document.addEventListener("keydown", function (event) {
    if (event.key === "ArrowRight" || event.key === " " || event.key === "PageDown") { event.preventDefault(); move(1); }
    if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); move(-1); }
    if (event.key === "n") { document.getElementById("notes").click(); }
    if (event.key === "s") { document.getElementById("speak").click(); }
  });
  draw();
</script>
</html>`;
}
