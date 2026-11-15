"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/* /gamedev — 76 game-dev skills and a router, from gamedev-skills/awesome-gamedev-agent-skills
 * (Apache-2.0), read live from GitHub and read here: the person never has to open the repository to
 * use it.
 *
 * Two things this page must never do: pretend it wrote the skills, and leave the reader without the
 * reason it picked something. Every pick carries a line of why, every skill carries the credit.
 */

type Skill = { name: string; path: string };
type Group = { id: string; label: string; skills: Skill[] };
type Pick = Skill & { category: string; categoryLabel: string; why: string };
type Route = { ask: string; engine: { id: string; label: string } | null; picks: Pick[]; why: string; live: boolean };
type Opened = { path: string; title: string; description: string; text: string; source: string; license: string };

const CHIPS = [
  "platformer f Godot",
  "unity: enemy AI b behaviour tree",
  "water shader in three.js",
  "roguelike b procedural generation",
  "publish the game prototype on itch.io",
];

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A small, honest renderer: headings, lists, code, bold, links — no HTML from the source is trusted. */
function renderMarkdown(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let inCode = false;
  let list: "ul" | "ol" | null = null;
  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };
  const inline = (value: string) =>
    escapeHtml(value)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      closeList();
      out.push(inCode ? "</pre>" : "<pre>");
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(line));
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = Math.min(4, heading[1].length + 1);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const wanted = bullet ? "ul" : "ol";
      if (list !== wanted) {
        closeList();
        out.push(`<${wanted}>`);
        list = wanted;
      }
      out.push(`<li>${inline((bullet ?? numbered)![1])}</li>`);
      continue;
    }
    if (!line.trim()) {
      closeList();
      continue;
    }
    if (/^\|/.test(line)) {
      closeList();
      out.push(`<p class="gd-table">${escapeHtml(line)}</p>`);
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      closeList();
      out.push("<hr>");
      continue;
    }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  if (inCode) out.push("</pre>");
  return out.join("\n");
}

