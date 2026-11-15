"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { GraphEvent } from "@/graph/types";

/* /agents?view=loop — the loop, on screen.

   The board is drawn from the event stream: which worker got the task, what the grader scored it
   on each of the four dimensions, which prompt version the coach wrote, and — the part that makes
   the whole thing more than a demo — whether that version was promoted or rolled back afterwards.
   Nothing here is invented; the report at the end is the server's own numbers.
*/

type WorkerView = { id: string; name: string; hue: string; role: string; skills: string[]; tools: string[] };

const ROSTER: WorkerView[] = [
  { id: "researcher", name: "Researcher", hue: "#22d3ee", role: "finds facts, keeps the source", skills: ["search", "read", "cite"], tools: ["web_search", "read_url"] },
  { id: "lead-finder", name: "Lead Finder", hue: "#a78bfa", role: "names segments, filters the bad ones", skills: ["segment", "filter"], tools: ["web_search"] },
  { id: "summarizer", name: "Summarizer", hue: "#60a5fa", role: "compresses, keeps the number", skills: ["compress"], tools: [] },
  { id: "copywriter", name: "Copywriter", hue: "#f472b6", role: "writes the hook and the ask", skills: ["hook", "cta"], tools: [] },
  { id: "memory-keeper", name: "Memory Keeper", hue: "#fb923c", role: "remembers what was learned", skills: ["recall"], tools: [] },
  { id: "email-writer", name: "Email Writer", hue: "#f87171", role: "one subject, one ask", skills: ["subject"], tools: [] },
  { id: "post-writer", name: "Post Writer", hue: "#e879f9", role: "posts that end in an action", skills: ["post"], tools: [] },
  { id: "data-analyst", name: "Data Analyst", hue: "#818cf8", role: "names the number that decides", skills: ["metric"], tools: ["sql"] },
  { id: "fact-checker", name: "Fact Checker", hue: "#34d399", role: "checks a claim", skills: ["verify"], tools: ["web_search"] },
  { id: "support-agent", name: "Support Agent", hue: "#38bdf8", role: "quotes the policy", skills: ["policy", "escalate"], tools: ["kb_search"] },
  { id: "data-runner", name: "Data Runner", hue: "#fbbf24", role: "runs the query", skills: ["sql"], tools: ["sql"] },
  { id: "outreach", name: "Outreach", hue: "#c084fc", role: "writes the first line", skills: ["opener"], tools: [] },
  { id: "seo-writer", name: "SEO Writer", hue: "#4ade80", role: "answers the intent", skills: ["intent"], tools: [] },
  { id: "news-scanner", name: "News Scanner", hue: "#22c55e", role: "watches what changed", skills: ["scan"], tools: ["web_search"] },
  { id: "translator", name: "Translator", hue: "#facc15", role: "keeps the meaning", skills: ["darija"], tools: [] },
];

type Dim = { id: string; label: string; score: number; why: string };
type GradeEvent = { task: string; worker: string; score: number; pass: boolean; attempt: number; dims: Dim[] };
type PromptEvent = { worker: string; version: number; prompt: string; status: "challenger" | "promoted" | "rolled_back" | "kept"; passRate?: number; note?: string };
type RegistryRow = { worker: string; version: number; prompt: string; runs: number; passes: number; status: string; parent?: number; delta: number };
type ThreadRow = { threadId: string; goal: string; status: string; step: number; ms: number; tokens: number; updatedAt: string };

type NodeState = "idle" | "active" | "done";

/* the board's geometry — five columns of three, and a kernel on the left */
const CARD_W = 100;
const CARD_H = 118;
const COL_X = 452;
const ROW_Y = 96;
const GAP_X = 10;
const GAP_Y = 16;

function cardAt(index: number) {
  const col = index % 5;
  const row = Math.floor(index / 5);
  return { x: COL_X + col * (CARD_W + GAP_X), y: ROW_Y + row * (CARD_H + GAP_Y) };
}

const BOT = { x: 118, y: 258, r: 36 };
const GRADER = { x: 196, y: 196, w: 150, h: 62 };
const COACH = { x: 196, y: 278, w: 150, h: 62 };
const TASK_IN = { x: 24, y: 34, w: 150, h: 40 };
const QUEUE = { x: 24, y: 92, w: 150, h: 40 };
const REPORT = { x: 24, y: 400, w: 150, h: 44 };

