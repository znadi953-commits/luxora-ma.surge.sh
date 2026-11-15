"use client";

import { useMemo, useState } from "react";

import { CHAT_PREFILL_KEY } from "@/router-ui/prefill";

import { EXAMPLE, FORMATS, ROLES, TASKS, composePrompt, type Format, type Role, type Task } from "@/prompt/cheatsheet";

/* The composer.
 *
 * Three columns, one pick each, one sentence of context — the sheet's own shape. What makes it
 * usable rather than decorative is the last two buttons: the text is copyable, and "Send to chat"
 * leaves it in sessionStorage for /chat to pick up, which is the pattern the site already uses for
 * pre-filled work. No model is called here; a prompt builder that needed an API key to build a
 * string would be a joke.
 */

type Column = "role" | "task" | "format";

const HEAD: Record<Column, { title: string; hint: string; placeholder: string }> = {
  role: { title: "Act as a", hint: "who is answering — the role sets the vocabulary and the standard", placeholder: "search a role: devis, designer, accountant…" },
  task: { title: "Create a", hint: "one deliverable, not a topic", placeholder: "search a task: devis, caption, code…" },
  format: { title: "Show as", hint: "the shape of the answer — the part most people forget", placeholder: "search a format: table, steps, script…" },
};

export function PromptClient() {
  const [role, setRole] = useState<Role>(EXAMPLE.role);
  const [task, setTask] = useState<Task>(EXAMPLE.task);
  const [format, setFormat] = useState<Format>(EXAMPLE.format);
  const [subject, setSubject] = useState(EXAMPLE.subject);
  const [avoid, setAvoid] = useState("");
  const [query, setQuery] = useState<Record<Column, string>>({ role: "", task: "", format: "" });
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<Column | null>("role");

  const composed = useMemo(() => composePrompt({ role, task, format, subject, avoid }), [role, task, format, subject, avoid]);

  const lists = useMemo(
    () => ({
      role: ROLES.filter((row) => row.en.toLowerCase().includes(query.role.toLowerCase()) || row.ar.toLowerCase().includes(query.role.toLowerCase())),
      task: TASKS.filter((row) => row.en.toLowerCase().includes(query.task.toLowerCase()) || row.ar.toLowerCase().includes(query.task.toLowerCase())),
      format: FORMATS.filter((row) => row.en.toLowerCase().includes(query.format.toLowerCase()) || row.ar.toLowerCase().includes(query.format.toLowerCase())),
    }),
    [query],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(composed.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const send = () => {
    sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: composed.prompt, send: false }));
    window.location.href = "/chat";
  };

  const roll = () => {
    const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
    setRole(pick(ROLES));
    setTask(pick(TASKS));
    setFormat(pick(FORMATS));
  };

  return (
    <main className="pd-page">
      <header className="pd-head">
        <span className="pd-kicker">a prompt is three things, said out loud</span>
        <h1>
          Prompt <em>composer</em>
        </h1>
        <p>
          Act as a… · Create a… · Show as… — the oldest cheat sheet in this field, and still the one that works. Pick one from each column, add
          the real subject, and the sentence underneath is yours: copy it, or send it into the chat.
        </p>
        <div className="pd-actions">
          <button type="button" className="pd-btn" onClick={roll}>
            Surprise me
          </button>
          <button type="button" className="pd-btn" onClick={copy}>
            {copied ? "Copied ✓" : "Copy the prompt"}
          </button>
          <button type="button" className="pd-btn pd-btn--lime" onClick={send}>
            Send to chat →
          </button>
        </div>
      </header>

      <div className="pd-cols">
        {(["role", "task", "format"] as const).map((column) => {
          const chosen = column === "role" ? role : column === "task" ? task : format;
          const rows = lists[column];
          const isOpen = open === column;
          return (
            <section key={column} className="pd-col" data-open={isOpen ? "1" : "0"}>
              <header className="pd-col-head">
                <div>
                  <b>{HEAD[column].title}</b>
                  <span>{HEAD[column].hint}</span>
                </div>
                <i>{rows.length}</i>
              </header>
              <button type="button" className="pd-pick" onClick={() => setOpen(isOpen ? null : column)} aria-expanded={isOpen}>
                <b>{chosen.en}</b>
                <span>{chosen.ar}</span>
                <em aria-hidden>{isOpen ? "▴" : "▾"}</em>
              </button>
              {isOpen ? (
                <div className="pd-list-wrap">
                  <input
                    className="pd-search"
                    value={query[column]}
                    onChange={(event) => setQuery((current) => ({ ...current, [column]: event.target.value }))}
                    placeholder={HEAD[column].placeholder}
                    spellCheck={false}
                  />
                  <ul className="pd-list">
                    {rows.map((row) => (
                      <li key={row.id}>
                        <button
                          type="button"
                          data-on={row.id === chosen.id ? "1" : "0"}
                          onClick={() => {
                            if (column === "role") setRole(row as Role);
                            else if (column === "task") setTask(row as Task);
                            else setFormat(row as Format);
                            setOpen(null);
                          }}
                        >
                          <span>{row.en}</span>
                          <i>{row.ar}</i>
                        </button>
                      </li>
                    ))}
                    {!rows.length ? <li className="pd-none">Nothing matches that.</li> : null}
                  </ul>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="pd-details">
        <label>
          <span>The real subject — names, numbers, the place</span>
          <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="repeindre un café de 60 m² à Maarif, 2 couches, 4 jours" />
        </label>
        <label>
          <span>What to avoid (optional)</span>
          <input value={avoid} onChange={(event) => setAvoid(event.target.value)} placeholder="emoji, English words, a price I did not give you" />
        </label>
      </div>

      <section className="pd-out">
        <header>
          <b>The prompt</b>
          <span>{composed.prompt.length} characters · {composed.prompt.split("\n").length} lines</span>
        </header>
        <pre data-testid="pd-prompt">{composed.prompt}</pre>
        <footer>
          <span>
            Role · task · format, then one rule: a missing fact is marked <code>[to fill]</code>, never invented. The composer is text — no model
            is called until you send it.
          </span>
        </footer>
      </section>
    </main>
  );
}
