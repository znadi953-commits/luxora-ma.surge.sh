"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { GraphEvent } from "@/graph/types";

/* /agents — the team, on screen.

   Everything the page shows comes from the event stream the server sends while the graph runs:
   the node that is lit, the tool it called, the millisecond it took, the question it is parked on.
   Nothing is invented on the client, and nothing is polled — one request, one stream, and the run's
   own checkpoints are what the history list reads afterwards.

   Two controls decide how the team behaves, and both are named after what they do:
   · Supervised parks the run before the final answer and waits for a yes; Auto writes through.
   · Dry run replaces the model with a scripted one, so the graph's mechanics can be seen (and
     tested) without spending a token. A dry run says so on the card.
*/

type NodeId = "intake" | "plan" | "supervisor" | "research" | "work" | "critique" | "approve" | "write";

type NodeStatus = "idle" | "active" | "done" | "error";

type TraceRow = {
  node: string;
  label: string;
  ms: number;
  tokens: number;
  note?: string;
  model?: string;
  tools?: { name: string; ok: boolean; ms: number; summary: string }[];
  error?: string;
};

type ThreadRow = { threadId: string; goal: string; status: string; step: number; ms: number; tokens: number; updatedAt: string };

type Interrupt = { key: string; question: string; options: string[]; detail?: string };

const LAYOUT: Record<NodeId, { x: number; y: number; w: number; h: number; label: string; note: string }> = {
  intake: { x: 24, y: 24, w: 156, h: 54, label: "Intake", note: "reads the goal" },
  plan: { x: 24, y: 108, w: 156, h: 54, label: "Planner", note: "writes the steps" },
  supervisor: { x: 24, y: 208, w: 156, h: 54, label: "Supervisor", note: "routes by state" },
  research: { x: 300, y: 16, w: 176, h: 50, label: "Researcher", note: "documents, then web" },
  work: { x: 300, y: 82, w: 176, h: 50, label: "Worker", note: "ReAct: tool or draft" },
  critique: { x: 300, y: 148, w: 176, h: 50, label: "Critic", note: "ship or revise" },
  approve: { x: 300, y: 214, w: 176, h: 50, label: "Approval", note: "waits for a person" },
  write: { x: 300, y: 280, w: 176, h: 50, label: "Writer", note: "the answer" },
};

const EDGES: { from: NodeId; to: NodeId; back?: boolean }[] = [
  { from: "intake", to: "plan" },
  { from: "plan", to: "supervisor" },
  { from: "supervisor", to: "research" },
  { from: "supervisor", to: "work" },
  { from: "supervisor", to: "critique" },
  { from: "supervisor", to: "approve" },
  { from: "supervisor", to: "write" },
  { from: "research", to: "supervisor", back: true },
  { from: "work", to: "supervisor", back: true },
  { from: "critique", to: "supervisor", back: true },
  { from: "approve", to: "supervisor", back: true },
];

