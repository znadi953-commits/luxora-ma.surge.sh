"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/* /learn — write a goal, get a path with real links in it.

   The path is not generated prose: the server reads five free curricula and picks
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

  const storageKey = path ? keyOf(path) : "";

  useEffect(() => {
    if (storageKey) setDone(read(storageKey).done);
  }, [storageKey]);

  const toggle = (url: string) => {
    if (!storageKey) return;
    const next = done.includes(url) ? done.filter((item) => item !== url) : [...done, url];
    setDone(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ done: next } satisfies Saved));
    } catch {
      /* a browser with storage off still gets the ticks for this visit */
    }
  };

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
        {busy ? <p className="zl-hint">Reading five repositories — the first plan of the hour is the slow one, the rest are instant.</p> : null}
        {error ? <p className="zl-error">{error}</p> : null}
      </section>

      {path ? (
        <>
          <section className="zl-summary">
            <div>
              <h2>{path.goal}</h2>
              <p>
                about <b>{Math.round(path.totalHours)}h</b> · <b>{path.days}</b> study days at {path.minutesPerDay} min · <b>{path.weeks}</b> week
                {path.weeks === 1 ? "" : "s"} · {path.sources.filter((source) => source.ok).length}/5 sources answered in {path.took} ms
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
                        <button type="button" className="zl-tick" aria-label={isDone ? "Mark as not done" : "Mark as done"} onClick={() => toggle(step.url)} data-on={isDone}>
                          {isDone ? "✓" : ""}
                        </button>
                        <div>
                          <a href={step.url} target={step.source === "site" ? undefined : "_blank"} rel="noopener noreferrer">
                            {step.title}
                          </a>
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
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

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
    </main>
  );
}
