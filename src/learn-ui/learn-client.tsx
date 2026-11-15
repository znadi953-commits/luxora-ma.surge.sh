"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { cardState, isDue, loadCards, mastery, meetStep, review, reviewQueue, saveCards, type Card, type Grade } from "@/learn/mastery";

import { mapSvg, type LearningMap } from "@/learn/draw";

/* /learn — write a goal, get a path with real links in it.

   The path is not generated prose: the server reads seven free curricula and picks
   the pages that answer the goal, and each step shows the words that pulled it
   in. Ticking a step is kept in this browser, so the page can be closed and come
   back to. Copy and download turn the whole thing into a checklist the learner
   can keep. */

type Step = { title: string; url: string; source: string; sourceLabel: string; note?: string; hours: number; hits: string[] };
type Stage = { id: string; title: string; why: string; hours: number; steps: Step[] };
type Path = {
  goal: string;
  level: string;
  minutesPerDay: number;
  stages: Stage[];
  totalHours: number;
  days: number;
  weeks: number;
  schedule: { week: number; hours: number; steps: { title: string; url: string; stage: string }[] }[];
  keywords: string[];
  unknown: string[];
  sources: { id: string; label: string; ok: boolean; used: number; home: string }[];
  note?: string;
  took: number;
};

type LessonSection = { heading: string; body: string; example?: string };
type Lesson = {
  title: string;
  promise: string;
  minutes: number;
  sections: LessonSection[];
  exercise: string;
  check: string[];
  recap: string[];
  next: string;
};
type Written = { id: string; goal: string; topic: string; sourceTitle: string; sourceUrl: string; lesson: Lesson; again?: boolean; wrote?: boolean; saved?: boolean; model?: string };
type Shelf = { id: string; goal: string; topic: string; title: string; minutes: number; createdAt: string };

const GOALS = ["backend developer", "frontend developer", "system design interview", "AI engineer", "devops", "databases from scratch", "security", "game engine"];
const DAY = [30, 60, 120, 240];

type Saved = { done: string[] };