function pathBetween(from: NodeId, to: NodeId, back?: boolean): string {
  const a = LAYOUT[from];
  const b = LAYOUT[to];
  if (back) {
    const x1 = a.x;
    const y1 = a.y + a.h / 2;
    const x2 = b.x + b.w;
    const y2 = b.y + b.h / 2;
    const mid = Math.min(x1, x2) - 46;
    return `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
  }
  if (a.x === b.x) {
    const x = a.x + a.w / 2;
    return `M ${x} ${a.y + a.h} L ${x} ${b.y}`;
  }
  const x1 = a.x + a.w;
  const y1 = a.y + a.h / 2;
  const x2 = b.x;
  const y2 = b.y + b.h / 2;
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
}

export function AgentsClient({ store }: { store: string }) {
  const [goal, setGoal] = useState("Plan a one-week launch for a small Moroccan coffee brand: what to post, in what order, and the one number that decides it.");
  const [mode, setMode] = useState<"supervised" | "auto">("supervised");
  const [dry, setDry] = useState(false);
  const [running, setRunning] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, NodeStatus>>({});
  const [trace, setTrace] = useState<TraceRow[]>([]);
  const [events, setEvents] = useState<GraphEvent[]>([]);
  const [interrupt, setInterrupt] = useState<Interrupt | null>(null);
  const [answer, setAnswer] = useState("");
  const [threadId, setThreadId] = useState("");
  const [runStatus, setRunStatus] = useState<string>("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState<ThreadRow[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/graph?threads=1", { cache: "no-store" });
      const body = (await response.json()) as { threads?: ThreadRow[] };
      setHistory(Array.isArray(body.threads) ? body.threads : []);
    } catch {
      /* the history is a nicety; a failed fetch must not break the page */
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const apply = useCallback((event: GraphEvent) => {
    setEvents((list) => [...list, event].slice(-220));
    if (event.type === "run_start") {
      setInterrupt(null);
      setAnswer("");
      setError("");
      setRunStatus("running");
      setThreadId(event.threadId);
    } else if (event.type === "node_start") {
      setStatuses((map) => ({ ...map, [event.node]: "active" }));
    } else if (event.type === "node_end") {
      setStatuses((map) => ({ ...map, [event.node]: "done" }));
      setTrace((rows) => [...rows, { node: event.node, label: event.label, ms: event.ms, tokens: 0, ...(event.note ? { note: event.note } : {}) }]);
    } else if (event.type === "node_error") {
      setStatuses((map) => ({ ...map, [event.node]: "error" }));
      setTrace((rows) => [...rows, { node: event.node, label: event.label, ms: event.ms, tokens: 0, error: event.error }]);
    } else if (event.type === "tool") {
      setTrace((rows) => {
        const next = [...rows];
        for (let index = next.length - 1; index >= 0; index -= 1) {
          if (next[index].node === event.node) {
            next[index] = { ...next[index], tools: [...(next[index].tools ?? []), event.call] };
            break;
          }
        }
        return next;
      });
    } else if (event.type === "interrupt") {
      setInterrupt({ key: event.key, question: event.question, options: event.options, ...(event.detail ? { detail: event.detail } : {}) });
      setRunStatus("interrupted");
    } else if (event.type === "run_end") {
      setRunStatus(event.status);
      if (event.answer) setAnswer(event.answer);
    }
  }, []);

  const read = useCallback(
    async (response: Response) => {
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        throw new Error(text.slice(0, 200) || `HTTP ${response.status}`);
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
            const payload = JSON.parse(line.slice(5).trim()) as GraphEvent | { type: "meta"; checkpoint?: { threadId: string; status: string }; dry?: boolean };
            if (payload.type === "meta") {
              if ("checkpoint" in payload && payload.checkpoint) setThreadId(payload.checkpoint.threadId);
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
    setStatuses({});
    setTrace([]);
    setEvents([]);
    setAnswer("");
    setInterrupt(null);
    setError("");
    setRunStatus("running");
    abort.current = new AbortController();
    try {
      const response = await fetch("/api/graph", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ goal, mode, dry }),
        signal: abort.current.signal,
      });
      await read(response);
      await loadHistory();
    } catch (problem) {
      if ((problem as Error).name !== "AbortError") setError((problem as Error).message);
    } finally {
      setRunning(false);
    }
  }, [dry, goal, loadHistory, mode, read, running]);

  const respond = useCallback(
    async (option: string) => {
      if (!interrupt || running) return;
      setRunning(true);
      setInterrupt(null);
      abort.current = new AbortController();
      try {
        const response = await fetch("/api/graph", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ resume: { threadId, answer: option, key: interrupt.key } }),
          signal: abort.current.signal,
        });
        await read(response);
        await loadHistory();
      } catch (problem) {
        setError((problem as Error).message);
      } finally {
        setRunning(false);
      }
    },
    [interrupt, loadHistory, read, running, threadId],
  );

  const stop = useCallback(() => {
    abort.current?.abort();
    setRunning(false);
  }, []);

  const open = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/graph?threadId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = (await response.json()) as {
        checkpoint?: { threadId: string; goal: string; status: string; trace: TraceRow[]; state: { answer?: string; draft?: string }; pending?: Interrupt };
      };
      const checkpoint = body.checkpoint;
      if (!checkpoint) return;
      setThreadId(checkpoint.threadId);
      setGoal(checkpoint.goal);
      setTrace(checkpoint.trace ?? []);
      setStatuses(Object.fromEntries((checkpoint.trace ?? []).map((row) => [row.node, row.error ? "error" : "done"])));
      setRunStatus(checkpoint.status);
      setAnswer(checkpoint.state?.answer || "");
      if (checkpoint.status === "interrupted" && checkpoint.pending) {
        setInterrupt({
          key: checkpoint.pending.key,
          question: checkpoint.pending.question,
          options: checkpoint.pending.options,
          ...(checkpoint.pending.detail ? { detail: checkpoint.pending.detail } : {}),
        });
      } else {
        setInterrupt(null);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const totals = useMemo(() => {
    const ms = trace.reduce((sum, row) => sum + (row.ms ?? 0), 0);
    const tools = trace.reduce((sum, row) => sum + (row.tools?.length ?? 0), 0);
    return { ms, tools };
  }, [trace]);

  const status = runStatus || "idle";

  return (
    <div className="agx-page">
      <header className="agx-head">
        <p className="agx-kicker">Agent team · graph runtime</p>
        <h1>Six agents, one state, and a stop that waits for you</h1>
        <p className="agx-lead">
          Planner, researcher, worker, critic, writer — routed by a supervisor that reads the state instead of guessing.
          Every node writes a checkpoint, so this run survives a timeout, and the approval node parks the whole thing until a
          person answers. <span className="agx-store">store: {store}</span>
        </p>
      </header>

      <section className="agx-form">
        <label className="agx-goal">
          <span>The goal</span>
          <textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={3} spellCheck={false} />
        </label>
        <div className="agx-controls">
          <div className="agx-seg" role="group" aria-label="Mode">
            <button type="button" data-on={mode === "supervised"} onClick={() => setMode("supervised")} disabled={running}>
              Supervised
            </button>
            <button type="button" data-on={mode === "auto"} onClick={() => setMode("auto")} disabled={running}>
              Auto
            </button>
          </div>
          <label className="agx-check">
            <input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} disabled={running} />
            <span>Dry run (no model, no tokens)</span>
          </label>
          <button type="button" className="agx-run" onClick={running ? stop : run}>
            {running ? "Stop" : "Run the team"}
          </button>
        </div>
        {error ? <p className="agx-error">{error}</p> : null}
      </section>

      <div className="agx-grid">
        <section className="agx-canvas">
          <svg viewBox="0 0 500 348" role="img" aria-label="The agent graph">
            <defs>
              <marker id="agx-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
              </marker>
            </defs>
            <g className="agx-edges">
              {EDGES.map((edge) => {
                const live = statuses[edge.from] === "active" || statuses[edge.to] === "active";
                return (
                  <path
                    key={`${edge.from}-${edge.to}`}
                    d={pathBetween(edge.from, edge.to, edge.back)}
                    className="agx-edge"
                    data-live={live}
                    data-back={edge.back ? "1" : "0"}
                    markerEnd="url(#agx-arrow)"
                  />
                );
              })}
            </g>
            {(Object.keys(LAYOUT) as NodeId[]).map((id) => {
              const box = LAYOUT[id];
              const state = statuses[id] ?? "idle";
              return (
                <g key={id} className="agx-node" data-state={state} transform={`translate(${box.x} ${box.y})`}>
                  <rect width={box.w} height={box.h} rx="12" />
                  <text x="12" y="22" className="agx-node-label">
                    {box.label}
                  </text>
                  <text x="12" y="38" className="agx-node-note">
                    {box.note}
                  </text>
                  {state === "active" ? <circle cx={box.w - 16} cy={16} r="4.5" className="agx-pulse" /> : null}
                </g>
              );
            })}
            <text x="300" y="344" className="agx-end">
              → END
            </text>
          </svg>
          <div className="agx-stats">
            <span data-state={status}>{status}</span>
            <span>{trace.length} nodes</span>
            <span>{totals.ms.toLocaleString("en-US")} ms</span>
            <span>{totals.tools} tool call{totals.tools === 1 ? "" : "s"}</span>
            {threadId ? <code>{threadId.slice(0, 8)}</code> : null}
          </div>
        </section>

        <section className="agx-side">
          {interrupt ? (
            <div className="agx-interrupt">
              <p className="agx-kicker">Human in the loop</p>
              <h2>{interrupt.question}</h2>
              {interrupt.detail ? <pre>{interrupt.detail}</pre> : null}
              <div className="agx-options">
                {interrupt.options.map((option) => (
                  <button key={option} type="button" onClick={() => void respond(option)} disabled={running}>
                    {option}
                  </button>
                ))}
              </div>
              <p className="agx-hint">The run is parked on a checkpoint — closing this tab does not lose it.</p>
            </div>
          ) : null}

          {answer ? (
            <div className="agx-answer">
              <p className="agx-kicker">The answer</p>
              <div>{answer}</div>
            </div>
          ) : null}

          <div className="agx-trace">
            <div className="agx-trace-head">
              <p className="agx-kicker">Trace</p>
              <button type="button" className="agx-raw" onClick={() => setShowRaw((value) => !value)}>
                {showRaw ? "hide events" : "raw events"}
              </button>
            </div>
            {trace.length === 0 ? <p className="agx-empty">Nothing has run yet. Set a goal and press Run.</p> : null}
            <ol>
              {trace.map((row, index) => (
                <li key={`${row.node}-${index}`} data-error={row.error ? "1" : "0"}>
                  <div className="agx-trace-line">
                    <strong>{row.label ?? row.node}</strong>
                    <span>{row.ms} ms</span>
                  </div>
                  {row.note ? <p>{row.note}</p> : null}
                  {row.error ? <p className="agx-error">{row.error}</p> : null}
                  {row.tools?.map((tool, toolIndex) => (
                    <p key={toolIndex} className="agx-tool" data-ok={tool.ok ? "1" : "0"}>
                      ↳ {tool.name} · {tool.ok ? "ok" : "failed"} · {tool.ms} ms · {tool.summary}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
            {showRaw ? <pre className="agx-events">{events.map((event) => JSON.stringify(event)).join("\n")}</pre> : null}
          </div>
        </section>
      </div>

      <section className="agx-history">
        <div className="agx-trace-head">
          <p className="agx-kicker">This device&apos;s runs</p>
          <button type="button" className="agx-raw" onClick={() => void loadHistory()}>
            refresh
          </button>
        </div>
        {history.length === 0 ? <p className="agx-empty">No runs saved yet.</p> : null}
        <ul>
          {history.map((row) => (
            <li key={row.threadId}>
              <button type="button" onClick={() => void open(row.threadId)}>
                <span data-state={row.status}>{row.status}</span>
                <span className="agx-hist-goal">{row.goal}</span>
                <span className="agx-hist-meta">
                  {row.step} steps · {row.ms.toLocaleString("en-US")} ms
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="agx-foot">
        The runtime is <code>src/graph/</code> — engine, checkpointer, team. It runs on the studio&apos;s own free model router,
        and the dry run exists so the machinery can be tested without spending anything.
      </p>
    </div>
  );
}