export function GamedevClient() {
  const [ask, setAsk] = useState("");
  const [route, setRoute] = useState<Route | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [total, setTotal] = useState(0);
  const [live, setLive] = useState(true);
  const [openCategory, setOpenCategory] = useState("");
  const [opened, setOpened] = useState<Opened | null>(null);
  const [reading, setReading] = useState("");

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const response = await fetch("/api/gamedev", { cache: "no-store" });
        const data = (await response.json()) as { groups?: Group[]; total?: number; live?: boolean };
        if (!alive) return;
        setGroups(Array.isArray(data.groups) ? data.groups : []);
        setTotal(data.total ?? 0);
        setLive(data.live !== false);
      } catch {
        /* the router still works on the fallback names */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const run = useCallback(async (text: string) => {
    const question = text.trim();
    if (question.length < 3) return;
    setBusy(true);
    setError("");
    setAsk(question);
    try {
      const response = await fetch("/api/gamedev", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ask: question }),
      });
      const data = (await response.json()) as Route & { error?: string };
      if (!response.ok) {
        setError(data.error ?? "The router did not answer.");
        return;
      }
      setRoute(data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The router did not answer.");
    } finally {
      setBusy(false);
    }
  }, []);

  const open = useCallback(async (path: string) => {
    setReading(path);
    setError("");
    try {
      const response = await fetch(`/api/gamedev?path=${encodeURIComponent(path)}`, { cache: "no-store" });
      const data = (await response.json()) as Opened & { error?: string };
      if (!response.ok) {
        setError(data.error ?? "That skill did not load.");
        return;
      }
      setOpened(data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That skill did not load.");
    } finally {
      setReading("");
    }
  }, []);

  const html = useMemo(() => (opened ? renderMarkdown(opened.text.replace(/^---[\s\S]*?\n---\n/, "")) : ""), [opened]);

  return (
    <main className="gd">
      <header className="gd-head">
        <p className="gd-kicker">Zin · game dev</p>
        <h1>{total || 76} game-dev skills, {groups.length || 9} families, 12 engines — read here</h1>
        <p className="gd-lead">
          A catalogue of game-development skills and a router (Godot, Unity, Unreal, Ebitengine, Bevy, Phaser, PixiJS, three.js, Defold, LÖVE, pygame,
          Roblox). Say what you are building; Zin picks the smallest set that answers it and opens the skill in this page. You never leave the site, and
          nothing is copied into it — the files stay the authors&apos;, Apache-2.0, credited below.
        </p>
      </header>

      <section className="gd-ask">
        <div className="gd-field">
          <input
            value={ask}
            onChange={(event) => setAsk(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void run(ask);
            }}
            placeholder="what should it build? — e.g. a platformer in Godot with double jump"
            aria-label="What are you building"
            maxLength={400}
            spellCheck={false}
          />
          <button type="button" onClick={() => void run(ask)} disabled={busy || ask.trim().length < 3}>
            {busy ? "Routing…" : "Which skills? ⏎"}
          </button>
        </div>
        <div className="gd-chips">
          {CHIPS.map((chip) => (
            <button key={chip} type="button" onClick={() => void run(chip)}>
              {chip}
            </button>
          ))}
        </div>
        {error ? <p className="gd-error">{error}</p> : null}
        {!live ? <p className="gd-note">GitHub did not answer just now, so the list below is the stored one — the skills open when the network returns.</p> : null}
      </section>

      {route ? (
        <section className="gd-route">
          <div className="gd-route-head">
            <h2>{route.engine ? `${route.engine.label} · ${route.picks.length} skill${route.picks.length === 1 ? "" : "s"}` : `${route.picks.length} skills, engine-agnostic`}</h2>
            <p>{route.why}</p>
          </div>
          <ol className="gd-picks">
            {route.picks.map((pick) => (
              <li key={pick.path}>
                <button type="button" onClick={() => void open(pick.path)}>
                  <b>{pick.name}</b>
                  <span>{pick.why}</span>
                  <em>{pick.categoryLabel}</em>
                </button>
                {reading === pick.path ? <span className="gd-loading">opening…</span> : null}
              </li>
            ))}
          </ol>
          <p className="gd-note">
            This is the router speaking, not a model: it reads the engine and the task out of your words, so it is instant and free. The skill itself is the
            author&apos;s words, opened read-only.
          </p>
        </section>
      ) : null}

      <section className="gd-browse">
        <h2>The whole catalogue</h2>
        <div className="gd-cats">
          {groups.map((group) => (
            <div key={group.id} className="gd-cat" data-open={openCategory === group.id}>
              <button type="button" className="gd-cat-head" onClick={() => setOpenCategory(openCategory === group.id ? "" : group.id)}>
                <b>{group.label}</b>
                <span>{group.skills.length}</span>
              </button>
              {openCategory === group.id ? (
                <ul>
                  {group.skills.map((skill) => (
                    <li key={skill.path}>
                      <button type="button" onClick={() => void open(skill.path)}>
                        {skill.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {opened ? (
        <div className="gd-reader" role="dialog" aria-modal="true" aria-label={opened.title}>
          <div className="gd-reader-bar">
            <span>
              read-only · {opened.license} · the author&apos;s words, not ours
            </span>
            <div>
              <a href={opened.source} target="_blank" rel="noopener noreferrer">
                Open on GitHub
              </a>
              <button type="button" onClick={() => setOpened(null)}>
                Close
              </button>
            </div>
          </div>
          <article className="gd-paper">
            <h2>{opened.title}</h2>
            {opened.description ? <p className="gd-desc">{opened.description}</p> : null}
            <div className="gd-md" dangerouslySetInnerHTML={{ __html: html }} />
            <footer>
              From <a href={opened.source} target="_blank" rel="noopener noreferrer">awesome-gamedev-agent-skills</a> · Apache-2.0 · Zin reads it live, it is
              not copied into this site.
            </footer>
          </article>
        </div>
      ) : null}

      <footer className="gd-foot">
        <p>
          Source: <a href="https://github.com/gamedev-skills/awesome-gamedev-agent-skills" target="_blank" rel="noopener noreferrer">gamedev-skills/awesome-gamedev-agent-skills</a>{" "}
          — 76 skills and a router, Apache-2.0. Zin reads the catalogue from GitHub (cached six hours) and shows each skill when you open it; no file of theirs
          lives in this repository.
        </p>
        <p>
          The rest of the studio: <a href="/learn">learning paths</a> · <a href="/agent">the agent</a> · <a href="/terminal">terminal</a> ·{" "}
          <a href="/radar">the radar</a>
        </p>
      </footer>
    </main>
  );
}
