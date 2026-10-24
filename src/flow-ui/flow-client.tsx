"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { prepareFile } from "@/chat-pro/attachments";
import { addDocument, createBase, deleteBase, listBases, removeDocument, type KnowledgeBase } from "@/flow/knowledge";
import { runFlow, variablesBefore, type RunResult } from "@/flow/run";
import { TEMPLATES } from "@/flow/templates";
import { STEP_INFO, newStep, uid, type Flow, type Step, type StepKind, type StepRun } from "@/flow/types";
import { RichText } from "@/router-ui/rich-text";

/* Workflows: Dify's workflow canvas, as a phone-friendly list of steps (inputs → AI → web /
   knowledge / code / if → image → output) on this site's free AI Router — plus Dify's
   "Knowledge": documents searched for the passages that answer a question. */

const STORE = "flow.flows.v1";
const CURRENT = "flow.current.v1";
const ADDABLE: StepKind[] = ["llm", "web", "knowledge", "code", "if", "template", "image", "output"];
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
    default:
      return <VarText value={step.text ?? ""} onChange={(text) => onChange({ text })} vars={vars} rows={step.kind === "output" ? 3 : 4} placeholder="Text with {{variables}}" />;
  }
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
  const [tab, setTab] = useState<"flows" | "knowledge">("flows");
  const [flows, setFlows] = useState<Flow[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [bases, setBases] = useState<KnowledgeBase[]>([]);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [runs, setRuns] = useState<StepRun[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const abort = useRef<AbortController | null>(null);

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
    setAdding(null);
  };

  const run = async () => {
    if (!flow || running) return;
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setResult(null);
    setRuns(flow.steps.map(() => ({ status: "waiting" })));
    try {
      const out = await runFlow(flow, inputs, (index, state) => setRuns((list) => list.map((item, i) => (i === index ? state : item))), controller.signal);
      setResult(out);
    } catch (caught) {
      setResult({ outputs: [], images: [], stopped: caught instanceof Error ? caught.message : String(caught) });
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

  const outputsText = useMemo(() => result?.outputs.map((output) => output.text).join("\n\n---\n\n") ?? "", [result]);

  return (
    <main className="rt-page fl-page">
      <div className="rt-hero">
        <div>
          <h1>Workflows</h1>
          <p>
            Chain AI steps — inputs → AI → web or your documents → code → if/else → image → result — and run them in one tap. Inspired by{" "}
            <a href="https://github.com/langgenius/dify" target="_blank" rel="noreferrer noopener">
              Dify
            </a>
            , built on this site's free models.
          </p>
        </div>
      </div>

      <div className="vc-tabs fl-tabs" role="tablist">
        <button type="button" role="tab" className="vc-tab" aria-selected={tab === "flows"} onClick={() => setTab("flows")}>
          🧩 Workflows
        </button>
        <button type="button" role="tab" className="vc-tab" aria-selected={tab === "knowledge"} onClick={() => setTab("knowledge")}>
          📚 Knowledge
        </button>
      </div>

      {notice ? (
        <p className="rt-faint fl-notice" onClick={() => setNotice("")}>
          {notice}
        </p>
      ) : null}

      {tab === "knowledge" ? (
        <KnowledgeTab bases={bases} onChange={refreshBases} />
      ) : (
        <>
          <section className="rt-card fl-bar">
            <select className="rt-select fl-pick" value={currentId ?? ""} onChange={(event) => setCurrentId(event.target.value)} aria-label="Workflow">
              {flows.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.emoji} {item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rt-btn rt-btn--sm"
              onClick={() => {
                const blank: Flow = { id: uid("f"), name: "New workflow", description: "", emoji: "🧩", steps: [newStep("input", 0), newStep("llm", 1), newStep("output", 2)], updatedAt: Date.now() };
                blank.steps[1].prompt = "{{input.topic}}";
                blank.steps[2].text = "{{llm1}}";
                setFlows((list) => [blank, ...list]);
                setCurrentId(blank.id);
              }}
            >
              + New
            </button>
            <details className="fl-templates">
              <summary className="rt-btn rt-btn--sm">✨ Templates</summary>
              <div className="fl-template-list">
                {TEMPLATES.map((template, index) => (
                  <button
                    key={template.name}
                    type="button"
                    className="fl-template"
                    onClick={(event) => {
                      const copy = fromTemplate(index);
                      setFlows((list) => [copy, ...list]);
                      setCurrentId(copy.id);
                      (event.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                    }}
                  >
                    <b>
                      {template.emoji} {template.name}
                    </b>
                    <span>{template.description}</span>
                  </button>
                ))}
              </div>
            </details>
            <span className="rt-site-spacer" />
            {flow ? (
              <>
                <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => downloadJson(`${flow.name.replace(/\W+/g, "-").toLowerCase()}.flow.json`, flow)} title="Export as a file">
                  ⬇ Export
                </button>
                <label className="rt-btn rt-btn--ghost rt-btn--sm" title="Import a workflow file">
                  ⬆ Import
                  <input type="file" accept=".json,application/json" hidden onChange={(event) => void importFile(event.target.files?.[0])} />
                </label>
                <button
                  type="button"
                  className="rt-btn rt-btn--ghost rt-btn--sm"
                  onClick={() => {
                    if (!confirm(`Delete “${flow.name}”?`)) return;
                    const rest = flows.filter((item) => item.id !== flow.id);
                    const next = rest.length ? rest : [fromTemplate(0)];
                    setFlows(next);
                    setCurrentId(next[0].id);
                  }}
                >
                  🗑
                </button>
              </>
            ) : null}
          </section>

          {flow ? (
            <div className="fl-layout">
              <section className="fl-steps">
                <div className="rt-card fl-meta">
                  <input className="rt-input fl-emoji" value={flow.emoji} onChange={(event) => updateFlow((current) => ({ ...current, emoji: event.target.value.slice(0, 4) }))} aria-label="Emoji" />
                  <input className="rt-input fl-name" value={flow.name} onChange={(event) => updateFlow((current) => ({ ...current, name: event.target.value.slice(0, 80) }))} aria-label="Name" />
                  <input
                    className="rt-input fl-desc"
                    value={flow.description}
                    onChange={(event) => updateFlow((current) => ({ ...current, description: event.target.value.slice(0, 300) }))}
                    placeholder="What it does"
                    aria-label="Description"
                  />
                </div>
                {flow.steps.map((step, index) => {
                  const info = STEP_INFO[step.kind];
                  const state = runs[index];
                  return (
                    <div key={step.id + index} className="fl-step-wrap">
                      <article className="rt-card fl-step" data-kind={step.kind} data-status={state?.status ?? ""}>
                        <header className="fl-step-head">
                          <span className="fl-step-icon" aria-hidden>
                            {info.icon}
                          </span>
                          <input className="fl-step-name" value={step.name} onChange={(event) => updateStep(index, { name: event.target.value.slice(0, 60) })} aria-label="Step name" />
                          {step.kind !== "input" && step.kind !== "if" && step.kind !== "output" ? <code className="fl-step-id">{`{{${step.id}}}`}</code> : null}
                          {step.kind !== "input" ? (
                            <span className="fl-step-tools">
                              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => moveStep(index, -1)} disabled={index <= 1} aria-label="Move up">
                                ↑
                              </button>
                              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => moveStep(index, 1)} disabled={index >= flow.steps.length - 1} aria-label="Move down">
                                ↓
                              </button>
                              <button
                                type="button"
                                className="rt-btn rt-btn--ghost rt-btn--sm"
                                onClick={() => updateFlow((current) => ({ ...current, steps: current.steps.filter((_, i) => i !== index) }))}
                                aria-label="Delete step"
                              >
                                ✕
                              </button>
                            </span>
                          ) : null}
                        </header>
                        <p className="fl-hint">{info.hint}</p>
                        <StepEditor step={step} vars={variablesBefore(flow, index)} bases={bases} catalog={catalog} onChange={(patch) => updateStep(index, patch)} />
                        {state && state.status !== "waiting" ? (
                          <div className="fl-run" data-status={state.status}>
                            <span className="fl-run-status">
                              {state.status === "running" ? (
                                <>
                                  <span className="rt-spin" aria-hidden /> running…
                                </>
                              ) : state.status === "done" ? (
                                `✅ ${state.ms ? `${(state.ms / 1000).toFixed(1)} s` : ""}${state.via ? ` · ${state.via}` : ""}`
                              ) : state.status === "skipped" ? (
                                "⏭ skipped"
                              ) : (
                                `⚠ ${state.error}`
                              )}
                            </span>
                            {state.output && step.kind !== "input" ? (
                              step.kind === "image" ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img className="fl-run-img" src={state.output} alt={step.name} />
                              ) : (
                                <details className="fl-run-out" open={step.kind === "output" || step.kind === "if"}>
                                  <summary>Result</summary>
                                  <pre>{state.output.length > 4000 ? `${state.output.slice(0, 4000)}…` : state.output}</pre>
                                </details>
                              )
                            ) : null}
                          </div>
                        ) : null}
                      </article>
                      <div className="fl-add">
                        {adding === index ? (
                          <div className="fl-add-menu" role="menu">
                            {ADDABLE.map((kind) => (
                              <button key={kind} type="button" className="fl-add-item" onClick={() => addStep(kind, index)} role="menuitem" title={STEP_INFO[kind].hint}>
                                {STEP_INFO[kind].icon} {STEP_INFO[kind].label}
                              </button>
                            ))}
                            <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setAdding(null)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button type="button" className="fl-add-btn" onClick={() => setAdding(index)} aria-label="Add a step here">
                            +
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>

              <aside className="rt-card fl-runner">
                <b>▶ Run</b>
                {(inputStep?.fields ?? []).map((field) => (
                  <label key={field.key} className="fl-label">
                    {field.label}
                    {field.long ? (
                      <textarea className="vc-textarea" rows={3} value={inputs[field.key] ?? ""} onChange={(event) => setInputs({ ...inputs, [field.key]: event.target.value })} />
                    ) : (
                      <input className="rt-input" value={inputs[field.key] ?? ""} onChange={(event) => setInputs({ ...inputs, [field.key]: event.target.value })} />
                    )}
                  </label>
                ))}
                {running ? (
                  <button type="button" className="rt-btn" onClick={() => abort.current?.abort()}>
                    ⏹ Stop
                  </button>
                ) : (
                  <button type="button" className="rt-btn rt-btn--primary" onClick={() => void run()}>
                    ▶ Run the workflow
                  </button>
                )}
                {result ? (
                  <div className="fl-result">
                    {result.stopped ? <p className={result.outputs.length ? "rt-faint" : "rt-error"}>⏹ Stopped at {result.stopped}</p> : null}
                    {result.outputs.map((output, index) => (
                      <div key={index} className="fl-output">
                        <b>{output.name}</b>
                        <RichText text={output.text} />
                      </div>
                    ))}
                    {result.images.map((url) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={url} className="fl-run-img" src={url} alt="Result" />
                    ))}
                    {outputsText ? (
                      <button type="button" className="rt-btn rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(outputsText).then(() => setNotice("Result copied."))}>
                        Copy the result
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="rt-faint">Each step shows its result as it runs. AI steps use the free AI Router (Auto skips any model that is busy).</p>
                )}
              </aside>
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
