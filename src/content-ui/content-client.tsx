"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AGENTS, TOTAL_PIECES, type ContentEvent, type Grade, type Piece } from "@/content/rooms";

import "./content.css";

/* /content — the picture, made into a working machine.
 *
 * One idea goes in at the top. Six rooms work on it, in the order the picture draws them, each one
 * handing what it made to the next. Thirty pieces come out at the bottom, and every piece is the
 * text the room actually produced — there is no sample copy on this page.
 *
 * The page is the stream: /api/content sends one line per event, and the diagram is drawn from
 * those lines. A room is "working" because the server said it started; it is "done" because the
 * server said it finished, with the milliseconds and the model's name. If a room failed, the page
 * says so in the same place it would have said "done".
 *
 * What is honest about it: the words are real, the checks are real, the model is named. The video
 * and the covers are NOT rendered here — this box has no GPU. Those two rooms hand over the shot
 * list, the caption timings, the edit order, the exact words on the cover and the prompt to draw
 * it, which is everything a render needs and nothing it can fake.
 */

type RoomState = {
  status: "idle" | "working" | "done" | "failed";
  ms?: number;
  pieces?: number;
  model?: string;
};

type Saved = { at: string; idea: string; pieces: Piece[]; doc: string };

const EXAMPLES = [
  "a bakery in Casablanca that opens at four in the morning",
  "a barber in Rabat who only cuts hair for men over fifty",
  "a small atelier that repairs old leather bags",
];

const LANGUAGES: { id: "darija" | "fr" | "en"; label: string }[] = [
  { id: "darija", label: "Darija" },
  { id: "fr", label: "Français" },
  { id: "en", label: "English" },
];

const STORE = "zin.content.last";

