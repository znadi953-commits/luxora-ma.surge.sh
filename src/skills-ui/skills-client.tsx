"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { AREAS, SKILLS, type SkillArea } from "@/skills/library";

/* /skills — the method library: what the agent loads before a founder, design, build or learning
   job, written out so a person can read it too. The agent reaches the same briefs through its
   use_skill tool. */

export function SkillsClient() {
  const [area, setArea] = useState<SkillArea | "all">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string>("");
  const [copied, setCopied] = useState("");

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return SKILLS.filter((skill) => area === "all" || skill.area === area).filter(
      (skill) => !needle || `${skill.name} ${skill.when} ${skill.output} ${skill.brief}`.toLowerCase().includes(needle),
    );
  }, [area, query]);

  const copy = async (skillId: string, brief: string) => {
    await navigator.clipboard?.writeText(brief).catch(() => undefined);
    setCopied(skillId);
    setTimeout(() => setCopied(""), 1400);
  };

  const label = (id: SkillArea) => AREAS.find((entry) => entry.id === id)?.label ?? id;

  return (
    <main className="zk-page">
      <div className="zk-head">
        <div>
          <h1>Skills</h1>
          <p>
            The briefs Zin&rsquo;s agent loads before it works: the founder stack, the design rules, the discipline of proving a job is finished,
            and how to turn a document into knowledge you can be tested on. Each one is a real instruction set — read it, copy it, or let the
            agent run it with its <code>use_skill</code> tool.
          </p>
        </div>
      </div>

      <div className="zk-controls">
        <div className="zk-tabs">
          <button type="button" data-on={area === "all"} onClick={() => setArea("all")}>
            All ({SKILLS.length})
          </button>
          {AREAS.map((entry) => (
            <button key={entry.id} type="button" data-on={area === entry.id} onClick={() => setArea(entry.id)}>
              {entry.label} ({SKILLS.filter((skill) => skill.area === entry.id).length})
            </button>
          ))}
        </div>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter — pitch, contrast, debug…" aria-label="Filter the skills" />
      </div>

      <p className="zk-note">{area === "all" ? "Every area." : AREAS.find((entry) => entry.id === area)?.note}</p>

      <div className="zk-grid">
        {shown.map((skill) => (
          <article key={skill.id} className="zk-card" data-open={open === skill.id}>
            <header>
              <span className="zk-area">{label(skill.area)}</span>
              <h2>{skill.name}</h2>
              <p>{skill.when}</p>
            </header>
            <div className="zk-meta">
              <strong>Returns</strong> {skill.output}
            </div>
            <div className="zk-actions">
              <button type="button" onClick={() => setOpen(open === skill.id ? "" : skill.id)}>
                {open === skill.id ? "Hide the brief" : "Read the brief"}
              </button>
              <button type="button" onClick={() => void copy(skill.id, skill.brief)}>
                {copied === skill.id ? "Copied ✓" : "Copy"}
              </button>
            </div>
            {open === skill.id && (
              <div className="zk-brief">
                <p>{skill.brief}</p>
                <small>
                  In the agent: “use the {skill.id} skill on …” — or paste this brief into the Chat as your instruction.
                </small>
              </div>
            )}
          </article>
        ))}
        {!shown.length && <p className="zk-empty">Nothing matches that filter.</p>}
      </div>

      <section className="zk-foot">
        <h2>Where these come from</h2>
        <p>
          The coverage follows four MIT projects the site&rsquo;s work was asked to adopt — startup-founder-skills, platform-design-skills,
          tutor-skills and Aegis — rewritten for Zin and for one serverless function. The words here are the site&rsquo;s own; the credits are in{" "}
          <code>src/skills/NOTICE.md</code>.
        </p>
        <p>
          The agent can run any of them now: <Link href="/agent">open the Agent</Link> and ask for the job in your own words — it picks the skill,
          or you name it.
        </p>
      </section>
    </main>
  );
}
