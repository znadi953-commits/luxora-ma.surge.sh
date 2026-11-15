"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CEO_TOOL_COUNT,
  DEPARTMENTS,
  departmentForTool,
  isDepartmentId,
  type DepartmentId,
  type DepartmentSelection,
  type CeoDepartmentView,
} from "@/ceo/catalog";
import { CEO_COPY } from "@/ceo/copy";
import type { CeoRouteMode } from "@/ceo/router";
import { dirOf, useLang, type Lang } from "@/i18n/lang";
import type { GraphEvent, InterruptSpec, NodeTrace, RunStatus, ToolCallRecord } from "@/graph/types";

import "./ceo.css";

type MetaEvent = {
  type: "meta";
  store?: string;
  dry?: boolean;
  department?: unknown;
  departmentMode?: CeoRouteMode;
  departmentProvider?: string;
  departmentModel?: string;
  routeNote?: string;
  checkpoint?: { threadId: string; status: RunStatus; steps?: number };
  error?: string;
};
type CallView = ToolCallRecord & { node: string; key: string };
type Pending = InterruptSpec & { node?: string };

function streamEvents(response: Response, onEvent: (event: GraphEvent | MetaEvent) => void): Promise<void> {
  if (!response.ok) {
    return response.json().then((body: { error?: string }) => {
      throw new Error(body.error || `HTTP ${response.status}`);
    });
  }
  if (!response.body) throw new Error("The execution stream is unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (chunk: string) => {
    for (const line of chunk.split("\n")) {
      if (!line.startsWith("data:")) continue;
      try { onEvent(JSON.parse(line.slice(5).trim()) as GraphEvent | MetaEvent); } catch { /* incomplete frames stay in the buffer */ }
    }
  };
  return (async () => {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      frames.forEach(parse);
    }
    buffer += decoder.decode();
    if (buffer.trim()) parse(buffer);
  })();
}

