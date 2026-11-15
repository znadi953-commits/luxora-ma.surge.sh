"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* /terminal — one line over everything.
 *
 * The rule this page follows: a person should not have to learn the site to use the site. Type a
 * command if you know one (devis 1200, audit mysite.ma, learn backend), or type a question in your
 * own language and the agent takes it — same box, same thread, no menu.
 *
 * Under the screen: the six things a client asks for in the first five minutes, one click each.
 */

type Line = { t: "text" | "ok" | "err" | "dim" | "code"; v: string };
type Entry = { id: number; role: "you" | "zin" | "sys"; lines: Line[]; ms?: number };

const EMBED_CHIPS = [
  { label: "ls", line: "ls", hint: "everything this studio can do, in one index" },
  { label: "services", line: "services", hint: "what we sell, with the price on it" },
  { label: "free database", line: "free database", hint: "where to run a project without paying" },
  { label: "cmd", line: "cmd see what is on a port", hint: "the shell command book" },
  { label: "ask in a sentence", line: "build me an Instagram plan for a snack in Casablanca", hint: "the agent answers, in your language" },
];

const CHIPS = [
  { label: "ls — everything", line: "ls", hint: "the index: tools, skills, pages, agents, services" },
  { label: "services & prix", line: "services", hint: "the eight paid offers, with the price on each" },
  { label: "devis 1200", line: "devis 1200 10 20 40", hint: "a quote with TVA" },
  { label: "audit a site", line: "audit ", hint: "security grade of any address" },
  { label: "learn a job", line: "learn backend developer", hint: "a real path, in hours" },
  { label: "cmd", line: "cmd see what is on a port", hint: "the shell command book" },
  { label: "free hosting", line: "free database", hint: "where to run it without paying" },
  { label: "build a site", line: "build me a tea shop site with 3 sections and a form", hint: "the agent builds it" },
];

const TITLE = "Everything the studio does, from one line";
const EMBED_TITLE = "Ask, or type one command";

const WELCOME: Line[] = [
  { t: "ok", v: "Zin terminal · 53 tools, 37 methods, 5 specialists — one line." },
  { t: "dim", v: "type help for the commands, or just ask in French, English or Arabic." },
  { t: "dim", v: "everything you type is answered from the site itself: real audits, real files, real numbers." },
];

