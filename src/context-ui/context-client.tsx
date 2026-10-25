"use client";

import { useCallback, useEffect, useState } from "react";

/* /context — give the agent something too big for one message, and ask it anything about it.

   A book, a report, a repository dumped to text, a pile of notes: it is stored whole, cut on its
   own headings, and every question pulls only the sections that match, inside a token budget. The
   page prints what it really did — how much of the source was opened, which sections, how many
   tokens — instead of saying "read it all". */

type Doc = { id: string; title: string; source: string; chars: number; tokens: number; chunks: number; created_at: string };

type Answer = {
  question: string;
  answer: string;
  model: string;
  cites: { heading: string; seq: number; tokens: number }[];
  tokens: number;
  coverage: number;
  chunks: number;
  docs: number;
};

const EXAMPLES = [
  { title: "A big page", url: "https://en.wikipedia.org/wiki/Morocco" },
];

function kb(n: number): string {
  return n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n);
}

export function ContextClient() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [budget, setBudget] = useState(7000);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/context");
      const data = (await response.json()) as { docs?: Doc[] };
      setDocs(data.docs ?? []);
    } catch {
      setDocs([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    const response = await fetch("/api/context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await response.json()) as Record<string, unknown>;
    if (!response.ok || data.error) throw new Error(String(data.error ?? `failed (${response.status})`));
    return data;
  };

  const ingest = async (payload: { url?: string; text?: string; title?: string }) => {
    setBusy("ingest");
    setError("");
    setNote("");
    try {
      const data = (await post({ action: "ingest", ...payload })) as { doc: Doc; replaced: boolean };
      setNote(`“${data.doc.title}” — ${kb(data.doc.tokens)} tokens (estimated), ${data.doc.chunks} sections${data.replaced ? " · already stored, not duplicated" : ""}`);
      setText("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  const ask = async () => {
    if (question.trim().length < 3) return;
    setBusy("ask");
    setError("");
    setAnswer(null);
    try {
      setAnswer((await post({ action: "ask", q: question, budget })) as unknown as Answer);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  return (
    <main className="zs-page zcx">
      <div className="zsg-head">
        <h1>Long context</h1>
        <p>
          A whole book, a report, a repository dumped to text, a pile of notes. It is stored whole and cut on its own headings, so every
          question pulls only the sections that answer it — and the page tells you how much of the source was really opened.
        </p>
      </div>

      <section className="zcx-ingest">
        <div className="zcx-row">
          <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://… a page to read whole" aria-label="page address" />
          <button type="button" disabled={busy === "ingest" || !url.trim()} onClick={() => void ingest({ url, title })}>
            {busy === "ingest" ? "reading…" : "Read it"}
          </button>
        </div>
        <input className="zcx-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="a name for it (optional)" aria-label="document name" />
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="…or paste the whole document here (markdown, plain text, a code dump). Thousands of lines are fine."
          rows={6}
        />
        <div className="zcx-row zcx-end">
          <span className="zcx-hint">{text.trim() ? `${text.length.toLocaleString("en-US")} characters · ~${Math.round(text.length / 3.6).toLocaleString("en-US")} tokens` : ""}</span>
          <button type="button" disabled={busy === "ingest" || text.trim().length < 200} onClick={() => void ingest({ text, title })}>
            {busy === "ingest" ? "storing…" : "Store it"}
          </button>
        </div>
        <div className="zcx-examples">
          {EXAMPLES.map((example) => (
            <button key={example.url} type="button" onClick={() => void ingest({ url: example.url })} disabled={busy === "ingest"}>
              try: {example.title}
            </button>
          ))}
        </div>
      </section>

      {error ? <p className="zsg-error">{error}</p> : null}
      {note ? <p className="zcx-note">{note}</p> : null}

      <section className="zcx-ask">
        <label htmlFor="q">Ask anything about what is stored</label>
        <div className="zcx-row">
          <input id="q" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="chno kayn f had l-kitab 3la …" />
          <button type="button" disabled={busy === "ask" || question.trim().length < 3} onClick={() => void ask()}>
            {busy === "ask" ? "reading…" : "Ask"}
          </button>
        </div>
        <label className="zcx-budget">
          how much to open: <b>{budget.toLocaleString("en-US")}</b> tokens
          <input type="range" min={2000} max={20000} step={1000} value={budget} onChange={(event) => setBudget(Number(event.target.value))} />
        </label>
      </section>

      {answer ? (
        <section className="zcx-answer">
          <div className="zcx-stats">
            <span>{answer.coverage}% of the stored text opened</span>
            <span>{answer.cites.length} of {answer.chunks} sections</span>
            <span>{kb(answer.tokens)} tokens sent</span>
            <span>{answer.model}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${answer.answer}\n\n— from ${answer.cites.map((cite) => cite.heading).join(" · ")}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
            >
              {copied ? "copied ✓" : "Copy"}
            </button>
          </div>
          <div className="zcx-text">{answer.answer}</div>
          <div className="zcx-cites">
            <b>Opened</b>
            <ul>
              {answer.cites.map((cite) => (
                <li key={`${cite.seq}-${cite.heading}`}>
                  <code>§{cite.seq + 1}</code> {cite.heading || "section"} <em>{cite.tokens} tok</em>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="zcx-docs">
        <h2>
          What is stored <small>{docs.length} document{docs.length === 1 ? "" : "s"} · {kb(docs.reduce((sum, doc) => sum + doc.tokens, 0))} tokens</small>
        </h2>
        {docs.length === 0 ? <p className="zcx-empty">Nothing yet. Paste a document above, or hand one to the agent with <code>read_deep</code>.</p> : null}
        <ul>
          {docs.map((doc) => (
            <li key={doc.id}>
              <div>
                <b>{doc.title}</b>
                <span>
                  {kb(doc.tokens)} tokens · {doc.chunks} sections · {doc.source} · {doc.created_at.slice(0, 10)}
                </span>
              </div>
              <button
                type="button"
                aria-label={`forget ${doc.title}`}
                onClick={async () => {
                  await post({ action: "drop", id: doc.id }).catch(() => null);
                  await load();
                }}
              >
                forget
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="zsg-close">
        The agent uses the same store: <code>read_deep</code> to take something in, <code>ask_context</code> to answer from it. Nothing is shared
        between accounts, and no document leaves this database except the sections a question needs.
      </p>
    </main>
  );
}