export function ContentClient() {
  const [idea, setIdea] = useState("");
  const [audience, setAudience] = useState("");
  const [brand, setBrand] = useState("");
  const [language, setLanguage] = useState<"darija" | "fr" | "en">("darija");
  const [dry, setDry] = useState(false);

  const [running, setRunning] = useState(false);
  const [rooms, setRooms] = useState<Record<string, RoomState>>({});
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [doc, setDoc] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const abort = useRef<AbortController | null>(null);
  const output = useRef<HTMLDivElement | null>(null);

  /* the last run in this browser: the page opens on your own work, not on a demo */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE);
      if (raw) {
        const parsed = JSON.parse(raw) as Saved;
        if (parsed && Array.isArray(parsed.pieces) && parsed.pieces.length) setSaved(parsed);
      }
    } catch {
      /* a browser with no storage is a browser that runs the machine anyway */
    }
  }, []);

  const restore = useCallback((run: Saved) => {
    setIdea(run.idea);
    setPieces(run.pieces);
    setDoc(run.doc);
    const rooms: Record<string, RoomState> = {};
    for (const agent of AGENTS) {
      const mine = run.pieces.filter((piece) => piece.agent === agent.id);
      if (mine.length) rooms[agent.id] = { status: "done", pieces: mine.length };
    }
    setRooms(rooms);
    setGrades({});
    setWarnings([]);
    setMs(null);
    setSaved(null);
  }, []);

  const apply = useCallback((event: ContentEvent) => {
    switch (event.type) {
      case "meta":
        setRooms((current) => {
          const next = { ...current };
          for (const agent of AGENTS) next[agent.id] = { status: "idle" };
          return next;
        });
        break;
      case "agent_start":
        setRooms((current) => ({ ...current, [event.agent]: { ...current[event.agent], status: "working" } }));
        break;
      case "agent_end":
        setRooms((current) => ({ ...current, [event.agent]: { status: "done", ms: event.ms, pieces: event.pieces, model: event.model } }));
        break;
      case "piece":
        setPieces((current) => [...current.filter((piece) => piece.id !== event.piece.id), event.piece]);
        break;
      case "grade":
        setGrades((current) => ({ ...current, [event.grade.piece]: event.grade }));
        break;
      case "warn":
        setWarnings((current) => (current.includes(event.text) ? current : [...current, event.text]));
        break;
      case "done":
        setMs(event.ms);
        break;
      default:
        break;
    }
  }, []);

  const run = useCallback(async () => {
    const text = idea.trim();
    if (text.length < 6) {
      setError("Write the idea first — one sentence is enough.");
      return;
    }
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;

    setRunning(true);
    setError(null);
    setPieces([]);
    setGrades({});
    setWarnings([]);
    setDoc("");
    setMs(null);
    setSaved(null);
    setRooms(Object.fromEntries(AGENTS.map((agent) => [agent.id, { status: "idle" as const }])));

    try {
      const response = await fetch("/api/content", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idea: text, audience: audience.trim(), brand: brand.trim(), language, dry }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? `the engine answered ${response.status}`);
        setRunning(false);
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let collected: Piece[] = [];
      let markdown = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        /* SSE frames are separated by a blank line; a frame that is not finished stays in the buffer */
        let cut = buffer.indexOf("\n\n");
        while (cut !== -1) {
          const frame = buffer.slice(0, cut).trim();
          buffer = buffer.slice(cut + 2);
          cut = buffer.indexOf("\n\n");
          if (!frame.startsWith("data:")) continue;
          let event: ContentEvent | { type: "doc"; markdown: string };
          try {
            event = JSON.parse(frame.slice(5).trim());
          } catch {
            continue;
          }
          if (event.type === "doc") {
            markdown = event.markdown;
            continue;
          }
          if (event.type === "piece") collected = [...collected, event.piece];
          apply(event);
        }
      }

      if (markdown) setDoc(markdown);
      if (collected.length) {
        const record: Saved = { at: new Date().toISOString(), idea: text, pieces: collected, doc: markdown };
        try {
          window.localStorage.setItem(STORE, JSON.stringify(record));
        } catch {
          /* too big for this browser's storage — the download is still there */
        }
      }
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "the run stopped");
    } finally {
      setRunning(false);
    }
  }, [apply, audience, brand, dry, idea, language]);

  const stop = useCallback(() => {
    abort.current?.abort();
    setRunning(false);
    setRooms((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) if (next[key]?.status === "working") next[key] = { ...next[key], status: "failed" };
      return next;
    });
  }, []);

  const ordered = useMemo(() => {
    const byAgent = new Map<string, Piece[]>();
    for (const agent of AGENTS) byAgent.set(agent.id, []);
    for (const piece of pieces) byAgent.get(piece.agent)?.push(piece);
    return byAgent;
  }, [pieces]);

  const passed = useMemo(() => Object.values(grades).filter((grade) => grade.ok).length, [grades]);
  const working = AGENTS.find((agent) => rooms[agent.id]?.status === "working");
  const progress = Math.round((pieces.length / TOTAL_PIECES) * 100);

  const copy = useCallback(async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1400);
    } catch {
      setCopied(null);
    }
  }, []);

  const download = useCallback(() => {
    const blob = new Blob([doc || pieces.map((piece) => `${piece.title}\n\n${piece.body}`).join("\n\n---\n\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${idea.trim().slice(0, 48).replace(/[^\p{L}\p{N} ]+/gu, "").trim() || "content"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }, [doc, idea, pieces]);

  return (
    <main className="zc-page">
      <header className="zc-head">
        <p className="zc-eyebrow">one idea → six agents → thirty pieces</p>
        <h1>Content engine</h1>
        <p>
          Write the idea once. Six rooms work on it in order — research, scripts, video, thumbnails, posting,
          analytics — each one handing what it made to the next. What comes out is copy you can publish today:
          the angles, the scripts, the shot lists with caption timings, the words on each cover, the caption per
          platform, and the number to watch. Every piece below is what the room actually produced.
        </p>
      </header>

      {/* ── the door ─────────────────────────────────────────────────────── */}
      <section className="zc-form" aria-label="the idea">
        <label className="zc-field zc-field-wide">
          <span>the idea</span>
          <input
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !running) void run();
            }}
            placeholder="a bakery in Casablanca that opens at four in the morning"
            maxLength={400}
            disabled={running}
          />
        </label>
        <label className="zc-field">
          <span>for whom <i>optional</i></span>
          <input value={audience} onChange={(event) => setAudience(event.target.value)} placeholder="people who work early in the medina" maxLength={160} disabled={running} />
        </label>
        <label className="zc-field">
          <span>the brand <i>optional</i></span>
          <input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Dar Lkhobz" maxLength={160} disabled={running} />
        </label>
        <div className="zc-field zc-field-lang">
          <span>written in</span>
          <div className="zc-seg" role="group" aria-label="language">
            {LANGUAGES.map((entry) => (
              <button key={entry.id} type="button" aria-pressed={language === entry.id} onClick={() => setLanguage(entry.id)} disabled={running}>
                {entry.label}
              </button>
            ))}
          </div>
        </div>
        <div className="zc-actions">
          <button type="button" className="zc-run" onClick={() => (running ? stop() : void run())}>
            {running ? "Stop" : pieces.length ? "Run it again" : "Run the six"}
          </button>
          <label className="zc-dry" title="no model, no network: the shape of a run, so you can see what the page does">
            <input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} disabled={running} />
            <span>dry run (no model)</span>
          </label>
        </div>
        <div className="zc-examples">
          <span>try:</span>
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => setIdea(example)} disabled={running}>
              {example}
            </button>
          ))}
        </div>
      </section>

      {error ? <p className="zc-error">{error}</p> : null}

      {saved ? (
        <p className="zc-restore">
          Your last run in this browser — <b>{saved.idea}</b>, {saved.pieces.length} pieces, {new Date(saved.at).toLocaleString()}.{" "}
          <button type="button" onClick={() => restore(saved)}>open it</button>
          <button type="button" onClick={() => { window.localStorage.removeItem(STORE); setSaved(null); }}>forget it</button>
        </p>
      ) : null}

      {/* ── the diagram ──────────────────────────────────────────────────── */}
      <section className="zc-map" aria-label="the machine">
        <div className="zc-node zc-node-idea">
          <span className="zc-node-k">one idea</span>
          <strong>{idea.trim() || "…"}</strong>
        </div>

        <div className="zc-rail zc-rail-top" aria-hidden="true" />

        <div className="zc-rooms">
          {AGENTS.map((agent, index) => {
            const state = rooms[agent.id] ?? { status: "idle" as const };
            const mine = ordered.get(agent.id) ?? [];
            const pass = mine.filter((piece) => grades[piece.id]?.ok).length;
            return (
              <article key={agent.id} className={`zc-room zc-${state.status}`} data-agent={agent.id}>
                <div className="zc-room-top">
                  <span className="zc-room-n">{String(index + 1).padStart(2, "0")}</span>
                  <span className="zc-room-dot" aria-hidden="true" />
                  <span className="zc-room-count">
                    {mine.length}/{agent.count}
                  </span>
                </div>
                <h3>{agent.name}</h3>
                <p className="zc-room-kicker">{agent.kicker}</p>
                <p className="zc-room-role">{agent.role}</p>
                <div className="zc-chips">
                  {agent.steps.map((step) => (
                    <span key={step}>{step}</span>
                  ))}
                </div>
                <p className="zc-room-forms">
                  {agent.forms.map((form, formIndex) => (
                    <span key={form}>
                      {formIndex ? " · " : ""}
                      {form}
                    </span>
                  ))}
                </p>
                <p className="zc-room-meta">
                  {state.status === "working" ? "working…" : null}
                  {state.status === "done" ? `${state.ms ?? 0} ms${state.model ? ` · ${state.model}` : " · no model"}` : null}
                  {state.status === "failed" ? "stopped" : null}
                  {state.status === "idle" ? "waiting" : null}
                </p>
                {state.status === "done" && mine.length ? <p className="zc-room-pass">{pass}/{mine.length} passed the checks</p> : null}
              </article>
            );
          })}
        </div>

        <div className="zc-rail zc-rail-bottom" aria-hidden="true" />

        <div className="zc-node zc-node-out">
          <div className="zc-squares" aria-hidden="true">
            {Array.from({ length: TOTAL_PIECES }, (_, index) => (
              <span key={index} className={index < pieces.length ? "on" : ""} />
            ))}
          </div>
          <div>
            <span className="zc-node-k">thirty pieces</span>
            <strong>
              {pieces.length} / {TOTAL_PIECES}
              {ms !== null ? <em> · {(ms / 1000).toFixed(1)} s</em> : null}
            </strong>
            {pieces.length ? (
              <span className="zc-node-sub">
                {passed} passed the checks{working ? ` · ${working.name} still working` : ""}
              </span>
            ) : (
              <span className="zc-node-sub">press “Run the six” — the rooms light up as they work</span>
            )}
          </div>
        </div>
        {running ? (
          <div className="zc-progress" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
        ) : null}
      </section>

      {warnings.length ? (
        <section className="zc-warns" aria-label="notes from the run">
          <h2>What the run told us about itself</h2>
          <ul>
            {warnings.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ── what came out ────────────────────────────────────────────────── */}
      <div ref={output} className="zc-out">
        {pieces.length
          ? AGENTS.map((agent) => {
              const mine = ordered.get(agent.id) ?? [];
              if (!mine.length) return null;
              return (
                <section key={agent.id} className="zc-block" aria-label={agent.name}>
                  <header>
                    <h2>
                      {agent.name} <span>{agent.makes}</span>
                    </h2>
                    <button type="button" className="zc-copy-all" onClick={() => void copy(mine.map((piece) => `${piece.title}\n\n${piece.body}`).join("\n\n---\n\n"), agent.id)}>
                      {copied === agent.id ? "copied" : "copy all five"}
                    </button>
                  </header>
                  <div className="zc-pieces">
                    {mine.map((piece, index) => {
                      const grade = grades[piece.id];
                      return (
                        <article key={piece.id} className={`zc-piece ${grade && !grade.ok ? "zc-piece-flagged" : ""}`}>
                          <div className="zc-piece-top">
                            <span className="zc-piece-n">{index + 1}</span>
                            <h3>{piece.title}</h3>
                            <button type="button" className="zc-copy" onClick={() => void copy(piece.body, piece.id)}>
                              {copied === piece.id ? "✓" : "copy"}
                            </button>
                          </div>
                          <p className="zc-piece-body">{piece.body}</p>
                          <p className="zc-piece-foot">
                            <span className="zc-tag">{piece.format}</span>
                            {grade ? (
                              grade.ok ? (
                                <span className="zc-ok">{grade.asks?.length ? "ok · needs a number from you" : "passed"}</span>
                              ) : (
                                <span className="zc-bad">{grade.notes.join(" · ")}</span>
                              )
                            ) : null}
                          </p>
                          {piece.action ? <p className="zc-piece-act">→ {piece.action}</p> : null}
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          : null}
      </div>

      {pieces.length ? (
        <section className="zc-keep" aria-label="keep it">
          <h2>Take it with you</h2>
          <p>
            The whole run as one document — the six rooms, thirty pieces, with the language, the person and the
            brand at the top. It is kept in this browser too, so you can come back to it; nothing of it is stored
            on our side.
          </p>
          <div className="zc-keep-actions">
            <button type="button" onClick={download}>
              download .md
            </button>
            <button type="button" onClick={() => void copy(doc, "doc")} disabled={!doc}>
              {copied === "doc" ? "copied" : "copy the whole document"}
            </button>
            <button type="button" onClick={() => window.print()}>
              print / pdf
            </button>
          </div>
        </section>
      ) : null}

      {/* ── the honest part ──────────────────────────────────────────────── */}
      <section className="zc-honest" aria-label="what this does and does not do">
        <h2>What really happened, and what did not</h2>
        <div className="zc-honest-grid">
          <div>
            <h3>Real, in this run</h3>
            <ul>
              <li>Six rooms, each a live call to a free model — the room card names the model that answered.</li>
              <li>Every piece is printed as it arrived, with a checker&apos;s verdict on the same card.</li>
              <li>The checks are deterministic: length, a hashtag, an hour, a prompt, a target number, a cut-off sentence.</li>
              <li>A piece that fails is repaired once by the room, then shown with what is still wrong — never hidden.</li>
            </ul>
          </div>
          <div>
            <h3>Not rendered here</h3>
            <ul>
              <li>
                <b>Video.</b> This box has no GPU. The video room hands over the shots, the caption timings, the music
                brief, the cut order and the export settings; the render runs on your machine at <code>/films</code>.
              </li>
              <li>
                <b>Covers.</b> The thumbnail room writes the exact words, the colours and the prompt; the image is drawn
                at <code>/studio</code> (text to image) — the prompt is what you paste.
              </li>
              <li>
                <b>Publishing.</b> The posting room writes the captions, the hashtags and the hour in Africa/Casablanca.
                Nothing is posted for you; the queue at <code>/queue</code> is where you schedule it.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
