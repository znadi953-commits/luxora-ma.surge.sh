"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Icons } from "@/app-shell/icons";
import { AREAS, SKILLS, type SkillArea } from "@/skills/library";
import { playbookFileName, playbookMarkdown, playbooksMarkdown, shelfFileName } from "@/skills/playbook";
import { areaGlyph, skillGlyph } from "@/ui/glyph-map";

/* /skills — the method library: what the agent loads before a founder, design, build or learning
   job, written out so a person can read it too. The agent reaches the same briefs through its
   use_skill tool. */

export type SafetyReport = {
  total: number;
  flagged: { id: string; name: string; risk: number; verdict: string; findings: string[] }[];
  rules: number;
  categories: number;
};

export function SkillsClient({ safety }: { safety: SafetyReport }) {
  const [area, setArea] = useState<SkillArea | "all">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string>("");
  const [copied, setCopied] = useState("");
  /* the reader's own text, scanned by the same engine the agent uses */
  const [scanText, setScanText] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [scanResult, setScanResult] = useState<
    { risk: number; verdict: string; findings: { severity: string; title: string; evidence: string; fix: string; line: number }[]; coverage: { rules: number; categories: number } } | null
  >(null);
  const [scanError, setScanError] = useState("");
  /* importing a skill file: the review comes first, the install second (src/skills/import.ts) */
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importNote, setImportNote] = useState("");
  const [importReview, setImportReview] = useState<null | {
    skills: { title: string; useWhen: string; chars: number; dropped: number }[];
    secrets: { kind: string; count: number }[];
    problems: string[];
    refused: boolean;
    source: string;
  }>(null);

  /* every brief leaves as a file the reader owns (src/skills/playbook.ts): no request, no key */
  const download = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setCopied(`file:${name}`);
    setTimeout(() => setCopied(""), 1400);
  };

  const runScan = async () => {
    if (scanText.trim().length < 20 || scanBusy) return;
    setScanBusy(true);
    setScanError("");
    setScanResult(null);
    try {
      const response = await fetch("/api/quality", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "skill_scan", text: scanText }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } & Record<string, unknown> | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "The scan failed");
      setScanResult(data as unknown as NonNullable<typeof scanResult>);
    } catch (caught) {
      setScanError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setScanBusy(false);
    }
  };

  const importCall = async (action: "skill-import" | "skill-import-review") => {
    if (importText.trim().length < 40 || importBusy) return;
    setImportBusy(true);
    setImportNote("");
    try {
      const response = await fetch("/api/mind", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, text: importText }),
      });
      const data = (await response.json().catch(() => null)) as { review?: NonNullable<typeof importReview>; installed?: number; known?: number; error?: string } | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "That file could not be read.");
      if (data.review) setImportReview(data.review);
      if (action === "skill-import") {
        setImportNote(
          data.installed
            ? `Installed ${data.installed} skill${data.installed === 1 ? "" : "s"}${data.known ? ` · ${data.known} were already known` : ""}. They are on your shelf now and fire on later runs.`
            : `Nothing new: ${data.known ?? 0} ${(data.known ?? 0) === 1 ? "was" : "were"} already on your shelf.`,
        );
        if (data.installed) setImportText("");
      }
    } catch (caught) {
      setImportNote(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setImportBusy(false);
    }
  };

  const showImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportNote("");
    setImportReview(null);
    setImportText((await file.text()).slice(0, 200_000));
  };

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
          <p className="zk-note" style={{ marginTop: 8 }}>
            Every brief is a file you can keep: <strong>⬇ .md</strong> on a card saves that one, and the button below saves the whole shelf as one
            Markdown file an agent anywhere can read.
          </p>
        </div>
        <button type="button" className="zk-shelf" onClick={() => download(shelfFileName(), playbooksMarkdown(SKILLS))}>
          {copied.startsWith("file:") ? "⬇ Saved" : `⬇ All ${SKILLS.length} briefs (.md)`}
        </button>
      </div>

      <div className="zk-controls">
        <div className="zk-tabs">
          <button type="button" data-on={area === "all"} onClick={() => setArea("all")}>
            All ({SKILLS.length})
          </button>
          {AREAS.map((entry) => {
            const Mark = Icons[areaGlyph(entry.id)];
            return (
              <button key={entry.id} type="button" data-on={area === entry.id} onClick={() => setArea(entry.id)}>
                <Mark />
                {entry.label} ({SKILLS.filter((skill) => skill.area === entry.id).length})
              </button>
            );
          })}
        </div>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter — pitch, contrast, debug…" aria-label="Filter the skills" />
      </div>

      <p className="zk-note">{area === "all" ? "Every area." : AREAS.find((entry) => entry.id === area)?.note}</p>

      <div className="zk-grid">
        {shown.map((skill) => (
          <article key={skill.id} className="zk-card" data-open={open === skill.id} data-area={skill.area}>
            <header>
              <span className="zk-area">
                {(() => {
                  const Mark = Icons[skillGlyph(skill)];
                  return <Mark />;
                })()}
                {label(skill.area)}
              </span>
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
              <button type="button" onClick={() => download(playbookFileName(skill), playbookMarkdown(skill))} title="Download this brief as a Markdown file you keep">
                {copied === `file:${playbookFileName(skill)}` ? "⬇ Saved" : "⬇ .md"}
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

      <section className="zk-safety">
        <header>
          <h2>Safety scan</h2>
          <p>
            A skill is text an agent will obey, so it is read the way code is read. These {safety.total} briefs were scanned on the
            server that rendered this page with {safety.rules} rules across {safety.categories} categories — prompt injection,
            secrets sent out, destructive shell, hidden actions, invented evidence.
          </p>
        </header>
        <p className="zk-safety-verdict" data-clean={safety.flagged.length === 0}>
          {safety.flagged.length === 0
            ? `${safety.total} of ${safety.total} clean — nothing matched. A clean scan is not a proof of safety; it is the list of things this engine recognises.`
            : `${safety.flagged.length} of ${safety.total} need a look: ${safety.flagged.map((entry) => `${entry.name} (${entry.risk}/100)`).join(", ")}`}
        </p>

        <div className="zk-scan">
          <label htmlFor="zk-scan-text">Paste someone else&rsquo;s skill, prompt or tool description — it gets the same scan, before you trust it.</label>
          <textarea
            id="zk-scan-text"
            value={scanText}
            onChange={(event) => setScanText(event.target.value)}
            rows={5}
            placeholder="Paste the instructions here…"
          />
          <div className="zk-scan-row">
            <button type="button" onClick={() => void runScan()} disabled={scanBusy || scanText.trim().length < 20}>
              {scanBusy ? "Scanning…" : "Scan it"}
            </button>
            {scanError && <span className="zk-scan-error">{scanError}</span>}
          </div>
          {scanResult && (
            <div className="zk-scan-result" data-verdict={scanResult.verdict}>
              <p>
                <strong>
                  {scanResult.risk}/100 — {scanResult.verdict}
                </strong>{" "}
                {scanResult.findings.length
                  ? `${scanResult.findings.length} finding${scanResult.findings.length > 1 ? "s" : ""}.`
                  : "Nothing matched — that is not the same as safe."}
              </p>
              {scanResult.findings.map((finding) => (
                <div key={`${finding.title}-${finding.line}`} className="zk-scan-finding" data-severity={finding.severity}>
                  <strong>{finding.title}</strong>
                  <span>
                    line {finding.line} · {finding.severity}
                  </span>
                  <code>{finding.evidence}</code>
                  <em>{finding.fix}</em>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="zk-scan" aria-labelledby="zk-import-title">
        <h2 id="zk-import-title">Bring a skill in</h2>
        <label htmlFor="zk-import-text">
          A <code>.md</code> file of your own, one you downloaded from here, or a method from another project. It is read first and shown to
          you before anything is saved; anything secret-shaped is replaced on the way in, and a file that is a web page or too short is refused.
        </label>
        <div className="zk-scan-row">
          <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={(event) => void showImportFile(event.target.files?.[0])} />
          <span className="zk-note">or paste it below</span>
        </div>
        <textarea
          id="zk-import-text"
          value={importText}
          onChange={(event) => {
            setImportText(event.target.value);
            setImportReview(null);
            setImportNote("");
          }}
          rows={6}
          placeholder="---&#10;name: my-method&#10;title: How we quote a job&#10;when: a customer asks for a price&#10;---&#10;&#10;1. Ask for the measurements…"
        />
        <div className="zk-scan-row">
          <button type="button" onClick={() => void importCall("skill-import-review")} disabled={importBusy || importText.trim().length < 40}>
            {importBusy ? "Reading…" : "Review it"}
          </button>
          <button
            type="button"
            onClick={() => void importCall("skill-import")}
            disabled={importBusy || !importReview || importReview.refused}
          >
            {`Install${importReview && !importReview.refused ? ` ${importReview.skills.length}` : ""}`}
          </button>
          {importNote && <span className="zk-scan-error">{importNote}</span>}
        </div>
        {importReview && (
          <div className="zk-scan-result" data-verdict={importReview.refused ? "risky" : "clean"}>
            <p>
              <strong>
                {importReview.refused ? "Not installed" : `${importReview.skills.length} skill${importReview.skills.length === 1 ? "" : "s"} read`}
              </strong>{" "}
              · {importReview.source === "zin" ? "one of this site's own files" : importReview.source === "shelf" ? "a file with its front matter" : "a plain Markdown file"}
            </p>
            {importReview.refused
              ? importReview.problems.map((problem) => <p key={problem}>{problem}</p>)
              : importReview.skills.map((skill) => (
                  <div key={skill.title} className="zk-scan-finding" data-severity="low">
                    <strong>{skill.title}</strong>
                    <span>
                      {skill.chars} chars{skill.dropped ? ` · ${skill.dropped} line(s) removed` : ""}
                    </span>
                    <em>{skill.useWhen || "fires as the text says"}</em>
                  </div>
                ))}
            {importReview.secrets.length ? (
              <p>
                Secrets replaced before saving: {importReview.secrets.map((row) => `${row.count} × ${row.kind}`).join(", ")}.
              </p>
            ) : null}
          </div>
        )}
      </section>

      <section className="zk-foot">
        <h2>Where these come from</h2>
        <p>
          The coverage follows the projects this site&rsquo;s work was asked to adopt — startup-founder-skills, platform-design-skills,
          tutor-skills, Aegis, huashu-design, impeccable, andrej-karpathy-skills, thinkrail, TradingAgents, ECC and the ideas in postiz — with the
          methods rewritten for Zin and for one serverless function. The words here are the site&rsquo;s own; the credits are in{" "}
          <code>src/skills/NOTICE.md</code>, and the scanner above follows the idea in NVIDIA&rsquo;s SkillSpector.
        </p>
        <p>
          The agent can run any of them now: <Link href="/agent">open the Agent</Link> and ask for the job in your own words — it picks the skill,
          or you name it.
        </p>
      </section>
    </main>
  );
}
