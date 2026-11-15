"use client";

import { useMemo, useState } from "react";

import { COMMANDS, COMMAND_COUNT, SECTIONS, type CommandSection } from "@/agent/commandbook";

/* /commands — the command book the agent searches, laid out for a person: filter by what you want
   to do, copy the exact line, read the trap before you paste it. */

export function CommandBookClient() {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<CommandSection | "all">("all");
  const [copied, setCopied] = useState("");

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return COMMANDS.filter((entry) => section === "all" || entry.section === section).filter((entry) =>
      !needle
        ? true
        : `${entry.title} ${entry.command} ${entry.note} ${(entry.also ?? []).join(" ")} ${entry.id}`
            .toLowerCase()
            .includes(needle),
    );
  }, [query, section]);

  const copy = async (id: string, command: string) => {
    await navigator.clipboard?.writeText(command).catch(() => undefined);
    setCopied(id);
    setTimeout(() => setCopied(""), 1400);
  };

  return (
    <main className="cb-page">
      <header className="cb-head">
        <h1>The command book</h1>
        <p>
          {COMMAND_COUNT} shell commands, each with what it really does, the trap inside it, and a warning on the ones
          that can lose data. Type what you want to do — in English, French or Darija — and copy the line. The agent
          reads the same book through its <code>command_help</code> tool.
        </p>
      </header>

      <div className="cb-controls">
        <input
          type="search"
          data-command-search
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="find files by date, replace text in place, what is on a port, follow a log…"
          aria-label="Search the command book"
        />
        <div className="cb-tabs">
          <button type="button" data-command-tab data-on={section === "all"} onClick={() => setSection("all")}>
            All ({COMMAND_COUNT})
          </button>
          {SECTIONS.map((entry) => (
            <button key={entry.id} type="button" data-command-tab data-on={section === entry.id} onClick={() => setSection(entry.id)}>
              {entry.label} ({COMMANDS.filter((command) => command.section === entry.id).length})
            </button>
          ))}
        </div>
      </div>

      <p className="cb-note">
        {section === "all" ? "Everything, grouped by what it is for." : SECTIONS.find((entry) => entry.id === section)?.note}
      </p>

      <div className="cb-list">
        {shown.map((entry) => (
          <article key={entry.id} className="cb-card" data-command-card data-danger={Boolean(entry.danger)}>
            <header>
              <span className="cb-sec">{SECTIONS.find((item) => item.id === entry.section)?.label}</span>
              <h2>{entry.title}</h2>
              {entry.danger ? <span className="cb-flag">careful</span> : null}
            </header>
            <pre>
              <code>{entry.command}</code>
            </pre>
            <p>{entry.note}</p>
            {entry.danger ? <p className="cb-warn">{entry.danger}</p> : null}
            <div className="cb-actions">
              <button type="button" onClick={() => void copy(entry.id, entry.command)}>
                {copied === entry.id ? "Copied ✓" : "Copy the command"}
              </button>
            </div>
          </article>
        ))}
        {!shown.length && (
          <p className="cb-empty">
            Nothing matches. Ask the agent instead — it can search the same book in a chat, or say plainly that it does
            not know.
          </p>
        )}
      </div>

      <footer className="cb-foot">
        <p>
          Coverage follows <a href="https://github.com/jlevy/the-art-of-command-line">jlevy/the-art-of-command-line</a>{" "}
          (CC BY-SA 4.0, 162k stars) — the sections, the commands worth knowing, and nothing of its prose: every
          explanation here is written for this site. The credits are in <code>src/skills/NOTICE.md</code>.
        </p>
        <p>
          Two rules that matter more than any command: read a command before you run it, and never paste one that
          deletes, overwrites or kills without reading the warning first.
        </p>
      </footer>
    </main>
  );
}
