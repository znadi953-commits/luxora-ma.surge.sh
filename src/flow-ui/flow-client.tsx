"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { prepareFile } from "@/chat-pro/attachments";
import { addDocument, createBase, deleteBase, listBases, removeDocument, type KnowledgeBase } from "@/flow/knowledge";
import { runFlow, variablesBefore, type RunResult } from "@/flow/run";
import { TEMPLATES } from "@/flow/templates";
import { STEP_INFO, newStep, uid, type Flow, type Step, type StepKind, type StepRun } from "@/flow/types";
import { RichText } from "@/router-ui/rich-text";

import { AgentTeamPanel } from "./agent-team-panel";
import { FlowCanvas, type LogLine } from "./flow-canvas";
import { Glyph, STEP_GLYPH } from "./glyphs";

/* Workflows: the chain inputs → AI → web / knowledge / code / if → image → output, run on this
   site's free AI Router — plus "Knowledge": documents searched for the passages that answer a
   question.
 *
 * The steps are drawn as a graph by FlowCanvas (./flow-canvas.tsx): a dotted board, node cards,
 * curved wires, the true/false branch of an If, a tool rail, zoom, Execute and a logs drawer.
 * The step settings and the run values live in the panel on the right, so the board stays clean.
 * Nothing is a mock: Execute runs /api/flow/run, and the logs are its lines. */

const STORE = "flow.flows.v1";
const CURRENT = "flow.current.v1";
const RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"];
const OPS: { id: NonNullable<Step["op"]>; label: string; needsRight: boolean }[] = [
  { id: "not_empty", label: "is not empty", needsRight: false },
  { id: "empty", label: "is empty", needsRight: false },
  { id: "contains", label: "contains", needsRight: true },
  { id: "not_contains", label: "does not contain", needsRight: true },
  { id: "equals", label: "equals", needsRight: true },
  { id: "not_equals", label: "is not", needsRight: true },
  { id: "gt", label: "> (number)", needsRight: true },
  { id: "lt", label: "< (number)", needsRight: true },
];

type Catalog = { providers: { id: string; name: string; models: string[] }[] };

function loadFlows(): Flow[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((flow) => flow && Array.isArray(flow.steps)) : [];
  } catch {
    return [];
  }
}

function fromTemplate(index: number): Flow {
  const template = TEMPLATES[index];
  return { ...structuredClone(template), id: uid("f"), updatedAt: Date.now() };
}

function nextIndex(flow: Flow): number {
  let max = 0;
  for (const step of flow.steps) {
    const n = Number(/(\d+)$/.exec(step.id)?.[1] ?? 0);
    if (n > max) max = n;
  }
  return max + 1;
}

function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function VarChips({ vars, onPick }: { vars: string[]; onPick: (text: string) => void }) {
  if (!vars.length) return null;
  return (
    <div className="fl-vars" aria-label="Variables">
      {vars.map((name) => (
        <button key={name} type="button" className="fl-var" onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(name)} title="Insert">
          {name}
        </button>
      ))}
    </div>
  );
}

/* A textarea that knows where its caret is, so a variable chip lands there. */
function VarText({
  value,
  onChange,
  vars,
  rows = 3,
  placeholder,
  mono,
}: {
  value: string;
  onChange: (value: string) => void;
  vars: string[];
  rows?: number;
  placeholder?: string;
  mono?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (text: string) => {
    const el = ref.current;
    if (!el) return onChange(value + text);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + text.length;
    });
  };
  return (
    <>
      <textarea ref={ref} className={`vc-textarea fl-text${mono ? " fl-mono" : ""}`} rows={rows} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      <VarChips vars={vars} onPick={insert} />
    </>
  );
}