export function CeoClient({ initialLang, departments }: { initialLang: Lang; departments: CeoDepartmentView[] }) {
  const [lang] = useLang(initialLang);
  const copy = CEO_COPY[lang];
  const [goal, setGoal] = useState("");
  const [selected, setSelected] = useState<DepartmentSelection>("auto");
  const [mode, setMode] = useState<"supervised" | "auto">("supervised");
  const [dry, setDry] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<RunStatus | "idle">("idle");
  const [department, setDepartment] = useState<DepartmentId | null>(null);
  const [routeMode, setRouteMode] = useState<CeoRouteMode | null>(null);
  const [routeNote, setRouteNote] = useState("");
  const [routeProvider, setRouteProvider] = useState("");
  const [routeModel, setRouteModel] = useState("");
  const [threadId, setThreadId] = useState("");
  const [store, setStore] = useState("");
  const [nodes, setNodes] = useState<NodeTrace[]>([]);
  const [calls, setCalls] = useState<CallView[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [answer, setAnswer] = useState("");
  const [ms, setMs] = useState(0);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState(false);
  const [currentNode, setCurrentNode] = useState("");
  const restoreStarted = useRef(false);

  const reset = useCallback((clearGoal = false) => {
    if (clearGoal) setGoal("");
    setStatus("idle");
    setDepartment(null);
    setRouteMode(null);
    setRouteNote("");
    setRouteProvider("");
    setRouteModel("");
    setThreadId("");
    setNodes([]);
    setCalls([]);
    setPending(null);
    setAnswer("");
    setMs(0);
    setError("");
    setRestored(false);
    setCurrentNode("");
  }, []);

  const onEvent = useCallback((event: GraphEvent | MetaEvent) => {
    if (event.type === "meta") {
      if (event.store) setStore(event.store);
      if (isDepartmentId(event.department)) setDepartment(event.department);
      if (event.departmentMode) setRouteMode(event.departmentMode);
      if (event.routeNote !== undefined) setRouteNote(event.routeNote);
      if (event.departmentProvider !== undefined) setRouteProvider(event.departmentProvider);
      if (event.departmentModel !== undefined) setRouteModel(event.departmentModel);
      if (event.checkpoint) {
        setThreadId(event.checkpoint.threadId);
        setStatus(event.checkpoint.status);
      }
      if (event.error) setError(event.error);
      return;
    }
    if (event.type === "run_start") {
      setThreadId(event.threadId);
      setStatus("running");
      window.history.replaceState({}, "", `/ceo?thread=${encodeURIComponent(event.threadId)}`);
    } else if (event.type === "node_start") {
      setCurrentNode(event.node);
      setStatus("running");
    } else if (event.type === "node_end") {
      setCurrentNode("");
      setNodes((rows) => {
        const row: NodeTrace = { node: event.node, label: event.label, ms: event.ms, tokens: 0, note: event.note, at: new Date().toISOString() };
        const key = `${event.step}:${event.node}`;
        const index = rows.findIndex((entry) => `${entry.node}:${entry.at}` === key);
        if (index === -1) return [...rows, row];
        return rows.map((entry, position) => position === index ? row : entry);
      });
    } else if (event.type === "tool") {
      setCalls((rows) => [...rows, { ...event.call, node: event.node, key: `${event.node}:${rows.length}:${event.call.name}` }]);
    } else if (event.type === "interrupt") {
      setPending({ key: event.key, question: event.question, options: event.options, detail: event.detail, node: event.node });
      setStatus("interrupted");
    } else if (event.type === "node_error") {
      setError(event.error);
    } else if (event.type === "run_end") {
      setStatus(event.status);
      setMs(event.ms);
      if (event.answer) setAnswer(event.answer);
      if (event.status === "done") setPending(null);
      setCurrentNode("");
    }
  }, []);

  const execute = useCallback(async (body: Record<string, unknown>) => {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/graph", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      await streamEvents(response, onEvent);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      setStatus("failed");
    } finally {
      setRunning(false);
    }
  }, [onEvent]);

  const run = useCallback(async () => {
    reset();
    await execute({ kind: "ceo", goal: goal.trim(), department: selected, mode, dry });
  }, [dry, execute, goal, mode, reset, selected]);

  const respond = useCallback(async (answer: string) => {
    if (!pending || !threadId) return;
    setPending(null);
    await execute({ kind: "ceo", resume: { threadId, answer, key: pending.key } });
  }, [execute, pending, threadId]);

  useEffect(() => {
    if (restoreStarted.current) return;
    restoreStarted.current = true;
    const id = new URLSearchParams(window.location.search).get("thread");
    if (!id) return;
    setRunning(true);
    void fetch(`/api/graph?threadId=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as {
          error?: string;
          store?: string;
          checkpoint?: {
            threadId: string;
            goal: string;
            status: RunStatus;
            state: { department?: unknown; mode?: "supervised" | "auto"; dry?: boolean; answer?: string };
            trace: NodeTrace[];
            pending?: Pending;
            ms: number;
          };
        };
        if (!response.ok || !body.checkpoint) throw new Error(body.error || `HTTP ${response.status}`);
        const checkpoint = body.checkpoint;
        reset();
        setGoal(checkpoint.goal);
        setThreadId(checkpoint.threadId);
        setStatus(checkpoint.status);
        setStore(body.store ?? "");
        setMode(checkpoint.state.mode === "auto" ? "auto" : "supervised");
        setDry(checkpoint.state.dry === true);
        if (isDepartmentId(checkpoint.state.department)) {
          setDepartment(checkpoint.state.department);
          setSelected(checkpoint.state.department);
        }
        setRouteMode("reprise");
        setNodes(checkpoint.trace ?? []);
        setCalls((checkpoint.trace ?? []).flatMap((row, rowIndex) => (row.tools ?? []).map((call, callIndex) => ({ ...call, node: row.node, key: `${rowIndex}:${callIndex}:${call.name}` }))));
        setPending(checkpoint.pending ?? null);
        setAnswer(checkpoint.state.answer ?? "");
        setMs(checkpoint.ms ?? 0);
        setRestored(true);
      })
      .catch((problem) => {
        setError(problem instanceof Error ? problem.message : String(problem));
        setStatus("failed");
      })
      .finally(() => setRunning(false));
  }, [reset]);

  const counts = useMemo(() => {
    const perDepartment = Object.fromEntries(DEPARTMENTS.map((entry) => [entry.id, 0])) as Record<DepartmentId, number>;
    const perTool: Record<string, number> = {};
    for (const call of calls) {
      perTool[call.name] = (perTool[call.name] ?? 0) + 1;
      const owner = departmentForTool(call.name);
      if (owner) perDepartment[owner] += 1;
    }
    return { perDepartment, perTool };
  }, [calls]);

  const routeNoteText = routeNote
    ? copy.routeNotes[routeNote as keyof typeof copy.routeNotes] ?? routeNote
    : "";

  return (
    <main className="zco-page" lang={lang} dir={dirOf(lang)}>
      <header className="zco-head">
        <p className="zco-kicker">{copy.kicker}</p>
        <h1>{copy.title} <span>{copy.accent}</span></h1>
        <p className="zco-lead">{copy.lead}</p>
      </header>

      <section className="zco-ceo" aria-label={copy.ceoRole}>
        <div className="zco-ceo-mark" aria-hidden="true">Z</div>
        <div><span>ZIN CEO</span><h2>{copy.ceoRole}</h2></div>
        <strong><bdi dir="ltr">{CEO_TOOL_COUNT}</bdi><small>{copy.realTools}</small></strong>
      </section>
      <div className="zco-wire" aria-hidden="true">{DEPARTMENTS.map((entry) => <span key={entry.id} />)}</div>

      <section className="zco-departments" aria-label={copy.department}>
        {departments.map((item, departmentIndex) => {
          const text = copy.departments[item.id];
          const offset = departments.slice(0, departmentIndex).reduce((total, entry) => total + entry.tools.length, 0);
          return (
            <article className="zco-department" key={item.id} data-active={department === item.id} data-selected={selected === item.id}>
              <button type="button" className="zco-department-select" onClick={() => setSelected(item.id)} disabled={running} aria-label={`${copy.select}: ${item.label}`}>
                <span className="zco-mark" aria-hidden="true">{item.mark}</span>
                <span><b>{item.label}</b><small>{text.title}</small></span>
                <span className="zco-department-stats"><bdi dir="ltr">{item.tools.length} {copy.tools} · {counts.perDepartment[item.id]} {copy.calls}</bdi></span>
              </button>
              <p className="zco-role">{text.role}</p>
              <p>{text.note}</p>
              <ol className="zco-tools">
                {item.tools.map((tool, toolIndex) => (
                  <li key={tool.name} data-called={(counts.perTool[tool.name] ?? 0) > 0}>
                    <span className="zco-number" dir="ltr">{String(offset + toolIndex + 1).padStart(2, "0")}</span>
                    <span className="zco-tool-name"><code dir="ltr">{tool.name}</code><small>{tool.label}</small></span>
                    <span className="zco-call-count" dir="ltr" title={tool.signature}>{counts.perTool[tool.name] ?? 0}</span>
                  </li>
                ))}
              </ol>
              <p className="zco-limit">{text.limit}</p>
              <Link href={item.href} className="zco-module">{copy.open} ↗</Link>
            </article>
          );
        })}
      </section>

      <section className="zco-console" aria-labelledby="zco-console-title">
        <div className="zco-console-head">
          <div><p className="zco-kicker">CEO → {department?.toUpperCase() ?? "…"}</p><h2 id="zco-console-title">{copy.objective}</h2></div>
          {threadId ? <button type="button" className="zco-secondary" onClick={() => { reset(true); window.history.replaceState({}, "", "/ceo"); }} disabled={running}>{copy.newRun}</button> : null}
        </div>
        <label className="zco-goal">
          <span>{copy.objective}</span>
          <textarea value={goal} onChange={(event) => setGoal(event.target.value)} placeholder={copy.placeholder} rows={4} disabled={running} />
        </label>
        <div className="zco-controls">
          <label><span>{copy.department}</span><select value={selected} onChange={(event) => setSelected(event.target.value as DepartmentSelection)} disabled={running}><option value="auto">{copy.autoDepartment}</option>{departments.map((entry) => <option value={entry.id} key={entry.id}>{entry.label} · {copy.departments[entry.id].role}</option>)}</select></label>
          <div className="zco-segment" role="group" aria-label={copy.department}><button type="button" data-on={mode === "supervised"} onClick={() => setMode("supervised")} disabled={running}>{copy.supervised}</button><button type="button" data-on={mode === "auto"} onClick={() => setMode("auto")} disabled={running}>{copy.automatic}</button></div>
          <label className="zco-dry"><input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} disabled={running} /><span>{dry ? copy.dry : copy.live}</span></label>
          <button type="button" className="zco-run" onClick={() => void run()} disabled={running || goal.trim().length < 3}>{running ? copy.running : copy.run}</button>
        </div>

        <div className="zco-run-meta" aria-live="polite">
          <span className="zco-status" data-status={status}>{copy.status[status]}</span>
          {routeMode ? <span>{copy.route}: <bdi dir="ltr">{copy.routeModes[routeMode]}</bdi></span> : null}
          {department ? <span>{copy.department}: <bdi dir="ltr">{department.toUpperCase()}</bdi></span> : null}
          {threadId ? <span>{copy.checkpoint}: <code dir="ltr">{threadId}</code></span> : null}
          {store ? <span>{copy.store}: <bdi dir="ltr">{store}</bdi></span> : null}
          {ms > 0 ? <span dir="ltr">{ms} ms</span> : null}
          {currentNode ? <span dir="ltr">node: {currentNode}</span> : null}
        </div>
        {routeProvider || routeModel ? <p className="zco-route-note" dir="ltr">{routeProvider} {routeModel}</p> : null}
        {routeNoteText ? <p className="zco-route-note">{routeNoteText}</p> : null}
        {restored ? <p className="zco-restored">{copy.restored}</p> : null}
        {error ? <p className="zco-error" role="alert">{error}</p> : null}

        {pending ? (
          <section className="zco-approval">
            <p className="zco-kicker">{copy.approval}</p>
            <h3>{pending.question}</h3>
            {pending.detail ? <pre>{pending.detail}</pre> : null}
            <div>{pending.options.map((option) => <button type="button" key={option} onClick={() => void respond(option)} disabled={running}>{option}</button>)}</div>
            <p>{copy.approvalNote}</p>
          </section>
        ) : null}

        {answer ? <section className="zco-answer"><p className="zco-kicker">{copy.answer}{dry ? " · dry run" : ""}</p><div>{answer}</div></section> : null}

        <section className="zco-trace">
          <h3>{copy.trace}</h3>
          {!nodes.length && !calls.length ? <p className="zco-empty">{copy.noRun}</p> : null}
          {nodes.length ? <ol className="zco-nodes">{nodes.map((node, index) => <li key={`${node.node}:${node.at}:${index}`}><span dir="ltr">{String(index + 1).padStart(2, "0")}</span><div><b>{node.label}</b><small dir="ltr">{node.node}{node.note ? ` · ${node.note}` : ""}</small></div><bdi dir="ltr">{node.ms} ms</bdi></li>)}</ol> : null}
          {calls.length ? <ol className="zco-calls">{calls.map((call) => <li key={call.key} data-ok={call.ok}><span aria-hidden="true">{call.ok ? "✓" : "×"}</span><div><b dir="ltr">studioToolRunner → {call.name}.run</b><small>{copy.functionLabel} · {call.summary}</small></div><bdi dir="ltr">{call.ms} ms</bdi></li>)}</ol> : null}
          {status === "done" && !calls.length ? <p className="zco-empty">{copy.noTools}</p> : null}
        </section>
      </section>

      <section className="zco-limits">
        <h2>{copy.limitsTitle}</h2>
        <ul>{copy.limits.map((line) => <li key={line}>{line}</li>)}</ul>
      </section>
    </main>
  );
}
