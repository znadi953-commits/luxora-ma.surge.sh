"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { STEPS, STAGES, STORAGE_KEY, nextStep } from "@/learn/ai-path";

/* The path.
 *
 * Fifty small steps, in the order they actually help, each with a free resource and — where we have
 * one — a page on this site where the step is done rather than read. Progress is localStorage and
 * nothing else: no account, no server, no sync. A tracker that asks you to sign up before it can
 * remember that you read a page is not a tracker, it is a funnel.
 */

export function PathClient() {
  const [done, setDone] = useState<Set<number>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as number[]) : [];
      setDone(new Set(list.filter((value) => Number.isInteger(value))));
    } catch {
      /* storage off: the path still reads, it just forgets */
    }
    setLoaded(true);
  }, []);

  const toggle = (n: number) => {
    setDone((current) => {
      const next = new Set(current);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        /* full */
      }
      return next;
    });
  };

  const reset = () => {
    setDone(new Set());
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* full */
    }
  };

  const next = useMemo(() => nextStep(done), [done]);
  const percent = Math.round((done.size / STEPS.length) * 100);

  const shown = STEPS.filter((step) => (filter === "todo" ? !done.has(step.n) : filter === "done" ? done.has(step.n) : true));

  return (
    <main className="pa-page">
      <header className="pa-head">
        <div className="pa-head-copy">
          <span className="pa-kicker">50 steps · one sitting each · nothing paid</span>
          <h1>
            The AI path, <em>step by step.</em>
          </h1>
          <p>
            From “what is AI” to something you shipped. Every step is one action you can finish tonight, one free resource that teaches exactly
            that, and — where this site has the tool — the page where you do it instead of reading about it.
          </p>
        </div>
        <div className="pa-ring" data-testid="pa-ring">
          <svg viewBox="0 0 120 120" aria-hidden>
            <circle className="pa-ring-bg" cx="60" cy="60" r="52" />
            <circle className="pa-ring-fg" cx="60" cy="60" r="52" style={{ strokeDasharray: `${(percent / 100) * 327} 327` }} />
          </svg>
          <div className="pa-ring-text">
            <b>{percent}%</b>
            <span>
              {done.size} / {STEPS.length}
            </span>
          </div>
        </div>
      </header>

      <div className="pa-bar">
        <div className="pa-seg" role="group" aria-label="Which steps to show">
          {(
            [
              ["all", `All ${STEPS.length}`],
              ["todo", `To do ${STEPS.length - done.size}`],
              ["done", `Done ${done.size}`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {next ? (
          <p className="pa-next" data-testid="pa-next">
            <b>Next up · step {next.n}</b> {next.title} — {next.what}
          </p>
        ) : (
          <p className="pa-next pa-next--done">All fifty done. The last step is not a step: pick one problem and stay on it.</p>
        )}
        <button type="button" className="pa-reset" onClick={reset} disabled={!done.size}>
          Start over
        </button>
      </div>

      {loaded ? (
        <div className="pa-stages">
          {STAGES.map((stage) => {
            const rows = shown.filter((step) => step.stage === stage.id);
            if (!rows.length) return null;
            const total = STEPS.filter((step) => step.stage === stage.id).length;
            const finished = STEPS.filter((step) => step.stage === stage.id && done.has(step.n)).length;
            return (
              <section key={stage.id} className="pa-stage">
                <header className="pa-stage-head">
                  <b>{stage.label}</b>
                  <span>{stage.note}</span>
                  <i>
                    {finished}/{total}
                  </i>
                </header>
                <ol className="pa-steps">
                  {rows.map((step) => {
                    const isDone = done.has(step.n);
                    return (
                      <li key={step.n} className="pa-step" data-done={isDone ? "1" : "0"}>
                        <button type="button" className="pa-tick" aria-pressed={isDone} aria-label={`Mark step ${step.n} ${isDone ? "not done" : "done"}`} onClick={() => toggle(step.n)}>
                          {isDone ? "✓" : step.n}
                        </button>
                        <div className="pa-step-body">
                          <b>{step.title}</b>
                          <p>{step.what}</p>
                          <div className="pa-links">
                            {step.free ? (
                              <a href={step.free.href} target="_blank" rel="noreferrer noopener">
                                {step.free.label} ↗
                              </a>
                            ) : null}
                            {step.here ? (
                              <Link href={step.here.href} className="pa-here">
                                do it here · {step.here.label}
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="pa-loading">Reading what you already finished…</p>
      )}

      <p className="pa-note">
        The order is the argument: understand the field, then the numbers a model needs, then one model you trained, then one thing you shipped,
        then the part people pay for. Progress lives in this browser only — clearing site data clears it.
      </p>
    </main>
  );
}