function fanPath(from: { x: number; y: number }, to: { x: number; y: number }) {
  const mid = (from.x + to.x) / 2;
  return `M ${from.x} ${from.y} C ${mid} ${from.y} ${mid} ${to.y} ${to.x} ${to.y}`;
}

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function LoopClient({ store }: { store: string }) {
  const [brief, setBrief] = useState("a small Moroccan coffee brand launching a subscription");
  const [tasks, setTasks] = useState(4);
  const [dry, setDry] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("idle");
  const [nodeState, setNodeState] = useState<Record<string, NodeState>>({});
  const [workerState, setWorkerState] = useState<Record<string, { status: "working" | "graded" | "coached"; score?: number; version?: number }>>({});
  const [grades, setGrades] = useState<GradeEvent[]>([]);
  const [promptEvents, setPromptEvents] = useState<PromptEvent[]>([]);
  const [current, setCurrent] = useState<{ task: string; worker: string; index: number; total: number; attempt: number } | null>(null);
  const [report, setReport] = useState("");
  const [registry, setRegistry] = useState<RegistryRow[]>([]);
  const [history, setHistory] = useState<ThreadRow[]>([]);
  const [threadId, setThreadId] = useState("");
  const abort = useRef<AbortController | null>(null);

  const loadRegistry = useCallback(async () => {
    try {
      const response = await fetch("/api/graph?prompts=1", { cache: "no-store" });
      const body = (await response.json()) as { prompts?: RegistryRow[] };
      setRegistry(Array.isArray(body.prompts) ? body.prompts : []);
    } catch {
      /* the registry is a nicety on this page; a failed fetch must not stop a run */
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/graph?threads=1", { cache: "no-store" });
      const body = (await response.json()) as { threads?: ThreadRow[] };
      setHistory((body.threads ?? []).filter((row) => row.goal.startsWith("loop ·")));
    } catch {
      /* same */
    }
  }, []);

  useEffect(() => {
    void loadRegistry();
    void loadHistory();
  }, [loadHistory, loadRegistry]);

  const apply = useCallback((event: GraphEvent) => {
    if (event.type === "run_start") {
      setStatus("running");
      setThreadId(event.threadId);
      setReport("");
      setError("");
    } else if (event.type === "task") {
      setCurrent({ task: event.task, worker: event.worker, index: event.index, total: event.total, attempt: event.attempt });
      setWorkerState((map) => ({ ...map, [event.worker]: { ...(map[event.worker] ?? { status: "working" }), status: "working" } }));
      setNodeState((map) => ({ ...map, dispatch: "active" }));
    } else if (event.type === "node_start") {
      const key = event.node === "dispatch" ? "bot" : event.node === "grade" ? "grader" : event.node === "coach" ? "coach" : event.node;
      setNodeState((map) => ({ ...map, [key]: "active" }));
    } else if (event.type === "node_end") {
      const key = event.node === "dispatch" ? "bot" : event.node === "grade" ? "grader" : event.node === "coach" ? "coach" : event.node;
      setNodeState((map) => ({ ...map, [key]: "done" }));
    } else if (event.type === "grade") {
      setGrades((list) => [...list, { task: event.task, worker: event.worker, score: event.score, pass: event.pass, attempt: event.attempt, dims: event.dims }].slice(-60));
      setWorkerState((map) => ({ ...map, [event.worker]: { ...(map[event.worker] ?? { status: "graded" }), status: "graded", score: event.score } }));
    } else if (event.type === "prompt") {
      setPromptEvents((list) => [...list, { worker: event.worker, version: event.version, prompt: event.prompt, status: event.status, ...(event.passRate !== undefined ? { passRate: event.passRate } : {}), ...(event.note ? { note: event.note } : {}) }].slice(-40));
      if (event.status === "challenger") {
        setWorkerState((map) => ({ ...map, [event.worker]: { ...(map[event.worker] ?? { status: "coached" }), status: "coached", version: event.version } }));
      }
    } else if (event.type === "run_end") {
      setStatus(event.status);
      if (event.answer) setReport(event.answer);
      setCurrent(null);
    }
  }, []);

  const read = useCallback(
    async (response: Response) => {
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        throw new Error(text.slice(0, 220) || `HTTP ${response.status}`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as GraphEvent | { type: "meta"; checkpoint?: { threadId: string }; error?: string };
            if (payload.type === "meta") {
              if ("error" in payload && payload.error) setError(payload.error);
              continue;
            }
            apply(payload as GraphEvent);
          } catch {
            /* a frame that is not JSON is not worth killing the stream over */
          }
        }
      }
    },
    [apply],
  );

  const run = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setGrades([]);
    setPromptEvents([]);
    setWorkerState({});
    setNodeState({});
    setReport("");
    setError("");
    setCurrent(null);
    setStatus("running");
    abort.current = new AbortController();
    try {
      const response = await fetch("/api/graph", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "loop", brief, tasks, dry }),
        signal: abort.current.signal,
      });
      await read(response);
      await Promise.all([loadRegistry(), loadHistory()]);
    } catch (problem) {
      if ((problem as Error).name !== "AbortError") setError((problem as Error).message);
    } finally {
      setRunning(false);
    }
  }, [brief, dry, loadHistory, loadRegistry, read, running, tasks]);

  const stop = useCallback(() => {
    abort.current?.abort();
    setRunning(false);
  }, []);

  const firsts = useMemo(() => grades.filter((grade) => grade.attempt === 0), [grades]);
  const finals = useMemo(() => {
    const map = new Map<string, GradeEvent>();
    for (const grade of grades) map.set(grade.task, grade);
    return [...map.values()];
  }, [grades]);
  const passStart = firsts.length ? firsts.filter((grade) => grade.pass).length / firsts.length : 0;
  const passEnd = finals.length ? finals.filter((grade) => grade.pass).length / finals.length : 0;
  const meanOf = (list: GradeEvent[]) => (list.length ? list.reduce((sum, grade) => sum + grade.score, 0) / list.length : 0);
  const promoted = promptEvents.filter((event) => event.status === "promoted").length;
  const rolledBack = promptEvents.filter((event) => event.status === "rolled_back").length;
  const rewritten = promptEvents.filter((event) => event.status === "challenger").length;

  return (
    <div className="zloop" id="zloop-top">
      <header className="zloop-head">
        <div>
          <p className="agx-kicker">The loop · grades itself, edits its own prompts</p>
          <h1>Fifteen workers, one fixed rubric, and a coach that earns its changes</h1>
          <p className="agx-lead">
            A batch of tasks goes out, every answer is graded 0–1 against four dimensions that live in code, anything under{" "}
            <b>0.9</b> goes to the coach, the coach rewrites that worker&apos;s prompt, and the task is re-run. The new version
            is kept only if it scored better — otherwise it is rolled back. <span className="agx-store">store: {store}</span>
          </p>
        </div>
      </header>

      <section className="zloop-bar">
        <div className="zloop-tabs" role="tablist" aria-label="Loop views">
          {(
            [
              ["Global", "zloop-top"],
              ["Workers", "zloop-board"],
              ["Evals", "zloop-evals"],
              ["Prompts", "zloop-prompts"],
            ] as const
          ).map(([label, target], index) => (
            <button
              key={label}
              type="button"
              role="tab"
              data-on={index === 0 ? "1" : "0"}
              onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="zloop-stats">
          <span>
            <b>{ROSTER.length}</b> workers
          </span>
          <span data-live={running ? "1" : "0"}>
            <b>{grades.length ? `${pct(passStart)} → ${pct(passEnd)}` : "—"}</b> pass
          </span>
          <span>
            <b>{rewritten}</b> prompts rewritten
          </span>
          <span>
            <b>{rolledBack}</b> rolled back
          </span>
          <span data-state={status}>{status}</span>
        </div>
      </section>

      <section className="agx-form">
        <label className="agx-goal">
          <span>The brief</span>
          <textarea value={brief} onChange={(event) => setBrief(event.target.value)} rows={2} spellCheck={false} />
        </label>
        <div className="agx-controls">
          <label className="agx-check">
            <input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} disabled={running} />
            <span>Dry run (no model, no tokens)</span>
          </label>
          <label className="zloop-tasks">
            <span>tasks</span>
            <select value={tasks} onChange={(event) => setTasks(Number(event.target.value))} disabled={running}>
              {[2, 3, 4, 5, 6].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="agx-run" onClick={running ? stop : run}>
            {running ? "Stop" : "Run the loop"}
          </button>
        </div>
        {error ? <p className="agx-error">{error}</p> : null}
      </section>

      <section className="zloop-board" id="zloop-board">
        <svg viewBox="0 0 1000 520" role="img" aria-label="The loop: bot, workers, grader, coach">
          <defs>
            <marker id="zloop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
            </marker>
            <radialGradient id="zloop-bot" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="#d1fe17" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#d1fe17" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* the fan: the bot can reach every worker */}
          <g className="zloop-edges">
            {ROSTER.map((worker, index) => {
              const box = cardAt(index);
              const active = workerState[worker.id]?.status === "working";
              return (
                <path
                  key={`fan-${worker.id}`}
                  d={fanPath({ x: BOT.x + BOT.r, y: BOT.y }, { x: box.x, y: box.y + CARD_H / 2 })}
                  className="zloop-edge"
                  data-live={active ? "1" : "0"}
                  style={{ color: worker.hue }}
                />
              );
            })}
          </g>

          {/* kernel edges: bot → grader → coach → back to the workers */}
          <g className="zloop-edges">
            <path d={`M ${BOT.x + BOT.r} ${BOT.y - 14} L ${GRADER.x} ${GRADER.y + GRADER.h / 2}`} className="zloop-edge" data-live={nodeState.grader === "active" ? "1" : "0"} markerEnd="url(#zloop-arrow)" />
            <path d={`M ${GRADER.x + GRADER.w / 2} ${GRADER.y + GRADER.h} L ${GRADER.x + COACH.w / 2} ${COACH.y}`} className="zloop-edge" data-live={nodeState.coach === "active" ? "1" : "0"} markerEnd="url(#zloop-arrow)" />
            <path d={`M ${COACH.x + COACH.w} ${COACH.y + COACH.h / 2} C 400 ${COACH.y + 4} 420 ${ROW_Y + CARD_H * 1.4} ${COL_X - 6} ${ROW_Y + CARD_H * 1.4}`} className="zloop-edge" data-back="1" data-live={nodeState.coach === "active" ? "1" : "0"} />
            <path d={`M ${TASK_IN.x + TASK_IN.w} ${TASK_IN.y + TASK_IN.h / 2} C 200 ${TASK_IN.y + 20} 200 ${QUEUE.y + 20} ${QUEUE.x + QUEUE.w} ${QUEUE.y + QUEUE.h / 2}`} className="zloop-edge" />
            <path d={`M ${QUEUE.x + QUEUE.w / 2} ${QUEUE.y + QUEUE.h} L ${BOT.x} ${BOT.y - BOT.r}`} className="zloop-edge" />
          </g>

          {/* kernel nodes */}
          <g className="zloop-node" data-state={nodeState.dispatch ?? "idle"}>
            <rect x={TASK_IN.x} y={TASK_IN.y} width={TASK_IN.w} height={TASK_IN.h} rx="9" />
            <text x={TASK_IN.x + 12} y={TASK_IN.y + 17} className="zloop-k">TASK IN</text>
            <text x={TASK_IN.x + 12} y={TASK_IN.y + 31} className="zloop-note">
              {brief.slice(0, 26) || "—"}
            </text>
          </g>
          <g className="zloop-node" data-state={nodeState.dispatch ?? "idle"}>
            <rect x={QUEUE.x} y={QUEUE.y} width={QUEUE.w} height={QUEUE.h} rx="9" />
            <text x={QUEUE.x + 12} y={QUEUE.y + 17} className="zloop-k">
              TASKS
            </text>
            <text x={QUEUE.x + 12} y={QUEUE.y + 31} className="zloop-note">
              {current ? `${current.index}/${current.total} · ${current.task}` : `${tasks} queued`}
            </text>
          </g>

          <g className="zloop-bot" data-state={nodeState.bot ?? "idle"}>
            <circle cx={BOT.x} cy={BOT.y} r={BOT.r + 16} fill="url(#zloop-bot)" />
            <circle cx={BOT.x} cy={BOT.y} r={BOT.r} className="zloop-bot-disc" />
            <text x={BOT.x} y={BOT.y - 2} textAnchor="middle" className="zloop-bot-label">
              Zin Bot
            </text>
            <text x={BOT.x} y={BOT.y + 14} textAnchor="middle" className="zloop-note">
              dispatches
            </text>
          </g>

          <g className="zloop-node" data-state={nodeState.grader ?? "idle"}>
            <rect x={GRADER.x} y={GRADER.y} width={GRADER.w} height={GRADER.h} rx="11" />
            <text x={GRADER.x + 12} y={GRADER.y + 20} className="zloop-name">
              Grader
            </text>
            <text x={GRADER.x + 12} y={GRADER.y + 36} className="zloop-note">
              4 dimensions · pass ≥ 0.9
            </text>
            <text x={GRADER.x + 12} y={GRADER.y + 51} className="zloop-k">
              {grades.length ? `last ${grades[grades.length - 1].score.toFixed(2)}` : "rubric-v1 · fixed"}
            </text>
          </g>

          <g className="zloop-node" data-state={nodeState.coach ?? "idle"}>
            <rect x={COACH.x} y={COACH.y} width={COACH.w} height={COACH.h} rx="11" />
            <text x={COACH.x + 12} y={COACH.y + 20} className="zloop-name">
              Coach
            </text>
            <text x={COACH.x + 12} y={COACH.y + 36} className="zloop-note">
              rewrites the worker&apos;s prompt
            </text>
            <text x={COACH.x + 12} y={COACH.y + 51} className="zloop-k">
              {rewritten} rewrite{rewritten === 1 ? "" : "s"} · {promoted} kept · {rolledBack} undone
            </text>
          </g>

          <g className="zloop-node" data-state={nodeState.report ?? "idle"}>
            <rect x={REPORT.x} y={REPORT.y} width={REPORT.w} height={REPORT.h} rx="9" />
            <text x={REPORT.x + 12} y={REPORT.y + 19} className="zloop-k">
              REPORT
            </text>
            <text x={REPORT.x + 12} y={REPORT.y + 33} className="zloop-note">
              {report ? "written · see below" : "after the queue"}
            </text>
          </g>

          {/* the fifteen workers */}
          {ROSTER.map((worker, index) => {
            const box = cardAt(index);
            const state = workerState[worker.id];
            const own = grades.filter((grade) => grade.worker === worker.id);
            const last = own[own.length - 1];
            const version = state?.version ?? 0;
            return (
              <g key={worker.id} className="zloop-worker" data-state={state?.status ?? "idle"} transform={`translate(${box.x} ${box.y})`}>
                <rect width={CARD_W} height={CARD_H} rx="10" />
                <circle cx="12" cy="14" r="4.5" fill={worker.hue} />
                <text x="22" y="18" className="zloop-w-name">
                  {worker.name}
                </text>
                <text x="10" y="36" className="zloop-w-note">
                  {worker.role.slice(0, 22)}
                </text>
                <text x="10" y="56" className="zloop-w-k">
                  model
                </text>
                <text x="46" y="56" className="zloop-w-v">
                  {dry ? "dry-run" : "auto"}
                </text>
                <text x="10" y="72" className="zloop-w-k">
                  prompt
                </text>
                <text x="46" y="72" className="zloop-w-v">
                  v{version}
                </text>
                <text x="10" y="88" className="zloop-w-k">
                  score
                </text>
                <text x="46" y="88" className="zloop-w-v" data-pass={last ? (last.pass ? "1" : "0") : ""}>
                  {last ? last.score.toFixed(2) : "—"}
                </text>
                {state?.status === "working" ? <circle cx={CARD_W - 12} cy="14" r="4" className="zloop-pulse" fill={worker.hue} /> : null}
                {state?.status === "coached" ? (
                  <text x="10" y="106" className="zloop-w-badge">
                    coached → v{version}
                  </text>
                ) : null}
                {last && !state?.status?.startsWith("coached") ? (
                  <text x="10" y="106" className="zloop-w-badge" data-pass={last.pass ? "1" : "0"}>
                    {last.pass ? "pass" : "fail"} · {last.dims.filter((dim) => dim.score >= 0.99).length}/4 dims
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <div className="zloop-legend">
          <span>
            <i style={{ background: "#d1fe17" }} /> kernel
          </span>
          <span>
            <i style={{ background: "#38bdf8" }} /> working
          </span>
          <span>
            <i style={{ background: "#f87171" }} /> failed a dimension
          </span>
          <span className="zloop-legend-note">rubric: correctness .35 · sourcing .25 · conciseness .20 · fulfilled .20</span>
        </div>
      </section>

      <div className="zloop-grid">
        <section className="zloop-panel" id="zloop-evals">
          <div className="agx-trace-head">
            <p className="agx-kicker">Grading ledger</p>
            <span className="zloop-count">{grades.length} grading{grades.length === 1 ? "" : "s"}</span>
          </div>
          {grades.length === 0 ? <p className="agx-empty">Nothing has been graded yet. Press Run the loop.</p> : null}
          <ol className="zloop-grades">
            {grades
              .slice()
              .reverse()
              .map((grade, index) => {
                const worker = ROSTER.find((entry) => entry.id === grade.worker);
                return (
                  <li key={`${grade.task}-${grade.attempt}-${index}`} data-pass={grade.pass ? "1" : "0"}>
                    <div className="zloop-grade-head">
                      <span className="zloop-dot" style={{ background: worker?.hue ?? "#888" }} />
                      <strong>{worker?.name ?? grade.worker}</strong>
                      <span className="zloop-task">{grade.task}</span>
                      <span className="zloop-attempt">try {grade.attempt + 1}</span>
                      <code data-pass={grade.pass ? "1" : "0"}>{grade.score.toFixed(2)}</code>
                    </div>
                    <div className="zloop-dims">
                      {grade.dims.map((dim) => (
                        <span key={dim.id} title={dim.why} data-ok={dim.score >= 0.99 ? "1" : "0"}>
                          <i style={{ width: `${Math.max(4, dim.score * 100)}%` }} />
                          <em>{dim.label}</em>
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
          </ol>
        </section>

        <section className="zloop-panel" id="zloop-prompts">
          <div className="agx-trace-head">
            <p className="agx-kicker">Prompt registry</p>
            <button type="button" className="agx-raw" onClick={() => void loadRegistry()}>
              refresh
            </button>
          </div>
          {registry.length === 0 ? <p className="agx-empty">No version saved for this device yet — the first run writes v0, and the coach writes the rest.</p> : null}
          <ul className="zloop-registry">
            {registry.map((row) => {
              const worker = ROSTER.find((entry) => entry.id === row.worker);
              const rate = row.runs ? row.passes / row.runs : 0;
              return (
                <li key={`${row.worker}-${row.version}`} data-status={row.status}>
                  <div className="zloop-reg-head">
                    <span className="zloop-dot" style={{ background: worker?.hue ?? "#888" }} />
                    <strong>{worker?.name ?? row.worker}</strong>
                    <code>v{row.version}</code>
                    <span className="zloop-badge" data-status={row.status}>
                      {row.status}
                    </span>
                    <span className="zloop-reg-meta">
                      {row.runs ? `${row.passes}/${row.runs} · ${pct(rate)}` : "unrun"}
                      {row.delta ? ` · +${row.delta.toFixed(2)}` : ""}
                    </span>
                  </div>
                  <p>{row.prompt}</p>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {report ? (
        <section className="zloop-report">
          <p className="agx-kicker">Loop complete · {threadId.slice(0, 8)}</p>
          <div className="zloop-report-stats">
            <div>
              <b>{pct(passStart)} → {pct(passEnd)}</b>
              <span>pass rate at 0.9</span>
            </div>
            <div>
              <b>{meanOf(firsts).toFixed(2)} → {meanOf(finals).toFixed(2)}</b>
              <span>mean rubric score</span>
            </div>
            <div>
              <b>{rewritten}</b>
              <span>prompts rewritten</span>
            </div>
            <div>
              <b>{promoted}</b>
              <span>kept</span>
            </div>
            <div>
              <b>{rolledBack}</b>
              <span>rolled back</span>
            </div>
          </div>
          <pre className="zloop-report-text">{report}</pre>
        </section>
      ) : null}

      {history.length ? (
        <section className="agx-history zloop-history">
          <div className="agx-trace-head">
            <p className="agx-kicker">This device&apos;s loops</p>
            <button type="button" className="agx-raw" onClick={() => void loadHistory()}>
              refresh
            </button>
          </div>
          <ul>
            {history.map((row) => (
              <li key={row.threadId}>
                <span data-state={row.status}>{row.status}</span>
                <span className="agx-hist-goal">{row.goal.replace(/^loop · /, "")}</span>
                <span className="agx-hist-meta">
                  {row.step} steps · {row.ms.toLocaleString("en-US")} ms
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="agx-foot">
        The loop is <code>src/graph/loop.ts</code> — fifteen workers, a rubric fixed in code, a coach that may only edit prompts,
        and a registry (<code>graph_prompts</code>) that remembers every version with the pass rate it earned.
      </p>
    </div>
  );
}
