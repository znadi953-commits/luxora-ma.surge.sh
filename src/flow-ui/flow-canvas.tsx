"use client";

/* The workflow canvas — the editor surface of /flow.
 *
 * What it is: the same workflow this page always had (inputs → AI → web → code → if → image →
 * output, each step's result available to the next), drawn as a graph instead of a column of
 * cards. The visual language — a dotted board, rounded node cards with their icon in a tile, ports
 * on both sides, curved connections that carry the true/false labels of a branch, a rail of tools,
 * a zoom cluster, an Execute pill, a logs drawer — is a common one for node editors; every pixel
 * here is drawn by this project's own CSS and its own SVG set (src/flow-ui/glyphs.tsx). No image,
 * no icon font, no code and no logo from anybody else is used.
 *
 * Everything on this surface does something:
 *   · a node         → opens its settings in the panel
 *   · its + port     → adds a step right after it
 *   · Execute        → runs the workflow for real (/api/flow/run through the free router)
 *   · the rail       → add, templates, knowledge, list, export, import, fit
 *   · the toolbar    → zoom, fit, layout, delete
 *   · the logs bar   → the real lines of the last run
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { STEP_INFO, type Flow, type StepKind, type StepRun } from "@/flow/types";

import { Glyph, STEP_GLYPH, type GlyphName } from "./glyphs";

import "./flow-canvas.css";

export type LogLine = { at: number; level: "info" | "ok" | "warn" | "error"; text: string };

/* the geometry of the board: a square icon card with its name underneath, the way a canvas of
   this kind reads best — the icon carries the meaning at a glance, the words sit under it */
const NODE_W = 152;
const CARD = 78;
const NODE_H = 150;
const GAP_X = 92;
const BRANCH_DY = 196;
const PAD = 76;
const cardX = (x: number) => x + (NODE_W - CARD) / 2;

const ADDABLE: StepKind[] = ["llm", "web", "knowledge", "code", "if", "template", "image", "facebook", "telegram", "x", "instagram", "output"];

type Props = {
  flow: Flow;
  runs: StepRun[];
  running: boolean;
  selected: number | null;
  onSelect: (index: number | null) => void;
  onRun: () => void;
  onStop: () => void;
  onAdd: (after: number, kind: StepKind) => void;
  onMove: (index: number, delta: number) => void;
  onDelete: (index: number) => void;
  onExport: () => void;
  onImport: () => void;
  onTemplates: () => void;
  onKnowledge: () => void;
  /** the agent team: a graph rather than a chain, on the same page (T147) */
  onAgents: () => void;
  onList: () => void;
  view: "editor" | "executions" | "evaluations";
  onView: (view: "editor" | "executions" | "evaluations") => void;
  logs: LogLine[];
  panelTitle?: string;
  panel?: ReactNode;
  onClosePanel?: () => void;
  /** shown instead of the board when the view is not the editor */
  overlay?: ReactNode;
};

type Place = { index: number; x: number; y: number };

/** The chain as coordinates: one row, and a branch under every If. */
function place(steps: Flow["steps"]): Place[] {
  return steps.map((_, index) => ({ index, x: PAD + index * (NODE_W + GAP_X), y: PAD }));
}

const statusColour: Record<string, string> = {
  done: "#16a34a",
  error: "#dc2626",
  running: "#d97706",
  skipped: "#94a3b8",
};

const subtitle = (step: Flow["steps"][number]): string => {
  switch (step.kind) {
    case "input":
      return `${step.fields?.length ?? 0} field${(step.fields?.length ?? 0) === 1 ? "" : "s"}`;
    case "llm":
      return `llm · ${step.model ?? "auto"}`;
    case "web":
      return `web · ${step.mode ?? "search"}`;
    case "knowledge":
      return `knowledge · top ${step.topK ?? 4}`;
    case "code":
      return "javascript";
    case "if":
      return `if · ${step.op ?? "not_empty"}`;
    case "template":
      return "template";
    case "image":
      return `image · ${step.ratio ?? "1:1"}`;
    case "output":
      return "output";
    default:
      return "";
  }
};

/** A step that cannot run as it stands: no prompt, no code, no text to work on. */
function incomplete(step: Flow["steps"][number]): boolean {
  if (step.kind === "llm") return !String(step.prompt ?? "").trim();
  if (step.kind === "code") return !String(step.code ?? "").trim();
  if (step.kind === "template" || step.kind === "output" || step.kind === "image") return !String(step.text ?? "").trim();
  if (step.kind === "knowledge") return !String(step.base ?? "").trim();
  if (step.kind === "if") return !String(step.left ?? "").trim();
  return false;
}