function StepEditor({
  step,
  vars,
  bases,
  catalog,
  onChange,
}: {
  step: Step;
  vars: string[];
  bases: KnowledgeBase[];
  catalog: Catalog | null;
  onChange: (patch: Partial<Step>) => void;
}) {
  switch (step.kind) {
    case "input":
      return (
        <div className="fl-fields">
          {(step.fields ?? []).map((field, index) => (
            <div key={index} className="fl-field-row">
              <input
                className="rt-input fl-key"
                value={field.key}
                onChange={(event) => {
                  const fields = [...(step.fields ?? [])];
                  fields[index] = { ...field, key: event.target.value.replace(/[^\w-]/g, "").slice(0, 24) };
                  onChange({ fields });
                }}
                aria-label="Variable name"
                placeholder="key"
              />
              <input
                className="rt-input"
                value={field.label}
                onChange={(event) => {
                  const fields = [...(step.fields ?? [])];
                  fields[index] = { ...field, label: event.target.value };
                  onChange({ fields });
                }}
                aria-label="Label"
                placeholder="Label"
              />
              <label className="fl-check" title="Long text box">
                <input
                  type="checkbox"
                  checked={Boolean(field.long)}
                  onChange={(event) => {
                    const fields = [...(step.fields ?? [])];
                    fields[index] = { ...field, long: event.target.checked };
                    onChange({ fields });
                  }}
                />
                long
              </label>
              <button
                type="button"
                className="rt-btn rt-btn--ghost rt-btn--sm"
                onClick={() => onChange({ fields: (step.fields ?? []).filter((_, i) => i !== index) })}
                aria-label="Remove field"
                disabled={(step.fields ?? []).length <= 1}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            className="rt-btn rt-btn--sm"
            onClick={() => onChange({ fields: [...(step.fields ?? []), { key: `field${(step.fields ?? []).length + 1}`, label: "New field", value: "" }] })}
          >
            + Field
          </button>
        </div>
      );
    case "llm":
      return (
        <div className="fl-form">
          <label className="fl-label">
            Model
            <select className="rt-select" value={step.model || "auto"} onChange={(event) => onChange({ model: event.target.value })}>
              <option value="auto">Auto (free chain)</option>
              {catalog?.providers.map((provider) => (
                <optgroup key={provider.id} label={provider.name}>
                  {provider.models.map((model) => (
                    <option key={model} value={`${provider.id}/${model}`}>
                      {provider.name} · {model}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="fl-label">
            Temperature <b>{(step.temperature ?? 0.7).toFixed(1)}</b>
            <input type="range" min={0} max={1.5} step={0.1} value={step.temperature ?? 0.7} onChange={(event) => onChange({ temperature: Number(event.target.value) })} />
          </label>
          <span className="fl-sub">System (who the AI is — optional)</span>
          <VarText value={step.system ?? ""} onChange={(system) => onChange({ system })} vars={vars} rows={2} placeholder="You are a precise assistant…" />
          <span className="fl-sub">Prompt</span>
          <VarText value={step.prompt ?? ""} onChange={(prompt) => onChange({ prompt })} vars={vars} rows={4} placeholder="Write… using {{input.topic}}" />
        </div>
      );
    case "web":
      return (
        <div className="fl-form">
          <div className="rt-seg" role="group" aria-label="Web mode">
            <button type="button" aria-pressed={(step.mode ?? "search") === "search"} onClick={() => onChange({ mode: "search" })}>
              Search news + Wikipedia
            </button>
            <button type="button" aria-pressed={step.mode === "read"} onClick={() => onChange({ mode: "read" })}>
              Read the links
            </button>
          </div>
          <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={2} placeholder={step.mode === "read" ? "A text with https:// links" : "What to search"} />
        </div>
      );
    case "knowledge":
      return (
        <div className="fl-form">
          <label className="fl-label">
            Knowledge base
            <select className="rt-select" value={step.base ?? ""} onChange={(event) => onChange({ base: event.target.value })}>
              <option value="">— pick one —</option>
              {bases.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.name} ({base.docs.length} docs)
                </option>
              ))}
            </select>
          </label>
          {!bases.length ? <p className="rt-faint">Create one in the 📚 Knowledge tab first.</p> : null}
          <label className="fl-label">
            Passages <b>{step.topK ?? 4}</b>
            <input type="range" min={1} max={8} value={step.topK ?? 4} onChange={(event) => onChange({ topK: Number(event.target.value) })} />
          </label>
          <span className="fl-sub">Question</span>
          <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={2} />
        </div>
      );
    case "code":
      return (
        <div className="fl-form">
          <span className="fl-sub">
            JavaScript — <code>vars</code> holds every result ({vars.slice(0, 3).join(", ")}…); <code>return</code> the step's result. Runs isolated, 3 s max.
          </span>
          <VarText value={step.code ?? ""} onChange={(code) => onChange({ code })} vars={[]} rows={6} mono />
        </div>
      );
    case "if": {
      const op = OPS.find((item) => item.id === (step.op ?? "not_empty")) ?? OPS[0];
      return (
        <div className="fl-form">
          <span className="fl-sub">If</span>
          <VarText value={step.left ?? ""} onChange={(left) => onChange({ left })} vars={vars} rows={1} placeholder="{{llm1}}" />
          <select className="rt-select" value={op.id} onChange={(event) => onChange({ op: event.target.value as Step["op"] })}>
            {OPS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          {op.needsRight ? <input className="rt-input" value={step.right ?? ""} onChange={(event) => onChange({ right: event.target.value })} placeholder="value" /> : null}
          <label className="fl-label">
            Otherwise
            <select className="rt-select" value={step.otherwise ?? "stop"} onChange={(event) => onChange({ otherwise: event.target.value as Step["otherwise"] })}>
              <option value="stop">stop the workflow</option>
              <option value="skip1">skip the next step</option>
              <option value="skip2">skip the next 2 steps</option>
              <option value="skip3">skip the next 3 steps</option>
            </select>
          </label>
        </div>
      );
    }
    case "image":
      return (
        <div className="fl-form">
          <div className="rt-seg" role="group" aria-label="Ratio">
            {RATIOS.map((ratio) => (
              <button key={ratio} type="button" aria-pressed={(step.ratio ?? "1:1") === ratio} onClick={() => onChange({ ratio })}>
                {ratio}
              </button>
            ))}
          </div>
          <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={3} placeholder="Describe the picture (any language — it is rewritten in English)" />
        </div>
      );
    case "telegram":
    case "x":
    case "facebook":
    case "instagram":
      return <SocialForm step={step} vars={vars} onChange={onChange} />;
    default:
      return <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={step.kind === "output" ? 3 : 4} placeholder="Text with {{variables}}" />;
  }
}


/* What each network asks for, in the node's own words. Kept in one table so the settings panel, the
   hint and the audit all read the same source — and so a limit is written once. */
const NETWORK: Record<string, {
  label: string;
  chars: number;
  targetLabel: string | null;
  targetHint: string;
  image: "required" | "optional" | "none";
  where: string;
}> = {
  telegram: {
    label: "Telegram",
    chars: 4096,
    targetLabel: "Chat id",
    targetHint: "@mychannel, or the number in t.me/c/… — the bot must be a member",
    image: "optional",
    where: "Talk to @BotFather → /newbot → the token it gives you.",
  },
  x: {
    label: "X",
    chars: 280,
    targetLabel: null,
    targetHint: "Nothing to fill: the token belongs to the account that posts.",
    image: "optional",
    where: "developer.x.com → your app → Keys and tokens → user access token (OAuth 2.0, scope tweet.write).",
  },
  facebook: {
    label: "Facebook",
    chars: 63206,
    targetLabel: "Page id",
    targetHint: "The page's numeric id (Page settings → About), not its name",
    image: "optional",
    where: "developers.facebook.com → your app → Graph API Explorer → page access token with pages_manage_posts.",
  },
  instagram: {
    label: "Instagram",
    chars: 2200,
    targetLabel: "Instagram user id",
    targetHint: "The professional account's IG id, linked to the page",
    image: "required",
    where: "Same Meta app as Facebook, with instagram_basic + instagram_content_publish; the image must be a public URL.",
  },
};

function SocialForm({
  step,
  vars,
  onChange,
}: {
  step: Step;
  vars: string[];
  onChange: (patch: Partial<Step>) => void;
}) {
  const net = NETWORK[step.kind];
  if (!net) return null;
  const length = (step.text ?? "").length;
  const over = length > net.chars;
  return (
    <div className="fl-form">
      <span className="fl-sub">
        {net.label} · {length}/{net.chars} characters
        {over ? <b style={{ color: "var(--danger, #ff6b6b)" }}> — too long for {net.label}</b> : null}
      </span>
      <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={5} placeholder="The words to publish — {{variables}} allowed" />

      {net.targetLabel ? (
        <label className="fl-label">
          {net.targetLabel}
          <input
            className="rt-input"
            value={step.target ?? ""}
            onChange={(event) => onChange({ target: event.target.value })}
            placeholder={step.kind === "telegram" ? "@mychannel" : "17841400000000000"}
            spellCheck={false}
          />
          <em className="fl-hint" style={{ marginTop: 4 }}>{net.targetHint}</em>
        </label>
      ) : null}

      {net.image !== "none" ? (
        <label className="fl-label">
          Image URL {net.image === "required" ? "(required here)" : "(optional)"}
          <input
            className="rt-input"
            value={step.imageUrl ?? ""}
            onChange={(event) => onChange({ imageUrl: event.target.value })}
            placeholder="https://… (a public picture, or {{image3}} from an Image step)"
            spellCheck={false}
          />
        </label>
      ) : null}

      <label className="fl-label">
        Token
        <input
          className="rt-input"
          type="password"
          autoComplete="off"
          value={step.token ?? ""}
          onChange={(event) => onChange({ token: event.target.value.trim() })}
          placeholder="paste it — it stays in this browser"
          spellCheck={false}
        />
      </label>
      <p className="fl-hint">
        {net.where} The key is saved with this flow <b>in this browser only</b> and is sent to
        <code> /api/social/publish </code> at run time — never to our database, never written in a log.
        With no key the node composes the exact request, shows it, and sends nothing.
      </p>
    </div>
  );
}

function KnowledgeTab({ bases, onChange }: { bases: KnowledgeBase[]; onChange: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [pasteName, setPasteName] = useState("");
  const [paste, setPaste] = useState("");

  const upload = async (base: KnowledgeBase, files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    for (const file of Array.from(files)) {
      setBusy(`Reading ${file.name}…`);
      try {
        const prepared = await prepareFile(file);
        if (prepared.meta.kind !== "file") throw new Error(`${file.name}: pictures cannot be searched — add PDFs or text files.`);
        await addDocument(base.id, file.name, prepared.data);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    }
    setBusy("");
    onChange();
  };

  return (
    <section className="fl-kb">
      <div className="rt-card fl-kb-new">
        <b>📚 Knowledge bases</b>
        <p className="rt-faint">
          Add your menus, price lists, FAQs, contracts or course notes (PDF, TXT, Markdown, CSV…). A Knowledge step finds the passages that answer a question, and an AI step
          answers from them — like Dify's Knowledge. Everything stays in this browser.
        </p>
        <form
          className="fl-row"
          onSubmit={(event) => {
            event.preventDefault();
            void createBase(name).then(() => {
              setName("");
              onChange();
            });
          }}
        >
          <input className="rt-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="New base, e.g. Restaurant FAQ" />
          <button type="submit" className="rt-btn rt-btn--primary">
            + Create
          </button>
        </form>
      </div>
      {busy ? <p className="rt-faint">{busy}</p> : null}
      {error ? <p className="rt-error">⚠ {error}</p> : null}
      {bases.map((base) => (
        <div key={base.id} className="rt-card fl-kb-base">
          <div className="fl-row">
            <b>{base.name}</b>
            <span className="rt-faint">
              {base.docs.length} document{base.docs.length === 1 ? "" : "s"} · {base.docs.reduce((sum, doc) => sum + doc.passages, 0)} passages
            </span>
            <span className="rt-site-spacer" />
            <label className="rt-btn rt-btn--sm">
              + Files
              <input type="file" multiple hidden accept=".pdf,.txt,.md,.csv,.json,.html,.xml,text/*,application/pdf" onChange={(event) => void upload(base, event.target.files)} />
            </label>
            <button
              type="button"
              className="rt-btn rt-btn--ghost rt-btn--sm"
              onClick={() => {
                if (confirm(`Delete “${base.name}” and its documents?`)) void deleteBase(base.id).then(onChange);
              }}
            >
              🗑
            </button>
          </div>
          {base.docs.length ? (
            <ul className="fl-docs">
              {base.docs.map((doc) => (
                <li key={doc.id}>
                  📄 {doc.name} <span className="rt-faint">· {Math.round(doc.chars / 1000)}k chars · {doc.passages} passages</span>
                  <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void removeDocument(base.id, doc.id).then(onChange)} aria-label={`Remove ${doc.name}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rt-faint">No document yet — add files, or paste a text below.</p>
          )}
          <details className="fl-paste">
            <summary>Paste a text</summary>
            <input className="rt-input" value={pasteName} onChange={(event) => setPasteName(event.target.value)} placeholder="Name, e.g. Horaires & tarifs" />
            <textarea className="vc-textarea" rows={4} value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="Paste the text here" />
            <button
              type="button"
              className="rt-btn rt-btn--sm"
              disabled={!paste.trim()}
              onClick={() =>
                void addDocument(base.id, pasteName.trim() || "Pasted text", paste.trim()).then(() => {
                  setPaste("");
                  setPasteName("");
                  onChange();
                })
              }
            >
              Add
            </button>
          </details>
        </div>
      ))}
    </section>
  );
}

export function FlowClient() {
  const [tab, setTab] = useState<"flows" | "knowledge" | "agents">("flows");
  const [flows, setFlows] = useState<Flow[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [bases, setBases] = useState<KnowledgeBase[]>([]);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [runs, setRuns] = useState<StepRun[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"editor" | "executions" | "evaluations">("editor");
  const [panel, setPanel] = useState<Panel>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const abort = useRef<AbortController | null>(null);
  const importInput = useRef<HTMLInputElement | null>(null);

  const refreshBases = useCallback(() => void listBases().then(setBases).catch(() => setBases([])), []);

  useEffect(() => {
    const saved = loadFlows();
    const list = saved.length ? saved : [fromTemplate(0)];
    setFlows(list);
    const last = localStorage.getItem(CURRENT);
    setCurrentId(list.some((flow) => flow.id === last) ? last : list[0].id);
    setLoaded(true);
    refreshBases();
    fetch("/api/router/models", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Catalog | null) => data && setCatalog(data))
      .catch(() => undefined);
  }, [refreshBases]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(flows));
      if (currentId) localStorage.setItem(CURRENT, currentId);
    } catch {
      setNotice("This browser's storage is full — export your workflows.");
    }
  }, [flows, currentId, loaded]);

  const flow = flows.find((item) => item.id === currentId) ?? null;
  const inputStep = flow?.steps.find((step) => step.kind === "input");

  /* the run panel's values start from the fields' sample values */
  useEffect(() => {
    if (!inputStep) return setInputs({});
    setInputs((previous) => Object.fromEntries((inputStep.fields ?? []).map((field) => [field.key, previous[field.key] ?? field.value ?? ""])));
    setRuns([]);
    setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, JSON.stringify(inputStep?.fields?.map((field) => field.key))]);

  const updateFlow = (change: (flow: Flow) => Flow) => {
    if (!flow) return;
    setFlows((list) => list.map((item) => (item.id === flow.id ? { ...change(item), updatedAt: Date.now() } : item)));
  };
  const updateStep = (index: number, patch: Partial<Step>) => updateFlow((current) => ({ ...current, steps: current.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)) }));
  const moveStep = (index: number, delta: number) =>
    updateFlow((current) => {
      const steps = [...current.steps];
      const target = index + delta;
      if (target < 1 || target >= steps.length) return current; // the inputs stay first
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...current, steps };
    });
  const addStep = (kind: StepKind, after: number) => {
    updateFlow((current) => {
      const steps = [...current.steps];
      steps.splice(after + 1, 0, newStep(kind, nextIndex(current)));
      return { ...current, steps };
    });
  };

  const run = async () => {
    if (!flow || running) return;
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setResult(null);
    setRuns(flow.steps.map(() => ({ status: "waiting" })));
    setLogs([{ at: Date.now(), level: "info", text: `▶ run “${flow.name}” · ${flow.steps.length} steps` }]);
    try {
      const names = flow.steps.map((step) => step.name);
      const out = await runFlow(
        flow,
        inputs,
        (index, state) => {
          setRuns((list) => list.map((item, i) => (i === index ? state : item)));
          /* the logs drawer reads these lines: one per change of state, with the real timing */
          const name = names[index] ?? `step ${index + 1}`;
          if (state.status === "running") setLogs((all) => [...all, { at: Date.now(), level: "info", text: `▶ ${name}` }]);
          if (state.status === "done")
            setLogs((all) => [
              ...all,
              { at: Date.now(), level: "ok", text: `✓ ${name} · ${state.ms ? `${(state.ms / 1000).toFixed(1)}s` : "done"}${state.via ? ` · ${state.via}` : ""}` },
            ]);
          if (state.status === "error") setLogs((all) => [...all, { at: Date.now(), level: "error", text: `✕ ${name} · ${state.error ?? "failed"}` }]);
          if (state.status === "skipped") setLogs((all) => [...all, { at: Date.now(), level: "warn", text: `⏭ ${name} · skipped` }]);
        },
        controller.signal,
      );
      setLogs((all) => [...all, { at: Date.now(), level: out.stopped ? "warn" : "ok", text: out.stopped ? `⏹ stopped at ${out.stopped}` : `■ run finished · ${out.outputs.length} output(s)` }]);
      setPanel({ kind: "result" });
      setResult(out);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setResult({ outputs: [], images: [], stopped: message });
      setLogs((all) => [...all, { at: Date.now(), level: "error", text: `✕ run failed · ${message}` }]);
    } finally {
      setRunning(false);
      abort.current = null;
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as Partial<Flow>;
      if (!Array.isArray(data.steps) || !data.steps.length) throw new Error("not a workflow file");
      const imported: Flow = {
        id: uid("f"),
        name: String(data.name ?? "Imported workflow").slice(0, 80),
        description: String(data.description ?? "").slice(0, 300),
        emoji: String(data.emoji ?? "🧩").slice(0, 4),
        steps: data.steps.filter((step) => step && STEP_INFO[step.kind as StepKind]) as Step[],
        updatedAt: Date.now(),
      };
      setFlows((list) => [imported, ...list]);
      setCurrentId(imported.id);
      setNotice(`Imported “${imported.name}”.`);
    } catch (caught) {
      setNotice(`Could not import: ${caught instanceof Error ? caught.message : String(caught)}`);
    }
  };

  const removeStep = (index: number) => {
    if (!flow) return;
    const step = flow.steps[index];
    if (!step || step.kind === "input") {
      setNotice("The Inputs step cannot be removed: it is where the run starts.");
      return;
    }
    updateFlow((current) => ({ ...current, steps: current.steps.filter((_, i) => i !== index) }));
    setPanel(null);
    setRuns([]);
    setResult(null);
  };

  const outputsText = useMemo(() => result?.outputs.map((output) => output.text).join("\n\n---\n\n") ?? "", [result]);

  /* ── the four panels the board can open ─────────────────────────────────
     One at a time, on the right: a step's settings, the template shelf, the list of workflows,
     or the result of the last run. The board is never covered by a modal. */
  type Panel = null | { kind: "step"; index: number } | { kind: "templates" } | { kind: "list" } | { kind: "result" };

  /* every mark on this page is one of our own glyphs, never an emoji the font may not have */
  const templateGlyph = (template: (typeof TEMPLATES)[number]) =>
    STEP_GLYPH[template.steps.find((item) => item.kind !== "input")?.kind ?? "spark"] ?? "spark";

  const step = panel?.kind === "step" ? flow?.steps[panel.index] : undefined;

  const panelTitle = !panel
    ? ""
    : panel.kind === "templates"
      ? "Templates"
      : panel.kind === "list"
        ? "Your workflows"
        : panel.kind === "result"
          ? "Result of the last run"
          : (step?.name ?? "Step");

  const panelBody = !panel ? null : panel.kind === "templates" ? (
    <div className="fc-templates">
      {TEMPLATES.map((template, index) => (
        <button
          key={template.name}
          type="button"
          className="fc-template"
          onClick={() => {
            const copy = fromTemplate(index);
            setFlows((list) => [copy, ...list]);
            setCurrentId(copy.id);
            setPanel(null);
          }}
        >
          <b>
            <Glyph name={templateGlyph(template)} size={14} />
            {template.name}
          </b>
          <span>{template.description}</span>
          <em>{template.steps.length} steps</em>
        </button>
      ))}
    </div>
  ) : panel.kind === "list" ? (
    <div className="fc-flows">
      <button
        type="button"
        className="rt-btn rt-btn--primary"
        onClick={() => {
          const blank: Flow = { id: uid("f"), name: "New workflow", description: "", emoji: "🧩", steps: [newStep("input", 0), newStep("llm", 1), newStep("output", 2)], updatedAt: Date.now() };
          blank.steps[1]!.prompt = "{{input.topic}}";
          blank.steps[2]!.text = "{{llm1}}";
          setFlows((list) => [blank, ...list]);
          setCurrentId(blank.id);
          setPanel(null);
        }}
      >
        + New workflow
      </button>
      {flows.map((item) => (
        <div key={item.id} className="fc-flow-row" data-current={item.id === currentId ? "1" : undefined}>
          <button
            type="button"
            onClick={() => {
              setCurrentId(item.id);
              setPanel(null);
            }}
          >
            <b>
              <Glyph name={STEP_GLYPH[item.steps.find((entry) => entry.kind !== "input")?.kind ?? "spark"] ?? "spark"} size={14} />
              {item.name}
            </b>
            <span>
              {item.steps.length} steps · {new Date(item.updatedAt).toLocaleDateString("en-GB")}
            </span>
          </button>
          <button
            type="button"
            className="fc-flow-del"
            aria-label={`Delete ${item.name}`}
            onClick={() => {
              if (!confirm(`Delete “${item.name}”?`)) return;
              const rest = flows.filter((flow) => flow.id !== item.id);
              const next = rest.length ? rest : [fromTemplate(0)];
              setFlows(next);
              setCurrentId(next[0]!.id);
              setPanel(null);
            }}
          >
            <Glyph name="trash" size={15} />
          </button>
        </div>
      ))}
    </div>
  ) : panel.kind === "result" ? (
    <div className="fc-result">
      {!result ? (
        <p className="rt-faint">No run yet. Press Execute on the board.</p>
      ) : (
        <>
          {result.stopped ? <p className="fc-result-stop">⏹ {result.stopped}</p> : null}
          {result.outputs.map((output, index) => (
            <div key={index} className="fc-output">
              <b>{output.name}</b>
              <RichText text={output.text} />
            </div>
          ))}
          {result.images.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={url} className="fl-run-img" src={url} alt="Result" />
          ))}
          {outputsText ? (
            <button type="button" className="rt-btn" onClick={() => void navigator.clipboard?.writeText(outputsText).then(() => setNotice("Result copied."))}>
              Copy the result
            </button>
          ) : (
            <p className="rt-faint">This workflow has no Output step, so there is nothing to copy — the steps above still ran.</p>
          )}
        </>
      )}
    </div>
  ) : step && flow ? (
    <div className="fc-step-panel">
      <div className="fc-step-head">
        <span className="fc-tile" data-kind={step.kind}>
          <Glyph name={STEP_GLYPH[step.kind] ?? "spark"} size={20} />
        </span>
        <input
          className="rt-input"
          value={step.name}
          onChange={(event) => updateStep(panel.index, { name: event.target.value.slice(0, 60) })}
          aria-label="Step name"
        />
      </div>
      <p className="fl-hint">{STEP_INFO[step.kind].hint}</p>
      {step.kind !== "input" ? <code className="fc-step-id">{`{{${step.id}}}`}</code> : null}
      <StepEditor step={step} vars={variablesBefore(flow, panel.index)} bases={bases} catalog={catalog} onChange={(patch) => updateStep(panel.index, patch)} />

      {step.kind === "input" ? (
        <div className="fc-values">
          <b>Values for this run</b>
          {(step.fields ?? []).map((field) => (
            <label key={field.key} className="fl-label">
              {field.label}
              {field.long ? (
                <textarea className="vc-textarea" rows={3} value={inputs[field.key] ?? ""} onChange={(event) => setInputs({ ...inputs, [field.key]: event.target.value })} />
              ) : (
                <input className="rt-input" value={inputs[field.key] ?? ""} onChange={(event) => setInputs({ ...inputs, [field.key]: event.target.value })} />
              )}
            </label>
          ))}
        </div>
      ) : null}

      {panel.index > 0 ? (
        <div className="fc-step-actions">
          <button type="button" className="rt-btn" onClick={() => moveStep(panel.index, -1)}>
            ← Move left
          </button>
          <button type="button" className="rt-btn" onClick={() => moveStep(panel.index, 1)}>
            Move right →
          </button>
          <button type="button" className="rt-btn" onClick={() => removeStep(panel.index)}>
            Delete
          </button>
        </div>
      ) : null}

      {runs[panel.index] && runs[panel.index]!.status !== "waiting" ? (
        <div className="fc-step-run" data-status={runs[panel.index]!.status}>
          <b>{runs[panel.index]!.status === "done" ? "Last run" : runs[panel.index]!.status === "error" ? "Failed" : "Skipped"}</b>
          {runs[panel.index]!.ms ? <span>{(runs[panel.index]!.ms! / 1000).toFixed(1)} s</span> : null}
          {runs[panel.index]!.via ? <span>{runs[panel.index]!.via}</span> : null}
          {runs[panel.index]!.error ? <p>{runs[panel.index]!.error}</p> : null}
          {runs[panel.index]!.output && step.kind !== "input" ? (
            step.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="fl-run-img" src={runs[panel.index]!.output} alt={step.name} />
            ) : (
              <pre>{runs[panel.index]!.output!.length > 3000 ? `${runs[panel.index]!.output!.slice(0, 3000)}…` : runs[panel.index]!.output}</pre>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  ) : null;

  /* ── Executions: what the last run did, step by step, with its real numbers ── */
  const executionsView = !flow ? null : (
    <div className="fc-view">
      <h2>Executions</h2>
      {!runs.length ? (
        <p className="fc-view-empty">Nothing has run yet in this session. Press Execute on the board and every step lands here with its time and the model that answered.</p>
      ) : (
        <table className="fc-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Step</th>
              <th>Kind</th>
              <th>Status</th>
              <th>Time</th>
              <th>Run by</th>
            </tr>
          </thead>
          <tbody>
            {flow.steps.map((item, index) => {
              const state = runs[index];
              return (
                <tr key={item.id + index} data-status={state?.status ?? ""}>
                  <td>{index + 1}</td>
                  <td>{item.name}</td>
                  <td>{STEP_INFO[item.kind].label}</td>
                  <td>{state?.status === "done" ? "done" : state?.status === "error" ? "failed" : state?.status === "skipped" ? "skipped" : state?.status === "running" ? "running" : "waiting"}</td>
                  <td>{state?.ms ? `${(state.ms / 1000).toFixed(1)} s` : "—"}</td>
                  <td>{state?.via ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );

  /* ── Evaluations: the same run, judged — and only what can be measured ── */
  const evaluationsView = !flow ? null : (() => {
    const done = runs.filter((state) => state?.status === "done").length;
    const failed = runs.filter((state) => state?.status === "error").length;
    const skipped = runs.filter((state) => state?.status === "skipped").length;
    const total = runs.reduce((sum, state) => sum + (state?.ms ?? 0), 0);
    const slowest = runs.reduce<{ name: string; ms: number }>((worst, state, index) => ((state?.ms ?? 0) > worst.ms ? { name: flow.steps[index]?.name ?? `#${index + 1}`, ms: state!.ms! } : worst), { name: "—", ms: 0 });
    const model = [...new Set(runs.map((state) => state?.via).filter(Boolean))].join(", ") || "—";
    return (
      <div className="fc-view">
        <h2>Evaluations</h2>
        {!runs.length ? (
          <p className="fc-view-empty">No run to judge yet. These figures are measured from the run itself — no estimate is invented here.</p>
        ) : (
          <>
            <div className="fc-metrics">
              <div>
                <b>{done}</b>
                <span>steps done</span>
              </div>
              <div data-bad={failed ? "1" : undefined}>
                <b>{failed}</b>
                <span>failed</span>
              </div>
              <div>
                <b>{skipped}</b>
                <span>skipped</span>
              </div>
              <div>
                <b>{(total / 1000).toFixed(1)}s</b>
                <span>total time</span>
              </div>
              <div>
                <b>{slowest.name}</b>
                <span>slowest · {slowest.ms ? `${(slowest.ms / 1000).toFixed(1)}s` : "—"}</span>
              </div>
            </div>
            <p className="fc-verdict" data-bad={failed ? "1" : undefined}>
              {failed
                ? `${failed} step(s) failed — open the one marked in red on the board, its error is there.`
                : done === flow.steps.length - 1 || done === flow.steps.length
                  ? "Every step that had to run, ran. The result is in the Result panel."
                  : `${done} of ${flow.steps.length} steps produced a result this run.`}
            </p>
            <p className="fc-view-faint">Model(s) that answered: {model || "—"}. Times are measured by the browser around each step, not estimated.</p>
          </>
        )}
      </div>
    );
  })();

  return (
    <main className="fl-page fl-board-page">
      <input
        ref={importInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          void importFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {notice ? (
        <p className="fc-notice" onClick={() => setNotice("")} role="status">
          {notice}
        </p>
      ) : null}

      {tab === "agents" ? (
        <div className="fl-agents-page">
          <button type="button" className="fc-publish" onClick={() => setTab("flows")} style={{ marginBottom: 10 }}>
            ← Back to the board
          </button>
          <AgentTeamPanel />
        </div>
      ) : tab === "knowledge" ? (
        <div className="fl-kb-page">
          <header className="fl-kb-head">
            <div>
              <h1>Knowledge</h1>
              <p>Documents a workflow step can read: it is searched for the passages that answer the question.</p>
            </div>
            <button type="button" className="fc-publish" onClick={() => setTab("flows")}>
              ← Back to the board
            </button>
          </header>
          <KnowledgeTab bases={bases} onChange={refreshBases} />
        </div>
      ) : !flow ? (
        <p className="fl-loading">Loading your workflows…</p>
      ) : (
        <FlowCanvas
          flow={flow}
          runs={runs}
          running={running}
          selected={panel?.kind === "step" ? panel.index : null}
          onSelect={(index) => setPanel(index === null ? null : { kind: "step", index })}
          onRun={() => void run()}
          onStop={() => abort.current?.abort()}
          onAdd={(after, kind) => addStep(kind, after)}
          onMove={moveStep}
          onDelete={removeStep}
          onExport={() => downloadJson(`${flow.name.replace(/\W+/g, "-").toLowerCase() || "workflow"}.flow.json`, flow)}
          onImport={() => importInput.current?.click()}
          onTemplates={() => setPanel({ kind: "templates" })}
          onKnowledge={() => setTab("knowledge")}
          onAgents={() => setTab("agents")}
          onList={() => setPanel({ kind: "list" })}
          view={view}
          onView={setView}
          logs={logs}
          panelTitle={panelTitle}
          onClosePanel={() => setPanel(null)}
          panel={panelBody}
          overlay={view === "executions" ? executionsView : view === "evaluations" ? evaluationsView : null}
        />
      )}
    </main>
  );
}
