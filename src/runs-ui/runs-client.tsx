"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

/* /runs — the checkpoints, read back.

   Every agent run is one row: the prompt that started it, the tools it used in
   order with what each one returned, how long it took, and the answer. Atlas
   keeps this for commits; here it is for the agent's work, because "what did it
   actually do yesterday" is the question people ask a week later. */

type Step = { tool: string; label: string; detail: string; ok: boolean; summary: string };
type Run = {
  id: string;
  prompt: string;
  answer: string;
  steps: Step[];
  ms: number;
  model?: string;
  verdict?: string;
  verdictNote?: string;
  created_at: string;
};
type Stats = { total: number; judged: number; wrong: number; good: number };

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function RunsClient() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [query, setQuery] = useState("");
  const [stats, setStats] = useState<Stats>({ total: 0, judged: 0, wrong: 0, good: 0 });
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState("");
  const [said, setSaid] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/runs?limit=40");
      const data = (await response.json()) as { runs?: Run[]; total?: number; stats?: Stats; error?: string };
      if (!response.ok) throw new Error(data.error ?? `The runs answered ${response.status}`);
      setRuns(data.runs ?? []);
      setTotal(data.total ?? 0);
      if (data.stats) setStats(data.stats);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The checkpoints could not be read");
      setRuns([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle || !runs) return runs ?? [];
    return runs.filter(
      (run) => run.prompt.toLowerCase().includes(needle) || run.answer.toLowerCase().includes(needle) || run.steps.some((step) => step.tool.includes(needle)),
    );
  }, [query, runs]);

  /* the human override: judge a run, and a "wrong" with a reason is written into the
     agent's memory so the next run reads it before answering */
  async function judge(id: string, verdict: "good" | "wrong") {
    setSaving(id);
    setSaid("");
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, verdict, note: verdict === "wrong" ? note : "" }),
      });
      const data = (await response.json()) as { run?: Run; learned?: number; stats?: Stats; error?: string };
      if (!response.ok) throw new Error(data.error ?? `the verdict was not saved (${response.status})`);
      setRuns((prev) => (prev ?? []).map((run) => (run.id === id ? { ...run, verdict: data.run?.verdict ?? verdict, verdictNote: data.run?.verdictNote ?? "" } : run)));
      if (data.stats) setStats(data.stats);
      setSaid(
        verdict === "wrong"
          ? data.learned
            ? `Enregistré. Zin garde cette erreur écrite — il la lira à la prochaine exécution (${data.learned} note).`
            : "Erreur enregistrée, mais vous n’avez pas écrit pourquoi : ajoutez la raison pour qu’il apprenne."
          : "Tsjjlat: had l-run s7i7. Chokran.",
      );
      setNote("");
    } catch (problem) {
      setSaid(problem instanceof Error ? problem.message : "The verdict was not saved");
    } finally {
      setSaving("");
    }
  }

  const overrideRate = stats.judged ? Math.round((stats.wrong / stats.judged) * 100) : 0;

  return (
    <main className="zrun-page">
      <header className="zrun-head">
        <p className="zrun-kicker">Checkpoints</p>
        <h1>What the agent did, kept</h1>
        <p>
          Each run is one checkpoint: the prompt, the tools it used in order with what they returned, how long it took, and the answer it ended on.
          They survive the tab closing. Start a new run from the <Link href="/agent">agent</Link>.
        </p>
      </header>

      <div className="zrun-tools">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your runs — a word, a tool, a result…" aria-label="Search runs" />
        <button type="button" className="zrun-mini" onClick={() => void load()}>
          Refresh
        </button>
        <span className="zrun-faint">{runs === null ? "Loading…" : `${shown.length} shown · ${total} kept`}</span>
        {stats.judged ? (
          <span className="zrun-faint" title="How often a person overturned this agent">
            judged {stats.judged} · overruled {stats.wrong} ({overrideRate}%)
          </span>
        ) : null}
      </div>

      {error ? <p className="zrun-error">{error}</p> : null}
      {said ? <p className="zrun-faint">{said}</p> : null}

      {runs !== null && !runs.length ? (
        <div className="zrun-empty">
          <p>No checkpoints yet.</p>
          <p className="zrun-faint">Give the agent a job on the agent page and it lands here when it finishes.</p>
          <Link className="zrun-go" href="/agent">
            Open the agent
          </Link>
        </div>
      ) : null}

      <ul className="zrun-list">
        {shown.map((run) => {
          const expanded = open === run.id;
          return (
            <li key={run.id} className={expanded ? "zrun-run is-open" : "zrun-run"}>
              <button type="button" className="zrun-head-line" aria-expanded={expanded} onClick={() => setOpen(expanded ? "" : run.id)}>
                <b>{run.prompt.slice(0, 150) || "(a picture)"}</b>
                <span className="zrun-meta">
                  {when(run.created_at)} · {(run.ms / 1000).toFixed(1)}s · {run.steps.length} step{run.steps.length === 1 ? "" : "s"}
                </span>
              </button>
              {run.steps.length ? (
                <div className="zrun-chips">
                  {run.steps.map((step, index) => (
                    <span key={index} className={step.ok ? "zrun-chip" : "zrun-chip is-bad"} title={step.summary || step.detail}>
                      {index + 1}. {step.tool}
                    </span>
                  ))}
                </div>
              ) : null}
              {expanded ? (
                <div className="zrun-body">
                  {run.steps.length ? (
                    <ol className="zrun-steps">
                      {run.steps.map((step, index) => (
                        <li key={index}>
                          <b>{step.tool}</b>
                          {step.detail ? <code>{step.detail}</code> : null}
                          <small className={step.ok ? "" : "is-bad"}>{step.summary || (step.ok ? "done" : "failed")}</small>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  <div className="zrun-answer">
                    <h2>The answer</h2>
                    <p>{run.answer || "No answer was written."}</p>
                  </div>
                  <div className="zrun-judge">
                    <p className="zrun-kicker">La décision — c’est vous qui avez le dernier mot</p>
                    {run.verdict === "wrong" ? (
                      <p className="zrun-error">
                        Ghalta msejjla{run.verdictNote ? ` — « ${run.verdictNote} »` : ""}. Zin kay9raha f kol run jay.
                      </p>
                    ) : run.verdict === "good" ? (
                      <p className="zrun-faint">Msejjla: s7i7.</p>
                    ) : (
                      <>
                        <textarea
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          placeholder="Si c’est une erreur : qu’aurait-il fallu ? (c’est ce qu’il retiendra)"
                          rows={2}
                          aria-label="What was wrong"
                        />
                        <div className="zrun-judge-buttons">
                          <button type="button" className="zrun-mini" disabled={saving === run.id} onClick={() => void judge(run.id, "good")}>
                            S7i7 ✅
                          </button>
                          <button type="button" className="zrun-mini is-wrong" disabled={saving === run.id} onClick={() => void judge(run.id, "wrong")}>
                            Ghalet ❌
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  {run.model ? <p className="zrun-faint">model: {run.model}</p> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
