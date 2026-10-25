import { askJson } from "@/agent/json";
import type { ChatMessage } from "@/router/engine";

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

export type Lesson = {
  ok: true;
  topic: string;
  level: string;
  minutes: number;
  language: string;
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
  signal?: AbortSignal;
}): Promise<Lesson | { ok: false; error: string }> {
  const topic = input.topic.trim().slice(0, 600);
  if (topic.length < 4) return { ok: false, error: "Say what the class is about (a topic, or a document you paste)." };
  const level: Level = LEVELS.includes(input.level as Level) ? (input.level as Level) : "beginner";
  const minutes = [10, 20, 30, 45].includes(Number(input.minutes)) ? Number(input.minutes) : 20;
  const language = LANGS.some((entry) => entry.id === input.language) ? (input.language as string) : "darija";
  const slidesWanted = minutes <= 10 ? 5 : minutes <= 20 ? 7 : minutes <= 30 ? 9 : 11;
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
  const slides: Slide[] = (outline?.slides ?? [])
    .map((slide) => ({
      kicker: text(slide.kicker, 40) || "Lesson",
      title: text(slide.title, 140),
      bullets: list(slide.bullets, 5, 240),
      narration: text(slide.narration, 900),
      board: text(slide.board, 120) || undefined,
    }))
    .filter((slide) => slide.title && (slide.bullets.length || slide.narration))
    .slice(0, 12);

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
    title: text(outline?.title, 160) || topic,
    objectives: list(outline?.objectives, 5, 220),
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
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: #0b1220; color: #eaf0f7;
    font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-bottom: 1px solid #22304a; font-size: 13px; color: #8fa3bf; }
  header strong { color: #eaf0f7; font-size: 14px; }
  header .grow { flex: 1; }
  header button { background: #17233a; color: #eaf0f7; border: 1px solid #2b3c5a; border-radius: 10px; padding: 7px 12px; font: inherit; font-size: 13px; cursor: pointer; min-height: 36px; }
  header button[aria-pressed="true"] { background: #1f6f4f; border-color: #2c8f66; }
  main { flex: 1; display: grid; place-items: center; padding: 22px; }
  .slide { width: min(1000px, 100%); background: linear-gradient(180deg, #111d31, #0d1728); border: 1px solid #24344f; border-radius: 20px; padding: clamp(20px, 4vw, 44px); box-shadow: 0 24px 60px rgba(0,0,0,.35); }
  .kicker { display: inline-block; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #6fd3a0; border: 1px solid #24513c; background: #10241b; border-radius: 999px; padding: 4px 10px; }
  h1 { font-size: clamp(24px, 4.2vw, 40px); line-height: 1.15; margin: 14px 0 18px; letter-spacing: -.02em; }
  ul { margin: 0; padding-left: 22px; }
  li { margin: 10px 0; font-size: clamp(15px, 1.8vw, 19px); color: #d7e3f2; }
  li::marker { color: #6fd3a0; }
  .board { margin-top: 20px; border-left: 3px solid #f0c264; background: #1a1710; color: #f0d9a6; padding: 10px 14px; border-radius: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13.5px; }
  .narration { margin-top: 20px; padding-top: 16px; border-top: 1px dashed #24344f; color: #8fa3bf; font-size: 14px; line-height: 1.65; }
  .narration[hidden] { display: none; }
  footer { display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-top: 1px solid #22304a; }
  footer button { background: #1c2b45; color: #eaf0f7; border: 1px solid #2b3c5a; border-radius: 10px; padding: 9px 14px; font: inherit; cursor: pointer; min-height: 42px; }
  footer button:disabled { opacity: .45; cursor: default; }
  .bar { flex: 1; height: 4px; background: #16223a; border-radius: 99px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: #6fd3a0; width: 0; transition: width .25s ease; }
  .count { font-size: 12.5px; color: #8fa3bf; font-variant-numeric: tabular-nums; }
  .quiz { display: grid; gap: 8px; margin-top: 10px; }
  .quiz button { text-align: left; background: #14203a; color: #d7e3f2; border: 1px solid #24344f; border-radius: 10px; padding: 11px 14px; font: inherit; font-size: 15px; cursor: pointer; }
  .quiz button[data-state="right"] { border-color: #2c8f66; background: #10291f; }
  .quiz button[data-state="wrong"] { border-color: #8a3b3b; background: #2a1414; }
  .why { margin-top: 10px; color: #f0d9a6; font-size: 14px; }
  .end { margin-top: 12px; }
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