function keyOf(path: Path): string {
  return `zn.learn.${path.goal.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
}

function read(key: string): Saved {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Saved) : null;
    return { done: Array.isArray(parsed?.done) ? parsed!.done : [] };
  } catch {
    return { done: [] };
  }
}

export function LearnClient() {
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState("beginner");
  const [minutes, setMinutes] = useState(60);
  const [path, setPath] = useState<Path | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const [lesson, setLesson] = useState<Written | null>(null);
  const [writing, setWriting] = useState(""); // the step being written
  const [lessonError, setLessonError] = useState("");
  const [shelf, setShelf] = useState<Shelf[]>([]);
  const [step, setStep] = useState<{ title: string; url: string; sourceLabel: string; note?: string } | null>(null);
  const [tab, setTab] = useState<"map" | "lesson">("map");
  const [map, setMap] = useState<{
    id: string;
    map: LearningMap;
    drawn?: string;
    /* the same map as an editable draw.io document (src/learn/drawio.ts) */
    drawio?: { url: string | null; size: number; trimmed: boolean };
  } | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [mapNote, setMapNote] = useState("");
  /* what you keep: one card per finished step, with the date it comes back (src/learn/mastery.ts) */
  const [cards, setCards] = useState<Card[]>([]);

  const storageKey = path ? keyOf(path) : "";

  useEffect(() => {
    if (storageKey) setDone(read(storageKey).done);
  }, [storageKey]);

  useEffect(() => {
    setCards(loadCards());
  }, []);

  const toggle = (url: string, title = "") => {
    if (!storageKey || !path) return;
    const on = !done.includes(url);
    const next = on ? [...done, url] : done.filter((item) => item !== url);
    setDone(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ done: next } satisfies Saved));
    } catch {
      /* a browser with storage off still gets the ticks for this visit */
    }
    /* a finished step is something to remember, so it joins the review queue due tomorrow */
    const queue = meetStep(cards, { id: url, pathId: keyOf(path), title: title || url, url }, on);
    setCards(queue);
    saveCards(queue);
  };

  const answer = (card: Card, grade: Grade) => {
    const next = cards.map((item) => (item.id === card.id ? review(item, grade) : item));
    setCards(next);
    saveCards(next);
  };

  const myCards = path ? reviewQueue(cards, keyOf(path)) : [];
  const dueNow = myCards.filter((card) => isDue(card));

  /* ----- lessons: a step turned into something to read, not a link to someone's repository ----- */

  const loadShelf = useCallback(async () => {
    try {
      const response = await fetch("/api/learn/lesson", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { lessons?: Shelf[] };
      setShelf(Array.isArray(data.lessons) ? data.lessons : []);
    } catch {
      /* the shelf is a convenience; the path still works without it */
    }
  }, []);

  useEffect(() => {
    void loadShelf();
  }, [loadShelf]);

  const writeLesson = useCallback(
    async (step: { title: string; url: string; sourceLabel: string; note?: string }, targetGoal: string, refresh = false) => {
      setWriting(step.title);
      setLessonError("");
      try {
        const response = await fetch("/api/learn/lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            goal: targetGoal,
            topic: step.title,
            level,
            sourceTitle: step.sourceLabel,
            sourceUrl: step.url,
            sourceNote: step.note,
            minutesPerDay: minutes,
            refresh,
          }),
        });
        const data = (await response.json()) as Written & { error?: string };
        if (!response.ok) {
          setLessonError(data.error ?? "The lesson did not come back — try again.");
          return;
        }
        setLesson(data);
        void loadShelf();
      } catch (error) {
        setLessonError(error instanceof Error ? error.message : "The lesson did not come back — try again.");
      } finally {
        setWriting("");
      }
    },
    [level, minutes, loadShelf],
  );

  const openShelf = useCallback(async (id: string) => {
    setWriting("shelf");
    setLessonError("");
    try {
      const response = await fetch(`/api/learn/lesson/${id}`, { cache: "no-store" });
      const data = (await response.json()) as Written & { error?: string };
      if (!response.ok) {
        setLessonError(data.error ?? "That lesson is not here any more.");
        return;
      }
      setLesson(data);
    } catch {
      setLessonError("That lesson did not load — try again.");
    } finally {
      setWriting("");
    }
  }, []);

  /* ----- the step, inside Zin: a map first, then the lesson. No tab leaves the studio. ----- */

  const drawMap = useCallback(
    async (
      target: { title: string; url: string; sourceLabel: string; note?: string },
      targetGoal: string,
      around?: { stage: string; before: string[]; after: string[] },
    ) => {
      setMapBusy(true);
      setMapNote("");
      setMap(null);
      try {
        const response = await fetch("/api/learn/map", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ goal: targetGoal, topic: target.title, level, note: target.note, ...around }),
        });
        const data = (await response.json()) as {
          id?: string;
          map?: LearningMap | null;
          note?: string;
          drawn?: string;
          error?: string;
          drawio?: { url: string | null; size: number; trimmed: boolean };
        };
        if (!response.ok) {
          setMapNote(data.error ?? "The map did not come back.");
          return;
        }
        if (!data.map) {
          setMapNote(data.note ?? "The map did not come back — the lesson is on the other tab.");
          return;
        }
        setMap({ id: data.id ?? "", map: data.map, drawn: data.drawn, drawio: data.drawio });
      } catch (error) {
        setMapNote(error instanceof Error ? error.message : "The map did not come back.");
      } finally {
        setMapBusy(false);
      }
    },
    [level],
  );

  const openStep = useCallback(
    (
      target: { title: string; url: string; sourceLabel: string; note?: string },
      targetGoal: string,
      where: "map" | "lesson",
      around?: { stage: string; before: string[]; after: string[] },
    ) => {
      setStep(target);
      setTab(where);
      setLesson(null);
      setMap(null);
      setLessonError("");
      if (where === "map") void drawMap(target, targetGoal, around);
      else void writeLesson(target, targetGoal);
    },
    [drawMap, writeLesson],
  );

  const lessonMarkdown = useCallback((written: Written): string => {
    const lines = [`# ${written.lesson.title}`, "", written.lesson.promise ? `> ${written.lesson.promise}` : "", `**Goal:** ${written.goal}`, ""];
    for (const section of written.lesson.sections) {
      lines.push(`## ${section.heading}`, "", section.body, "");
      if (section.example) lines.push("```", section.example, "```", "");
    }
    if (written.lesson.exercise) lines.push("## Do this now", "", written.lesson.exercise, "");
    if (written.lesson.check.length) lines.push("## Check yourself", "", ...written.lesson.check.map((item, index) => `${index + 1}. ${item}`), "");
    if (written.lesson.recap.length) lines.push("## In three lines", "", ...written.lesson.recap.map((item) => `- ${item}`), "");
    if (written.lesson.next) lines.push("## Next", "", written.lesson.next, "");
    if (written.sourceTitle) lines.push("---", "", `Based on: ${written.sourceTitle}${written.sourceUrl ? ` — ${written.sourceUrl}` : ""}`);
    return lines.filter((line) => line !== undefined).join("\n");
  }, []);

  const total = useMemo(() => (path ? path.stages.reduce((sum, stage) => sum + stage.steps.length, 0) : 0), [path]);
  const percent = total ? Math.round((done.length / total) * 100) : 0;

  const build = useCallback(
    async (wanted?: string) => {
      const value = (wanted ?? goal).trim();
      if (value.length < 3) {
        setError("Write what you want to get good at — a few words is enough.");
        return;
      }
      setBusy(true);
      setError("");
      setPath(null);
      try {
        const answer = await fetch("/api/learn", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ goal: value, level, minutesPerDay: minutes }),
        });
        const data = (await answer.json()) as { path?: Path; text?: string; error?: string };
        if (!answer.ok || !data.path) throw new Error(data.error ?? "The path could not be built.");
        setPath(data.path);
        setText(data.text ?? "");
        setDone(read(keyOf(data.path)).done);
        window.history.replaceState(null, "", `/learn?goal=${encodeURIComponent(value)}`);
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "The path could not be built.");
      } finally {
        setBusy(false);
      }
    },
    [goal, level, minutes],
  );

  /* a shared link (/learn?goal=…) builds itself once */
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("goal");
    if (!wanted) return;
    setGoal(wanted);
    void build(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setDone([]);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* nothing to clear */
    }
  };

  const copy = async (value: string, note: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(note);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("Copy failed — select the text instead.");
    }
  };

  const download = () => {
    if (!path) return;
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${path.goal.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "path"}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <main className="zl-page">
      <header className="zl-head">
        <p className="zl-kicker">Learn · a real path, real links</p>
        <h1>What do you want to get good at?</h1>
        <p>
          Five free curricula — roadmap.sh, the awesome index, Build your own X, the System Design Primer and the OpenAI Cookbook — are read live and
          turned into one ordered path. Every step is a page that exists, the words that pulled it in are shown, and nothing is invented.
        </p>
      </header>

      <section className="zl-form">
        <div className="zl-row">
          <input
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void build();
            }}
            placeholder="backend developer · system design interview · build my own database"
            aria-label="What you want to get good at"
            maxLength={300}
          />
          <button type="button" onClick={() => void build()} disabled={busy}>
            {busy ? "Reading…" : "Build my path"}
          </button>
        </div>
        <div className="zl-controls">
          <label>
            Where you are
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="beginner">Starting out</option>
              <option value="intermediate">I know some of it</option>
              <option value="advanced">Sharpening what I have</option>
            </select>
          </label>
          <label>
            Minutes a day
            <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
              {DAY.map((value) => (
                <option key={value} value={value}>
                  {value} min
                </option>
              ))}
            </select>
          </label>
          <div className="zl-goals">
            {GOALS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setGoal(item);
                  void build(item);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        {busy ? <p className="zl-hint">Reading the free curricula — the first plan of the hour is the slow one, the rest are instant.</p> : null}
        {error ? <p className="zl-error">{error}</p> : null}
      </section>

      {path ? (
        <>
          <section className="zl-summary">
            <div>
              <h2>{path.goal}</h2>
              <p>
                about <b>{Math.round(path.totalHours)}h</b> · <b>{path.days}</b> study days at {path.minutesPerDay} min · <b>{path.weeks}</b> week
                {path.weeks === 1 ? "" : "s"} · {path.sources.filter((source) => source.ok).length}/{path.sources.length} sources answered in {path.took} ms
              </p>
              <p className="zl-why">
                Matched on: {path.keywords.length ? path.keywords.slice(0, 12).map((word) => <span key={word}>{word}</span>) : "everything about the goal — nothing specific"}
              </p>
              {path.note ? <p className="zl-note">{path.note}</p> : null}
            </div>
            <div className="zl-progress">
              <div className="zl-bar" aria-hidden="true">
                <i style={{ width: `${percent}%` }} />
              </div>
              <span>
                {done.length}/{total} done
              </span>
              <div className="zl-actions">
                <button type="button" onClick={() => void copy(text, "Path copied")}>
                  Copy
                </button>
                <button type="button" onClick={download}>
                  Download .md
                </button>
                <button type="button" onClick={reset}>
                  Reset
                </button>
              </div>
              {copied ? <span className="zl-copied">{copied}</span> : null}
            </div>
          </section>

          {/* what you keep — measured from the cards, not from how many pages you opened */}
          <section className="zl-remember" aria-label="What you remember">
            <div className="zl-remember-head">
              <div>
                <b>What you keep</b>
                <p>
                  {myCards.length
                    ? `${myCards.length} step${myCards.length === 1 ? "" : "s"} in the review queue · ${dueNow.length} due now · mastery ${mastery(myCards)}% — a card starts at the bottom rung and climbs as you answer it`
                    : "Tick a step below and it joins the review queue: it comes back tomorrow, then after 3 days, 7, 16, 35 and 75 — so a month later it is still yours."}
                </p>
              </div>
              <div className="zl-remember-bar" aria-hidden="true">
                <i style={{ width: `${mastery(myCards)}%` }} />
              </div>
            </div>
            {dueNow.length ? (
              <ul className="zl-due">
                {dueNow.slice(0, 3).map((card) => (
                  <li key={card.id}>
                    <span className="zl-due-title">{card.title}</span>
                    <span className="zl-due-state">{cardState(card)} · seen {card.reps}×</span>
                    <span className="zl-due-actions">
                      <button type="button" onClick={() => answer(card, "again")}>
                        Not really
                      </button>
                      <button type="button" onClick={() => answer(card, "good")}>
                        I remember
                      </button>
                      <button type="button" onClick={() => answer(card, "easy")}>
                        Easy
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : myCards.length ? (
              <p className="zl-next">
                Nothing due right now — the next card comes back <b>{cardState(myCards[0]!).replace("due ", "")}</b>.
              </p>
            ) : null}
          </section>

          <div className="zl-stages">
            {path.stages.map((stage) => (
              <section key={stage.id} className="zl-stage">
                <div className="zl-stage-head">
                  <h3>{stage.title}</h3>
                  <span>~{Math.round(stage.hours)}h</span>
                </div>
                <p>{stage.why}</p>
                <ul>
                  {stage.steps.map((step) => {
                    const isDone = done.includes(step.url);
                    return (
                      <li key={`${stage.id}:${step.url}`} data-done={isDone}>
                        <button type="button" className="zl-tick" aria-label={isDone ? "Mark as not done" : "Mark as done"} onClick={() => toggle(step.url, step.title)} data-on={isDone}>
                          {isDone ? "✓" : ""}
                        </button>
                        <div>
                          <button type="button" className="zl-step-open" onClick={() => {
                              const flat = path.stages.flatMap((one) => one.steps);
                              const at = flat.findIndex((one) => one.url === step.url && one.title === step.title);
                              openStep(step, path.goal, "map", {
                                stage: stage.title,
                                before: at > 0 ? flat.slice(Math.max(0, at - 2), at).map((one) => one.title) : [],
                                after: at >= 0 ? flat.slice(at + 1, at + 3).map((one) => one.title) : [],
                              });
                            }}>
                            {step.title} <span aria-hidden="true">→</span>
                          </button>
                          <p>
                            {step.sourceLabel}
                            {step.note ? ` · ${step.note}` : ""} · ~{step.hours}h
                            {step.hits.length ? (
                              <em>
                                {" "}
                                — matched {step.hits.slice(0, 3).join(", ")}
                              </em>
                            ) : null}
                          </p>
                          <button type="button" className="zl-lesson-btn" onClick={() => openStep(step, path.goal, "lesson")} disabled={Boolean(writing)}>
                            {writing === step.title ? "Writing the lesson…" : "Teach me this →"}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <section className="zl-lessons">
            <div className="zl-lessons-head">
              <h3>Lessons written for you</h3>
              <p>
                A step is a link. “Teach me this” turns one step into a lesson you read here — in your own language, with an example, an exercise and three
                questions — and a file you can keep and print. Saved to your account, so it is here tomorrow.
              </p>
            </div>
            {lessonError ? <p className="zl-error">{lessonError}</p> : null}
            {writing && !lesson ? <p className="zl-hint">Writing “{writing}” — a free model is answering, 20 to 60 seconds.</p> : null}
            {shelf.length ? (
              <ul className="zl-shelf">
                {shelf.map((one) => (
                  <li key={one.id}>
                    <button type="button" onClick={() => void openShelf(one.id)}>
                      <b>{one.title}</b>
                      <span>
                        {one.goal} · {one.minutes} min · {one.createdAt.slice(0, 10)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="zl-week">
            <h3>Week by week</h3>
            <ol>
              {path.schedule.map((week) => (
                <li key={week.week}>
                  <b>
                    Week {week.week} · {Math.round(week.hours)}h
                  </b>
                  <ul>
                    {week.steps.map((step) => (
                      <li key={`${week.week}:${step.url}`}>
                        <a href={step.url} target={step.url.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">
                          {step.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          <footer className="zl-sources">
            {path.sources.map((source) => (
              <a key={source.id} href={source.home} target="_blank" rel="noopener noreferrer" data-ok={source.ok}>
                {source.label} · {source.ok ? `${source.used} step${source.used === 1 ? "" : "s"}` : "unreachable"}
              </a>
            ))}
            {path.unknown.length ? <span>not found in any source: {path.unknown.join(", ")}</span> : null}
          </footer>
        </>
      ) : (
        <section className="zl-empty">
          <p>
            Try one: <b>“backend developer”</b> maps the whole server side, picks three things to rebuild and finds the design reading.{" "}
            <b>“build my own database”</b> goes straight to the from-scratch projects.
          </p>
        </section>
      )}

      {step ? (
        <div className="zl-reader" role="dialog" aria-modal="true" aria-label={step.title}>
          <div className="zl-reader-bar">
            <div className="zl-tabs">
              <button type="button" data-on={tab === "map"} onClick={() => { setTab("map"); if (!map && !mapBusy) void drawMap(step, path?.goal ?? ""); }}>
                The map
              </button>
              <button type="button" data-on={tab === "lesson"} onClick={() => { setTab("lesson"); if (!lesson) void writeLesson(step, path?.goal ?? ""); }}>
                The lesson
              </button>
            </div>
            <div>
              {tab === "map" && map?.id ? <a href={`/api/learn/map/${map.id}?svg=1`}>Download the drawing</a> : null}
              {tab === "map" && map?.id ? <a href={`/api/learn/map/${map.id}?drawio=1`}>Download .drawio</a> : null}
              {tab === "map" && map?.drawio?.url ? (
                <a href={map.drawio.url} target="_blank" rel="noopener noreferrer">
                  Edit it in draw.io ↗
                </a>
              ) : null}
              {tab === "lesson" && lesson?.id ? (
                <>
                  <a href={`/api/learn/lesson/${lesson.id}?format=md`}>Download .md</a>
                  <a href={`/api/learn/lesson/${lesson.id}?format=html`} target="_blank" rel="noopener noreferrer">
                    Print / PDF
                  </a>
                </>
              ) : null}
              {tab === "lesson" && lesson && !lesson.id ? (
                <button type="button" onClick={() => void copy(lessonMarkdown(lesson), "Lesson copied")}>
                  Copy the lesson
                </button>
              ) : null}
              <button type="button" onClick={() => setStep(null)}>
                Close
              </button>
            </div>
          </div>

          {tab === "map" ? (
            <div className="zl-paper">
              <h2>{step.title}</h2>
              <p className="zl-paper-sub">The shape of it, drawn by Zin — you read it here, you do not leave the site.</p>
              {mapBusy ? <p className="zl-hint">Drawing the map — a free model is answering, 10 to 30 seconds.</p> : null}
              {mapNote ? <p className="zl-error">{mapNote}</p> : null}
              {map ? (
                <>
                  {map.drawn === "path" ? (
                    <p className="zl-hint">The free models did not answer with a shape, so this is the real path around your step — nothing invented.</p>
                  ) : null}
                  {map.drawn === "list" ? <p className="zl-hint">The weakest free model wrote the list; Zin drew the columns around it.</p> : null}
                  <div className="zl-map" dangerouslySetInnerHTML={{ __html: mapSvg(map.map, { width: 940 }) }} />
                  {map.drawio ? (
                    <p className="zl-hint">
                      {map.drawio.url ? (
                        <>
                          This is a picture until you move something.{" "}
                          <a href={map.drawio.url} target="_blank" rel="noopener noreferrer">
                            Open the same map in draw.io
                          </a>{" "}
                          — every box is a real box there, you can rename it, drag it, add your own, and export
                          PNG or PDF when it says what you mean.
                          {map.drawio.trimmed
                            ? " The notes were left out of the link to keep it short; the .drawio file below has all of them."
                            : ""}{" "}
                          A link to draw.io is also a link that leaves Zin — the drawing above does not.
                        </>
                      ) : (
                        <>
                          This map is too big to travel in a link, so it comes as a file:{" "}
                          <a href={`/api/learn/map/${map.id}?drawio=1`}>download the .drawio</a> and open it in
                          draw.io. Every box in it is editable.
                        </>
                      )}
                    </p>
                  ) : null}
                  <ol className="zl-map-list">
                    {map.map.nodes.map((node) => (
                      <li key={node.id}>
                        <b>{node.label}</b>
                        {node.note ? <span> — {node.note}</span> : null}
                        <em>{map.map.groups[node.group] ?? ""}</em>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
              <footer className="zl-reader-foot">
                <span>
                  The step comes from <b>{step.sourceLabel}</b>.{" "}
                  <a href={step.url} target="_blank" rel="noopener noreferrer">
                    Open their page
                  </a>{" "}
                  — that one leaves Zin; the map above does not.
                </span>
                <button type="button" className="zl-switch" onClick={() => { setTab("lesson"); if (!lesson) void writeLesson(step, path?.goal ?? ""); }}>
                  Rather read it as a lesson →
                </button>
              </footer>
            </div>
          ) : (
            <article className="zl-reader-body">
              {writing && !lesson ? <p className="zl-hint">Writing “{step.title}” — 8 to 20 seconds.</p> : null}
              {lessonError ? <p className="zl-error">{lessonError}</p> : null}
              {lesson ? (
                <>
                  <h2>{lesson.lesson.title}</h2>
                  {lesson.lesson.promise ? <p className="zl-reader-promise">{lesson.lesson.promise}</p> : null}
                  <p className="zl-reader-meta">
                    {lesson.goal} · about {lesson.lesson.minutes} minutes{lesson.sourceTitle ? ` · on ${lesson.sourceTitle}` : ""}
                  </p>
                  {lesson.lesson.sections.map((one, index) => (
                    <section key={index}>
                      <h3>{one.heading}</h3>
                      {one.body.split(/\n{2,}/).map((part, partIndex) => (
                        <p key={partIndex}>{part}</p>
                      ))}
                      {one.example ? <pre>{one.example}</pre> : null}
                    </section>
                  ))}
                  {lesson.lesson.exercise ? (
                    <aside className="zl-reader-box">
                      <b>Do this now</b>
                      <p>{lesson.lesson.exercise}</p>
                    </aside>
                  ) : null}
                  {lesson.lesson.check.length ? (
                    <section>
                      <h3>Check yourself</h3>
                      <ol>
                        {lesson.lesson.check.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ol>
                    </section>
                  ) : null}
                  {lesson.lesson.recap.length ? (
                    <section>
                      <h3>In three lines</h3>
                      <ul>
                        {lesson.lesson.recap.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                  {lesson.lesson.next ? (
                    <section>
                      <h3>Next</h3>
                      <p>{lesson.lesson.next}</p>
                    </section>
                  ) : null}
                  <footer className="zl-reader-foot">
                    <span>
                      Zin writes the lesson; <b>{lesson.sourceTitle || step.sourceLabel}</b> keeps the credit.{" "}
                      <a href={step.url} target="_blank" rel="noopener noreferrer">
                        Their page
                      </a>
                    </span>
                    <button type="button" className="zl-switch" onClick={() => { setTab("map"); if (!map && !mapBusy) void drawMap(step, path?.goal ?? ""); }}>
                      ← See the map of it
                    </button>
                  </footer>
                </>
              ) : null}
            </article>
          )}
        </div>
      ) : null}
    </main>
  );
}
