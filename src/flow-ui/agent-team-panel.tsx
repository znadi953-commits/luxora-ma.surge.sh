"use client";

import { useCallback, useRef, useState } from "react";

import type { GraphEvent } from "@/graph/types";

/* The agent team, inside the Workflows page.
 *
 * /flow already chains steps: input → AI → web → condition → output, each step a unit that the
 * board runs in order. A graph is the same idea with two things the linear board cannot express: a
 * step that runs again (the critic sends the work back) and a step that stops the whole run until a
 * person answers. So it lives here, next to the flow board, on the same runtime the /agents page
 * uses — the difference is only how much of the machine this panel draws.
 *
 * Kept small on purpose: a goal, two switches, the eight nodes as a strip, the trace, and the
 * approval card when the run parks.
 */

type NodeRow = { id: string; label: string };

const NODES: NodeRow[] = [
  { id: "intake", label: "Intake" },
  { id: "plan", label: "Planner" },
  { id: "supervisor", label: "Supervisor" },
  { id: "research", label: "Researcher" },
  { id: "work", label: "Worker" },
  { id: "critique", label: "Critic" },
  { id: "approve", label: "Approval" },
  { id: "write", label: "Writer" },
];

type TraceRow = { node: string; label: string; ms: number; note?: string; error?: string; tools?: { name: string; ok: boolean; ms: number; summary: string }[] };
type Interrupt = { key: string; question: string; options: string[]; detail?: string };

export function AgentTeamPanel() {
  const [goal, setGoal] = useState("Plan a one-week launch for a small Moroccan coffee brand: what to post, in what order, and the one number that decides it.");
  const [dry, setDry] = useState(true);
  const [supervised, setSupervised] = useState(true);
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<Record<string, "active" | "done" | "error">>({});
  const [trace, setTrace] = useState<TraceRow[]>([]);
  const [interrupt, setInterrupt] = useState<Interrupt | null>(null);
  const [answer, setAnswer] = useState("");
  const [threadId, setThreadId] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);

  const apply = useCallback((event: GraphEvent) => {
    if (event.type === "run_start") {
      setThreadId(event.threadId);
      setStatus("running");
      setAnswer("");
      setError("");
    } else if (event.type === "node_start") {
      setLive((map) => ({ ...map, [event.node]: "active" }));
    } else if (event.type === "node_end") {
      setLive((map) => ({ ...map, [event.node]: "done" }));
      setTrace((rows) => [...rows, { node: event.node, label: event.label, ms: event.ms, ...(event.note ? { note: event.note } : {}) }]);
    } else if (event.type === "node_error") {
      setLive((map) => ({ ...map, [event.node]: "error" }));
      setTrace((rows) => [...rows, { node: event.node, label: event.label, ms: event.ms, error: event.error }]);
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
      setStatus("interrupted");
    } else if (event.type === "run_end") {
      setStatus(event.status);
      if (event.answer) setAnswer(event.answer);
    }
  }, []);

  const read = useCallback(
    async (response: Response) => {
      if (!response.ok || !response.body) throw new Error((await response.text()).slice(0, 200) || `HTTP ${response.status}`);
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
            apply(JSON.parse(line.slice(5).trim()) as GraphEvent);
          } catch {
            /* skip a frame that is not JSON */
          }
        }
      }
    },
    [apply],
  );

  const run = useCallback(async () => {
    setRunning(true);
    setLive({});
    setTrace([]);
    setInterrupt(null);
    setAnswer("");
    setError("");
    setStatus("running");
    stop.current = new AbortController();
    try {
      const response = await fetch("/api/graph", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ goal, mode: supervised ? "supervised" : "auto", dry }),
        signal: stop.current.signal,
      });
      await read(response);
    } catch (problem) {
      if ((problem as Error).name !== "AbortError") setError((problem as Error).message);
    } finally {
      setRunning(false);
    }
  }, [dry, goal, read, supervised]);

  const respond = useCallback(
    async (option: string) => {
      if (!interrupt) return;
      setRunning(true);
      setInterrupt(null);
      stop.current = new AbortController();
      try {
        const response = await fetch("/api/graph", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ resume: { threadId, answer: option, key: interrupt.key } }),
          signal: stop.current.signal,
        });
        await read(response);
      } catch (problem) {
        setError((problem as Error).message);
      } finally {
        setRunning(false);
      }
    },
    [interrupt, read, threadId],
  );

  return (
    <div className="agt-page">
      <header className="fl-kb-head">
        <div>
          <h1>Agent team</h1>
          <p>
            A graph rather than a chain: the critic can send the work back, and the approval step stops the run until you answer.
            Same runtime as <a href="/agents">/agents</a> — every step is checkpointed, so the run survives a closed tab.
          </p>
        </div>
      </header>

      <label className="agt-goal">
        <span>The goal</span>
        <textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={3} spellCheck={false} />
      </label>

      <div className="agt-row">
        <label className="agt-check">
          <input type="checkbox" checked={supervised} onChange={(event) => setSupervised(event.target.checked)} disabled={running} />
          <span>Stop before the answer (supervised)</span>
        </label>
        <label className="agt-check">
          <input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} disabled={running} />
          <span>Dry run — no model, no tokens</span>
        </label>
        <span className="agt-status" data-state={status}>{status}</span>
        <button type="button" className="agt-run" onClick={() => (running ? stop.current?.abort() : void run())}>
          {running ? "Stop" : "Run the team"}
        </button>
      </div>

      {error ? <p className="agt-error">{error}</p> : null}

      <div className="agt-nodes">
        {NODES.map((node) => (
          <span key={node.id} data-state={live[node.id] ?? "idle"}>
            {node.label}
          </span>
        ))}
      </div>

      {interrupt ? (
        <div className="agt-interrupt">
          <b>{interrupt.question}</b>
          {interrupt.detail ? <pre>{interrupt.detail}</pre> : null}
          <div className="agt-options">
            {interrupt.options.map((option) => (
              <button key={option} type="button" onClick={() => void respond(option)} disabled={running}>
                {option}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {answer ? (
        <div className="agt-answer">
          <b>The answer</b>
          <pre>{answer}</pre>
        </div>
      ) : null}

      {trace.length ? (
        <ol className="agt-trace">
          {trace.map((row, index) => (
            <li key={`${row.node}-${index}`} data-error={row.error ? "1" : "0"}>
              <b>{row.label}</b>
              <span>{row.ms} ms</span>
              {row.note ? <em>{row.note}</em> : null}
              {row.error ? <em className="agt-error">{row.error}</em> : null}
              {row.tools?.map((tool, toolIndex) => (
                <em key={toolIndex} data-ok={tool.ok ? "1" : "0"}>
                  ↳ {tool.name} · {tool.ok ? "ok" : "failed"} · {tool.ms} ms · {tool.summary}
                </em>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <p className="agt-idle">Nothing has run yet. Set a goal and press Run.</p>
      )}
    </div>
  );
}
