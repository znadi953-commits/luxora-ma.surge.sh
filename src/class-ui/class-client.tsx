"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { DECK_THEMES } from "@/class/themes";

/* /class — a topic in, a classroom out: slides with the teacher's narration (read aloud by the
   browser, free), the questions the AI classmates ask, the quiz with the reason behind each
   answer, and the whole thing as one offline HTML file. The engine is src/class/lesson.ts. */

type Slide = { kicker: string; title: string; bullets: string[]; narration: string; board?: string };
type Question = { student: string; question: string; teacher: string };
type QuizItem = { question: string; options: string[]; answer: number; why: string };
type Lesson = {
  topic: string;
  title: string;
  level: string;
  minutes: number;
  language: string;
  objectives: string[];
  slides: Slide[];
  questions: Question[];
  quiz: QuizItem[];
  homework: string[];
  closing: string;
  ms: number;
  models: string[];
  deckHtml: string;
};

const LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

const LANGS = [
  { id: "darija", label: "Darija" },
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
  { id: "ar", label: "العربية" },
];

const IDEAS = [
  "Créer le site web d’un snack en un jour",
  "Instagram marketing l business sghir f Casablanca",
  "L'impôt w l'auto-entrepreneur f Morocco",
  "How DNS and HTTPS actually work",
  "Les bases de la comptabilité pour un café",
];