export function TerminalClient({ variant = "page" }: { variant?: "page" | "embed" }) {
  const embed = variant === "embed";
  const [entries, setEntries] = useState<Entry[]>([
    {
      id: 0,
      role: "sys",
      lines: embed
        ? [
            { t: "ok", v: "Try it now — no account, no card." },
            { t: "dim", v: "type a command (devis 1200 · cmd · free database) or ask a question in your own language: three answers are on the house." },
          ]
        : WELCOME,
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /* Embedded on the home page, the terminal must not steal the page. Before this it focused its
     input and scrolled its log into view on mount, which dragged the whole document down 3 300 px:
     the client opened the site on the terminal and never saw the headline. Now it takes focus only
     once someone has clicked it, and it only scrolls its own log then. */
  const [taken, setTaken] = useState(!embed);

  useEffect(() => {
    if (!taken) return;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries, busy, taken]);

  useEffect(() => {
    if (taken) inputRef.current?.focus();
    try {
      const saved = JSON.parse(localStorage.getItem("zin.terminal.history") ?? "[]") as string[];
      if (Array.isArray(saved)) setHistory(saved.slice(-40));
    } catch {
      /* a broken history is not worth a broken page */
    }
  }, [taken]);

  const run = useCallback(
    async (raw: string) => {
      const line = raw.trim();
      if (!line) return;
      const stamp = Date.now();
      if (line === "clear" || line === "cls") {
        setEntries([{ id: stamp, role: "sys", lines: [{ t: "dim", v: "screen cleared — history is still in ↑" }] }]);
        setDraft("");
        return;
      }
      setEntries((current) => [...current, { id: stamp, role: "you", lines: [{ t: "text", v: line }] }]);
      setDraft("");
      setBusy(true);
      setHistory((current) => {
        const next = [...current.filter((item) => item !== line), line].slice(-40);
        try {
          localStorage.setItem("zin.terminal.history", JSON.stringify(next));
        } catch {
          /* private mode */
        }
        return next;
      });
      setCursor(-1);
      try {
        const response = await fetch("/api/terminal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ line }),
        });
        const data = (await response.json()) as {
          kind?: string;
          lines?: Line[];
          ms?: number;
          error?: string;
          meta?: { host?: string; grade?: string; score?: number; titles?: string[] };
        };
        let lines: Line[] = data.lines?.length ? data.lines : [{ t: "err", v: data.error ?? "nothing came back — try again" }];
        /* A `brain` run is the one command that improves: the report is saved in THIS browser, and the
           next run says what changed since. Nothing is stored on the server — it is a comparison of two
           reports the same person already ran, which is what makes "re-scan after the fix" honest. */
        const meta = data.meta;
        if (data.kind === "brain" && meta?.host && Array.isArray(meta.titles)) {
          const key = `zin.brain.${meta.host}`;
          let before: { at: string; grade: string; score: number; titles: string[] } | null = null;
          try {
            before = JSON.parse(window.localStorage.getItem(key) ?? "null");
          } catch {
            before = null;
          }
          try {
            window.localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), grade: meta.grade ?? "", score: meta.score ?? 0, titles: meta.titles }));
          } catch {
            /* private mode */
          }
          if (before && Array.isArray(before.titles)) {
            const fixed = before.titles.filter((title) => !meta.titles!.includes(title));
            const added = meta.titles.filter((title) => !before!.titles.includes(title));
            lines = [
              ...lines,
              { t: "text", v: "" },
              { t: "dim", v: `since the run in this browser on ${before.at.slice(0, 10)}: grade ${before.grade} (${before.score}) → ${meta.grade} (${meta.score})` },
              ...(fixed.length ? [{ t: "ok" as const, v: `  ${fixed.length} fixed: ${fixed.join(" · ")}` }] : []),
              ...(added.length ? [{ t: "err" as const, v: `  ${added.length} new: ${added.join(" · ")}` }] : []),
              ...(!fixed.length && !added.length ? [{ t: "dim" as const, v: "  nothing moved — same list as last time" }] : []),
            ];
          } else {
            lines = [...lines, { t: "text", v: "" }, { t: "dim", v: "this run is saved in this browser: fix something, run it again, and the next report will say what changed" }];
          }
        }
        setEntries((current) => [...current, { id: stamp + 1, role: "zin", lines, ms: data.ms }]);
      } catch (error) {
        setEntries((current) => [
          ...current,
          { id: stamp + 2, role: "zin", lines: [{ t: "err", v: error instanceof Error ? error.message : "the request failed" }] },
        ]);
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
    },
    [],
  );

  const onKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void run(draft);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!history.length) return;
      const next = cursor < 0 ? history.length - 1 : Math.max(0, cursor - 1);
      setCursor(next);
      setDraft(history[next] ?? "");
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (cursor < 0) return;
      const next = cursor + 1;
      if (next >= history.length) {
        setCursor(-1);
        setDraft("");
        return;
      }
      setCursor(next);
      setDraft(history[next] ?? "");
      return;
    }
    if (event.key === "l" && event.ctrlKey) {
      event.preventDefault();
      setEntries([{ id: Date.now(), role: "sys", lines: [{ t: "dim", v: "screen cleared" }] }]);
    }
  };

  return (
    <main
    className={embed ? "zterm zterm-embed" : "zterm"}
    onClick={() => {
      setTaken(true);
      inputRef.current?.focus();
    }}
  >
      <header className="zterm-head">
        <div>
          <p className="zterm-kicker">{embed ? "Zin · try before you sign up" : "Zin · one terminal"}</p>
          {/* one h1 per page: on the landing the page's own h1 is the headline, so the embedded
              terminal takes an h2 that looks the same — the SEO audit was right to flag two. */}
          {embed ? <h2 className="zterm-h">{EMBED_TITLE}</h2> : <h1>{TITLE}</h1>}
        </div>
        <div className="zterm-badge" data-busy={busy ? "true" : "false"}>
          <i />
          {busy ? "working" : "ready"}
        </div>
      </header>

      <section className="zterm-screen" aria-label="terminal output" aria-live="polite">
        {entries.map((entry) => (
          <div key={entry.id} className="zterm-entry" data-role={entry.role}>
            {entry.role === "you" ? (
              <div className="zterm-line" data-t="prompt">
                <span className="zterm-prompt">zin ~ $</span> {entry.lines[0]?.v}
              </div>
            ) : (
              <>
                {entry.lines.map((line, index) => (
                  <div key={index} className="zterm-line" data-t={line.t}>
                    {line.v}
                  </div>
                ))}
                {entry.ms ? <div className="zterm-ms">{entry.ms} ms</div> : null}
              </>
            )}
          </div>
        ))}
        {busy ? (
          <div className="zterm-line" data-t="dim">
            <span className="zterm-dots">
              <i />
              <i />
              <i />
            </span>{" "}
            running on the site, not a mock…
          </div>
        ) : null}
        <div ref={endRef} />
      </section>

      <div className="zterm-input-row">
        <span className="zterm-prompt">zin ~ $</span>
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKey}
          placeholder="devis 1200 · audit mysite.ma · or just ask: build me a tea shop site"
          spellCheck={false}
          autoComplete="off"
          aria-label="Terminal input"
        />
        <button type="button" onClick={() => void run(draft)} disabled={busy || !draft.trim()}>
          {busy ? "…" : "Run ⏎"}
        </button>
      </div>

      <div className="zterm-chips">
        {(embed ? EMBED_CHIPS : CHIPS).map((chip) => (
          <button key={chip.label} type="button" title={chip.hint} onClick={() => void run(chip.line)}>
            {chip.label}
          </button>
        ))}
      </div>

      <footer className="zterm-foot">
        {embed ? (
          <p>
            Three questions per day without an account, on the free models. An account keeps the answers and opens the whole studio — images, video,
            websites, audits with a report: <a href="/signup">open one free</a> · <a href="/terminal">the full terminal</a>
          </p>
        ) : (
          <p>
            ↑ history · Ctrl+L clears · <b>ls</b> is the index of everything this studio can do — commands, agents, tools, skills,
            pages and the paid services — and <b>find</b> searches all of it. A question that is not a command goes to the agent with
            all of its tools, so there is nothing to learn before you start.
          </p>
        )}
        <p>
          The pages behind these commands, if you prefer buttons: <a href="/services">services &amp; prix</a> · <a href="/mytools">tools</a> ·{" "}<a href="/security">security</a> ·{" "}
          <a href="/seo">seo</a> · <a href="/commands">commands</a> · <a href="/learn">paths</a> · <a href="/agent">agent</a>
        </p>
      </footer>
    </main>
  );
}