export function FlowCanvas(props: Props) {
  const { flow, runs, running, selected, view } = props;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [adding, setAdding] = useState<number | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const stage = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [space, setSpace] = useState(false);

  const places = useMemo(() => place(flow.steps), [flow.steps]);
  const width = places.length ? places[places.length - 1]!.x + NODE_W + PAD + 60 : 900;

  /* Fit the chain, but never shrink a short one to a pincushion: below full size only when the
     chain really is wider than the board, and then vertically centred. */
  const fit = useCallback(() => {
    const box = stage.current;
    if (!box) return;
    /* on a phone a chain squeezed to half size is unreadable: keep it legible and let the thumb
       pan along it instead */
    const floor = box.clientWidth < 520 ? 0.62 : 0.45;
    const scale = width + 80 <= box.clientWidth ? 1 : Math.max(floor, (box.clientWidth - 90) / width);
    const rowHeight = NODE_H + BRANCH_DY;
    const margin = Math.max(16, (box.clientHeight - rowHeight * scale) / 2 - 10);
    setZoom(Number(scale.toFixed(2)));
    setPan({ x: Math.max(24, (box.clientWidth - width * scale) / 2 - 30), y: margin });
  }, [width]);

  useEffect(() => {
    fit();
  }, [flow.id, fit]);

  /* the settings panel takes room from the board: re-fit so no node hides behind it */
  useEffect(() => {
    const timer = window.setTimeout(fit, 60);
    return () => window.clearTimeout(timer);
  }, [props.panel ? 1 : 0, fit]);

  /* space (or the pan tool) turns a drag into a pan, the way every editor does it */
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space" && !(event.target as HTMLElement)?.closest("input,textarea")) setSpace(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpace(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const edges = places.slice(0, -1).map((from, index) => {
    const to = places[index + 1]!;
    const isBranch = flow.steps[index]?.kind === "if";
    return {
      key: `${from.index}-${to.index}`,
      x1: cardX(from.x) + CARD,
      y1: from.y + CARD / 2,
      x2: cardX(to.x),
      y2: to.y + CARD / 2,
      label: isBranch ? "true" : "",
    };
  });

  return (
    <section className="fc">
      {/* ── the head of the editor ─────────────────────────────────────── */}
      <header className="fc-head">
        <div className="fc-crumb">
          <span className="fc-crumb-root">
            <Glyph name="layout" size={15} /> {flow.emoji} {flow.name || "Untitled"}
          </span>
          <span className="fc-crumb-sep">/</span>
          <span className="fc-crumb-page">Workflow</span>
        </div>
        <div className="fc-tabs" role="tablist" aria-label="Workflow views">
          {(["editor", "executions", "evaluations"] as const).map((name) => (
            <button key={name} type="button" role="tab" aria-selected={view === name} onClick={() => props.onView(name)}>
              {name === "editor" ? "Editor" : name === "executions" ? "Executions" : "Evaluations"}
            </button>
          ))}
        </div>
        <button type="button" className="fc-publish" onClick={props.onExport} title="Export this workflow as a .json file">
          Export <Glyph name="chevron" size={14} />
        </button>
      </header>

      <div className="fc-body">
        {/* ── the rail: every button is an action of this page ────────── */}
        <nav className="fc-rail" aria-label="Workflow tools">
          <button type="button" className="warm" onClick={props.onList} title="Your workflows" aria-label="Your workflows">
            <Glyph name="book" />
          </button>
          <button type="button" onClick={props.onTemplates} title="Start from a template" aria-label="Templates">
            <Glyph name="copy" />
          </button>
          <button type="button" onClick={() => setAdding(flow.steps.length - 1)} title="Add a step" aria-label="Add a step">
            <Glyph name="plus" />
          </button>
          <span className="fc-rail-line" />
          <button type="button" onClick={fit} title="Fit the workflow in the view" aria-label="Fit">
            <Glyph name="fit" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))} title="Zoom in" aria-label="Zoom in">
            <Glyph name="zoomIn" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))} title="Zoom out" aria-label="Zoom out">
            <Glyph name="zoomOut" />
          </button>
          <span className="fc-rail-line" />
          <button type="button" onClick={props.onKnowledge} title="Knowledge bases (documents the steps can read)" aria-label="Knowledge">
            <Glyph name="knowledge" />
          </button>
          <button type="button" onClick={props.onAgents} title="Agent team — a graph with cycles and an approval stop" aria-label="Agent team">
            <Glyph name="spark" />
          </button>
          <button type="button" onClick={props.onImport} title="Import a workflow file" aria-label="Import">
            <Glyph name="upload" />
          </button>
        </nav>

        {/* ── the board ──────────────────────────────────────────────── */}
        <div
          className={`fc-stage${space ? " panning" : ""}`}
          ref={stage}
          onPointerDown={(event) => {
            const target = event.target as HTMLElement;
            /* panning with the pointer must not swallow clicks: anything interactive keeps its own
               event, only the bare board and its wires start a drag */
            if (target.closest("button, a, input, textarea, select, label, .fc-node, .fc-panel, .fc-addmenu")) return;
            drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
            (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
            setAdding(null);
            props.onSelect(null);
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            setPan({ x: drag.current.panX + (event.clientX - drag.current.x), y: drag.current.panY + (event.clientY - drag.current.y) });
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {view !== "editor" ? (
            <div className="fc-overlay">{props.overlay}</div>
          ) : (
            <div className="fc-world" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
              <svg className="fc-wires" width={width} height={NODE_H + BRANCH_DY + PAD * 2}>
                {edges.map((edge) => {
                  const mid = (edge.x1 + edge.x2) / 2;
                  return (
                    <g key={edge.key}>
                      <path d={`M ${edge.x1} ${edge.y1} C ${mid} ${edge.y1}, ${mid} ${edge.y2}, ${edge.x2} ${edge.y2}`} />
                      {edge.label ? (
                        <text x={mid} y={edge.y1 - 9} textAnchor="middle" className="fc-wire-label">
                          {edge.label}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
                {/* the false branch of every If: it goes down, and it says so */}
                {places.map((node) => {
                  const step = flow.steps[node.index];
                  if (step?.kind !== "if") return null;
                  /* the "otherwise" wire leaves the low port and drops straight onto the ghost node
                     underneath, so it never loops back over its own card */
                  const x1 = cardX(node.x) + CARD;
                  const y1 = node.y + CARD * 0.72;
                  const x2 = node.x + 16 + NODE_W / 2;
                  const y2 = node.y + BRANCH_DY;
                  return (
                    <g key={`false-${node.index}`}>
                      <path d={`M ${x1} ${y1} C ${x1 + 34} ${y1 + 30}, ${x2} ${y2 - 54}, ${x2} ${y2}`} className="dashed" />
                      <text x={x1 + 30} y={y1 + 16} textAnchor="middle" className="fc-wire-label">
                        false
                      </text>
                    </g>
                  );
                })}
              </svg>

              {places.map((node) => {
                const step = flow.steps[node.index]!;
                const state = runs[node.index];
                const isSelected = selected === node.index;
                const needsWork = incomplete(step);
                return (
                  <div
                    key={step.id + node.index}
                    className="fc-node"
                    data-kind={step.kind}
                    data-selected={isSelected ? "1" : undefined}
                    data-status={state?.status ?? ""}
                    style={{ left: node.x, top: node.y, width: NODE_W }}
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onSelect(node.index);
                    }}
                    onDoubleClick={() => props.onSelect(node.index)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") props.onSelect(node.index);
                      if (event.key === "Delete" || event.key === "Backspace") props.onDelete(node.index);
                    }}
                    aria-label={`${step.name} — ${STEP_INFO[step.kind].label}`}
                  >
                    <span className="fc-card" data-kind={step.kind}>
                      <Glyph name={STEP_GLYPH[step.kind] ?? "spark"} size={30} />
                      <span className="fc-port left" />
                      {step.kind === "if" ? (
                        <>
                          <span className="fc-port right top" />
                          <span className="fc-port right low" />
                        </>
                      ) : (
                        <span className="fc-port right" />
                      )}
                      {state?.status === "done" ? (
                        <span className="fc-badge ok" title="done">
                          <Glyph name="check" size={11} />
                        </span>
                      ) : null}
                      {state?.status === "error" ? (
                        <span className="fc-badge bad" title={state.error || "error"}>
                          !
                        </span>
                      ) : null}
                      {state?.status === "skipped" ? <span className="fc-badge skip" title="skipped">⏭</span> : null}
                      {needsWork && !state ? (
                        <span className="fc-badge warn" title="This step has nothing to work on yet — open it and fill it in">
                          <Glyph name="warn" size={11} />
                        </span>
                      ) : null}
                    </span>
                    <span className="fc-label">
                      <b>{step.name}</b>
                      <em>{subtitle(step)}</em>
                      <i>{`{{${step.id}}}`}</i>
                    </span>
                  </div>
                );
              })}

              {/* the false branch node of an If: the honest consequence of "otherwise" */}
              {places.map((node) => {
                const step = flow.steps[node.index];
                if (step?.kind !== "if") return null;
                const label =
                  step.otherwise === "stop"
                    ? "Stops here"
                    : step.otherwise
                      ? `Skips ${step.otherwise.replace("skip", "")} step${step.otherwise === "skip1" ? "" : "s"}`
                      : "Stops here";
                return (
                  <div
                    key={`ghost-${node.index}`}
                    className="fc-ghost"
                    style={{ left: node.x + 16, top: node.y + BRANCH_DY }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="fc-card ghost">
                      <Glyph name={step.otherwise && step.otherwise !== "stop" ? "chevron" : "stop"} size={22} />
                    </span>
                    <span className="fc-label">
                      <b>{label}</b>
                      <em>otherwise</em>
                    </span>
                  </div>
                );
              })}

              {/* add a step at the end of the chain */}
              <button
                type="button"
                className="fc-plus"
                style={{ left: places.length ? places[places.length - 1]!.x + NODE_W + 6 : PAD, top: PAD + CARD / 2 - 18 }}
                onClick={(event) => {
                  event.stopPropagation();
                  setAdding(flow.steps.length - 1);
                }}
                aria-label="Add a step at the end"
                title="Add a step"
              >
                <Glyph name="plus" size={18} />
              </button>

              {adding !== null ? (
                <div
                  className="fc-addmenu"
                  style={{
                    /* the menu holds twelve steps now (the four networks included): it is clamped to
                       the board so it never runs off the right edge of the card, and it scrolls
                       inside itself on a short screen */
                    left: Math.max(
                      12,
                      Math.min((places[adding]?.x ?? PAD) + NODE_W + 44, width - 272 - 16),
                    ),
                    top: (places[adding]?.y ?? PAD) + CARD / 2 - 20,
                  }}
                  onClick={(event) => event.stopPropagation()}
                  role="menu"
                >
                  <b>Add a step</b>
                  {ADDABLE.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        props.onAdd(adding, kind);
                        setAdding(null);
                      }}
                    >
                      <span className="fc-tile tiny" data-kind={kind}>
                        <Glyph name={STEP_GLYPH[kind] as GlyphName} size={15} />
                      </span>
                      <span>
                        {STEP_INFO[kind].label}
                        <em>{STEP_INFO[kind].hint}</em>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {/* ── the floating tools of the board ─────────────────────── */}
          {view === "editor" ? (
            <>
              <div className="fc-toolbar" role="toolbar" aria-label="Board">
                <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))} aria-label="Zoom in" title="Zoom in">
                  <Glyph name="plus" size={17} />
                </button>
                <button type="button" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))} aria-label="Zoom out" title="Zoom out">
                  <Glyph name="search" size={17} />
                </button>
                <button type="button" onClick={fit} aria-label="Fit" title="Fit">
                  <Glyph name="fit" size={17} />
                </button>
                <button type="button" onClick={props.onTemplates} aria-label="Templates" title="Templates">
                  <Glyph name="copy" size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => selected !== null && props.onDelete(selected)}
                  aria-label="Delete the selected step"
                  title="Delete the selected step"
                  disabled={selected === null}
                >
                  <Glyph name="trash" size={17} />
                </button>
              </div>

              <div className="fc-zoom" role="group" aria-label="Zoom">
                <button type="button" onClick={fit} aria-label="Fit" title="Fit">
                  <Glyph name="fit" size={16} />
                </button>
                <button type="button" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))} aria-label="Zoom out">
                  −
                </button>
                <span>{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))} aria-label="Zoom in">
                  +
                </button>
                <button type="button" onClick={() => setPan({ x: 24, y: 8 })} aria-label="Centre" title="Centre">
                  <Glyph name="pan" size={16} />
                </button>
              </div>

              <button type="button" className={`fc-execute${running ? " busy" : ""}`} onClick={running ? props.onStop : props.onRun}>
                {running ? <Glyph name="stop" size={15} /> : <Glyph name="play" size={15} />}
                {running ? "Stop" : "Execute"}
              </button>
            </>
          ) : null}
        </div>

        {/* ── the settings panel of the selected step ─────────────────── */}
        {props.panel ? (
          <aside className="fc-panel" aria-label={props.panelTitle || "Step settings"}>
            <header>
              <b>{props.panelTitle}</b>
              <button type="button" onClick={props.onClosePanel} aria-label="Close the panel">
                ✕
              </button>
            </header>
            <div className="fc-panel-body">{props.panel}</div>
          </aside>
        ) : null}
      </div>

      {/* ── the logs: the real lines of the last run ────────────────── */}
      <footer className={`fc-logs${logsOpen ? " open" : ""}`}>
        <button type="button" onClick={() => setLogsOpen((open) => !open)} aria-expanded={logsOpen}>
          <Glyph name="gauge" size={15} /> Logs
          <span className="fc-logs-count">{props.logs.length}</span>
          <Glyph name="chevron" size={14} />
        </button>
        {logsOpen ? (
          <ol>
            {props.logs.length ? (
              props.logs.map((line, index) => (
                <li key={index} data-level={line.level}>
                  <time>
                    {new Date(line.at).toLocaleTimeString("en-GB", { hour12: false })}
                  </time>
                  {line.text}
                </li>
              ))
            ) : (
              <li data-level="info">Nothing yet — press Execute and every step reports here.</li>
            )}
          </ol>
        ) : null}
      </footer>
    </section>
  );
}

export const STATUS_COLOUR = statusColour;