const speak = (text: string) => {
  if (!text || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.98;
  window.speechSynthesis.speak(utterance);
};

export function ClassClient() {
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("beginner");
  const [minutes, setMinutes] = useState(20);
  const [language, setLanguage] = useState("darija");
  /* the gallery at /class/themes links here with ?theme=… : the style a person clicked is the style
     the class is built in, and the picker below shows it is really selected */
  const [theme, setTheme] = useState("midnight");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("theme");
    if (wanted && DECK_THEMES.some((entry) => entry.id === wanted)) setTheme(wanted);
  }, []);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"deck" | "class" | "quiz">("deck");
  const [slideAt, setSlideAt] = useState(0);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [full, setFull] = useState(false);
  const [pptxBusy, setPptxBusy] = useState(false);

  const build = useCallback(async () => {
    if (!topic.trim()) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/class", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, level, minutes, language, theme }),
      });
      const data = (await response.json()) as Lesson & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The class failed (${response.status})`);
      setLesson(data);
      setSlideAt(0);
      setPicked({});
      setTab("deck");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setLesson(null);
    } finally {
      setBusy(false);
    }
  }, [topic, level, minutes, language]);

  const score = useMemo(() => {
    if (!lesson) return { right: 0, total: 0 };
    const answered = lesson.quiz.filter((_, index) => picked[index] !== undefined);
    const right = lesson.quiz.filter((item, index) => picked[index] === item.answer).length;
    return { right, total: answered.length };
  }, [lesson, picked]);

  /* the class as a real PowerPoint: one slide per scene, narration on each one */
  const downloadPptx = async () => {
    if (!lesson || pptxBusy) return;
    setPptxBusy(true);
    try {
      const response = await fetch("/api/class/pptx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lesson),
      });
      if (!response.ok) throw new Error(`The export failed (${response.status})`);
      const blob = await response.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${(lesson.title || "zin-class").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.pptx`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setPptxBusy(false);
    }
  };

  const deckUrl = useMemo(() => {
    if (!lesson) return "";
    return `data:text/html;charset=utf-8,${encodeURIComponent(lesson.deckHtml)}`;
  }, [lesson]);

  const slide = lesson?.slides[slideAt];

  return (
    <main className="zc-page">
      <div className="zc-head">
        <div>
          <h1>Class</h1>
          <p>
            Give a topic — or paste a document — and Zin builds the whole class: slides, a teacher who explains them out loud, AI classmates who
            ask the questions a real learner asks, and a quiz that explains each answer. One offline HTML file plays it anywhere.
          </p>
        </div>
      </div>

      <div className="zc-form">
        <textarea
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="De quoi parle le cours ? Créer le site web d’un snack en un jour…"
          rows={3}
          aria-label="What the class is about"
        />
        <div className="zc-row">
          <label>
            Level
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              {LEVELS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Length
            <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
              {[10, 20, 30, 45].map((value) => (
                <option key={value} value={value}>
                  {value} min
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              {LANGS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Style
            <select value={theme} onChange={(event) => setTheme(event.target.value)} data-testid="deck-theme">
              {DECK_THEMES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.nameAr} · {entry.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void build()} disabled={busy || !topic.trim()}>
            {busy ? "Building the class…" : "Build the class"}
          </button>
        </div>
        <div className="zc-ideas">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => setTopic(idea)}>
              {idea}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="zc-error">{error}</div>}

      {lesson && (
        <>
          <header className="zc-lesson">
            <div>
              <h2>{lesson.title}</h2>
              <p>
                {lesson.level} · {lesson.minutes} min · {lesson.language} · {lesson.slides.length} slides · {lesson.quiz.length} quiz ·{" "}
                {lesson.questions.length} classmates · {(lesson.ms / 1000).toFixed(0)} s
              </p>
            </div>
            <div className="zc-lesson-actions">
              <a href={deckUrl} download={`${lesson.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.html`}>
                Download the deck
              </a>
              <button type="button" onClick={() => void downloadPptx()} disabled={pptxBusy}>
                {pptxBusy ? "Building .pptx…" : "Download .pptx"}
              </button>
              <button type="button" onClick={() => setFull(true)}>
                Play full screen
              </button>
              <button type="button" onClick={() => speak(slide?.narration ?? "")}>
                🔊 Read this slide
              </button>
            </div>
          </header>

          {lesson.objectives.length > 0 && (
            <section className="zc-objectives">
              <h3>After this class you can</h3>
              <ul>
                {lesson.objectives.map((objective) => (
                  <li key={objective}>{objective}</li>
                ))}
              </ul>
            </section>
          )}

          <div className="zc-switch">
            <button type="button" data-on={tab === "deck"} onClick={() => setTab("deck")}>
              Slides ({lesson.slides.length})
            </button>
            <button type="button" data-on={tab === "class"} onClick={() => setTab("class")}>
              The classroom ({lesson.questions.length})
            </button>
            <button type="button" data-on={tab === "quiz"} onClick={() => setTab("quiz")}>
              Quiz ({lesson.quiz.length})
            </button>
          </div>

          {tab === "deck" && slide && (
            <div className="zc-deck">
              <nav aria-label="Slides">
                {lesson.slides.map((entry, index) => (
                  <button key={`${entry.title}-${index}`} type="button" data-on={index === slideAt} onClick={() => setSlideAt(index)}>
                    <span>{index + 1}</span>
                    {entry.title}
                  </button>
                ))}
              </nav>
              <article className="zc-slide">
                <span className="zc-kicker">{slide.kicker}</span>
                <h3>{slide.title}</h3>
                <ul>
                  {slide.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
                {slide.board && <div className="zc-board">✎ {slide.board}</div>}
                <div className="zc-narration">
                  <strong>Teacher</strong>
                  <p>{slide.narration}</p>
                  <button type="button" onClick={() => speak(slide.narration)}>
                    🔊 Listen
                  </button>
                </div>
                <div className="zc-nav">
                  <button type="button" onClick={() => setSlideAt((at) => Math.max(0, at - 1))} disabled={slideAt === 0}>
                    ← Back
                  </button>
                  <span>
                    {slideAt + 1} / {lesson.slides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSlideAt((at) => Math.min(lesson.slides.length - 1, at + 1))}
                    disabled={slideAt === lesson.slides.length - 1}
                  >
                    Next →
                  </button>
                </div>
              </article>
            </div>
          )}

          {tab === "class" && (
            <div className="zc-class">
              {lesson.questions.map((entry) => (
                <article key={entry.question}>
                  <div className="zc-student">
                    <span>{entry.student.slice(0, 1)}</span>
                    <strong>{entry.student}</strong>
                  </div>
                  <p className="zc-question">{entry.question}</p>
                  <p className="zc-teacher">
                    <strong>Teacher:</strong> {entry.teacher}
                  </p>
                  <button type="button" onClick={() => speak(entry.teacher)}>
                    🔊 Listen to the answer
                  </button>
                </article>
              ))}
              {lesson.closing && <p className="zc-closing">{lesson.closing}</p>}
            </div>
          )}

          {tab === "quiz" && (
            <div className="zc-quiz">
              <div className="zc-score">
                {score.right} / {lesson.quiz.length} right
                <small>{score.total ? `${score.total} answered` : "pick an answer for each question"}</small>
              </div>
              {lesson.quiz.map((item, index) => {
                const chosen = picked[index];
                return (
                  <article key={item.question}>
                    <h4>
                      {index + 1}. {item.question}
                    </h4>
                    <div className="zc-options">
                      {item.options.map((option, optionIndex) => {
                        const state = chosen === undefined ? "" : optionIndex === item.answer ? "right" : optionIndex === chosen ? "wrong" : "";
                        return (
                          <button
                            key={option}
                            type="button"
                            data-state={state}
                            onClick={() => setPicked((current) => ({ ...current, [index]: optionIndex }))}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                    {chosen !== undefined && <p className="zc-why">{item.why}</p>}
                  </article>
                );
              })}
              {lesson.homework.length > 0 && (
                <section className="zc-homework">
                  <h3>To do today</h3>
                  <ol>
                    {lesson.homework.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {full && lesson && (
        <div className="zc-full" role="dialog" aria-modal="true">
          <button type="button" className="zc-close" onClick={() => setFull(false)}>
            Close ✕
          </button>
          {/* the deck is written by a model: it runs in a sandbox like every other deck, so it can
              animate itself but cannot reach this page's session or its storage */}
          <iframe
            title={lesson.title}
            srcDoc={lesson.deckHtml}
            sandbox="allow-scripts allow-popups allow-downloads"
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </main>
  );
}
