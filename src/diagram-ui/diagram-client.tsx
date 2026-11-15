"use client";

import { useMemo, useState } from "react";

import { Icons } from "@/app-shell/icons";
import { diagramDoc, type DiagramZoom } from "@/diagram-ui/diagram-doc";
import { DiagramColumns } from "@/diagram-ui/diagram-columns";

/* The builder's screen. Three tabs, because a diagram is three things at once: the picture a
   person reads, the Mermaid text they can keep or paste, and the .drawio file they can open in
   diagrams.net and move a box in. The findings panel is not decoration either: it is the linter's
   answer, and it is shown even when everything passes (so "no errors" is a statement, not silence). */

type Finding = { level: "error" | "warn"; rule: string; message: string; line?: number };

type Answer = {
  kind?: "repo" | "site";
  repo: string;
  branch: string;
  pagesRead?: number;
  mermaid: string;
  drawio: string;
  sentence: string;
  findings: Finding[];
  stats: { nodes: number; edges: number; groups: number; files: number };
  groups: { layer: string; title: string; tone: string; nodes: number }[];
};

const EXAMPLES = [
  { repo: "pallets/flask", note: "a framework: app, routing, templating, sessions" },
  { repo: "sindresorhus/is-odd", note: "one file — a diagram of almost nothing, on purpose" },
  { repo: "expressjs/express", note: "a small core with a wide edge" },
];

/* a website has no imports to read, so it is walked instead: the home page, the pages it links to,
   the forms, the assets it serves itself, and the third parties it loads without asking. */
const SITES = [
  { site: "https://www.maroc.ma", note: "a Moroccan institutional site: sections, forms, third parties" },
  { site: "https://www.hespress.com", note: "a news site: many pages, many external scripts" },
  { site: "https://nextjs.org", note: "a documentation site with a wide nav" },
];

type Props = {
  layers: { id: string; title: string; tone: string; hint: string }[];
  tones: string[];
};

export function DiagramClient({ layers, tones }: Props) {
  const [mode, setMode] = useState<"repo" | "site">("repo");
  const [repo, setRepo] = useState("");
  const [direction, setDirection] = useState<"TD" | "LR">("TD");
  const [maxNodes, setMaxNodes] = useState(34);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [tab, setTab] = useState<"picture" | "mermaid" | "drawio">("picture");
  /* the labels are the point: a diagram you cannot read is a shape you cannot use, so the frame
   opens at real size and the whole-shape view is one click away */
const [zoom, setZoom] = useState<DiagramZoom>("actual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [own, setOwn] = useState("");
  const [ownFindings, setOwnFindings] = useState<Finding[] | null>(null);
  const [ownBusy, setOwnBusy] = useState(false);
  const [ownError, setOwnError] = useState("");

  const problems = useMemo(() => (answer ? answer.findings : []), [answer]);
  const errors = problems.filter((finding) => finding.level === "error");

  const draw = async (target?: string, which: "repo" | "site" = mode) => {
    const wanted = (target ?? repo).trim();
    if (!wanted) {
      setError(which === "repo" ? "Give a repository: owner/repo or a GitHub link." : "Give a website: maroc.ma or https://www.maroc.ma");
      return;
    }
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch("/api/diagram", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(which === "repo" ? { repo: wanted, direction, maxNodes } : { site: wanted, direction }),
      });
      const data = (await response.json().catch(() => null)) as (Answer & { error?: string }) | null;
      if (!response.ok || !data)
        throw new Error(
          data?.error ??
            (response.status === 401 ? "Sign in first — reading a repository needs an account. A website does not." : `The diagram failed (${response.status}).`),
        );
      setAnswer(data);
      setRepo(data.kind === "site" ? `https://${data.repo}` : data.repo);
      setTab("picture");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const checkOwn = async () => {
    if (!own.trim()) {
      setOwnError("Paste a diagram first.");
      return;
    }
    setOwnBusy(true);
    setOwnError("");
    setOwnFindings(null);
    try {
      const response = await fetch("/api/diagram/lint", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mermaid: own }),
      });
      const data = (await response.json().catch(() => null)) as { findings?: Finding[]; error?: string } | null;
      if (!response.ok || !data?.findings) throw new Error(data?.error ?? `The check failed (${response.status}).`);
      setOwnFindings(data.findings);
    } catch (caught) {
      setOwnError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setOwnBusy(false);
    }
  };

  const save = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setCopied(name);
    setTimeout(() => setCopied(""), 1500);
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      setCopied("");
    }
  };

  const slug = answer ? answer.repo.replace(/[^a-z0-9]+/gi, "-").toLowerCase() : "diagram";

  return (
    <main className="zn-page dg-page">
      <h1 className="zn-h1">
        <Icons.diagram /> Diagram
      </h1>
      <p className="zn-sub">
        A <strong>repository</strong> or <strong>any website</strong>, drawn the way a diagram should be: <strong>layers as groups</strong>, a role under
        every name, a <strong>verb on every arrow</strong>, one closed set of tones, and every box a click away from its source. Out comes Mermaid (for
        GitHub, docs, any renderer) and a real <code>.drawio</code> file. No model call: a repository is read from its own imports, a site is walked
        page by page, so the same address always draws the same picture.
      </p>

      <section className="dg-form" aria-label="What to draw">
        <div className="dg-modes" role="tablist" aria-label="What to draw">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "repo"}
            className={`dg-chip ${mode === "repo" ? "dg-chip-on" : ""}`}
            onClick={() => {
              setMode("repo");
              setError("");
            }}
            disabled={busy}
          >
            Repository
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "site"}
            className={`dg-chip ${mode === "site" ? "dg-chip-on" : ""}`}
            onClick={() => {
              setMode("site");
              setError("");
            }}
            disabled={busy}
          >
            Any website
          </button>
        </div>
        <div className="dg-inputs">
          <label className="zn-label" htmlFor="dg-repo">
            {mode === "repo" ? "Repository" : "Website"}
          </label>
          <input
            id="dg-repo"
            className="zn-input"
            value={repo}
            onChange={(event) => setRepo(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !busy) void draw();
            }}
            placeholder={mode === "repo" ? "owner/repo, or https://github.com/owner/repo" : "your-site.ma, or https://any-site.com"}
            spellCheck={false}
            autoComplete="off"
          />
          <div className="dg-row">
            <label className="dg-opt">
              <span>Direction</span>
              <select value={direction} onChange={(event) => setDirection(event.target.value as "TD" | "LR")}>
                <option value="TD">Top → bottom</option>
                <option value="LR">Left → right</option>
              </select>
            </label>
            {mode === "repo" ? (
              <label className="dg-opt">
                <span>Boxes</span>
                <select value={maxNodes} onChange={(event) => setMaxNodes(Number(event.target.value))}>
                  {[18, 26, 34, 44].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button type="button" className="zn-btn zn-btn-primary" onClick={() => void draw()} disabled={busy}>
              {busy ? (mode === "repo" ? "Reading the repository…" : "Walking the site…") : "Draw it"}
            </button>
          </div>
          {error ? <div className="zn-error">{error}</div> : null}
          <div className="dg-examples">
            <span className="zn-faint">Try:</span>
            {(mode === "repo" ? EXAMPLES.map((example) => ({ key: example.repo, label: example.repo, note: example.note })) : SITES.map((example) => ({ key: example.site, label: example.site, note: example.note }))).map(
              (example) => (
                <button
                  key={example.key}
                  type="button"
                  className="dg-chip"
                  title={example.note}
                  onClick={() => {
                    setRepo(example.label);
                    void draw(example.label, mode);
                  }}
                  disabled={busy}
                >
                  {example.label}
                </button>
              ),
            )}
          </div>
        </div>
      </section>

      {answer ? (
        <section className="dg-out" aria-label="The diagram">
          <div className="dg-out-head">
            <div>
              <strong>{answer.kind === "site" ? `https://${answer.repo}` : answer.repo}</strong>
              <span className="zn-faint"> · {answer.sentence}</span>
            </div>
            <div className="dg-row">
              <button type="button" className="zn-btn zn-btn-sm" onClick={() => save(`${slug}.mmd`, answer.mermaid)}>
                {copied === `${slug}.mmd` ? "⬇ Saved" : "⬇ .mmd"}
              </button>
              <button type="button" className="zn-btn zn-btn-sm" onClick={() => save(`${slug}.drawio`, answer.drawio)}>
                {copied === `${slug}.drawio` ? "⬇ Saved" : "⬇ .drawio"}
              </button>
              <button type="button" className="zn-btn zn-btn-sm zn-btn-ghost" onClick={() => void copy(answer.mermaid, "md")}>
                {copied === "md" ? "Copied" : "Copy Mermaid"}
              </button>
            </div>
          </div>

          <DiagramColumns mermaid={answer.mermaid} />

          <div className="dg-tabs" role="tablist">
            {(
              [
                ["picture", "Picture"],
                ["mermaid", "Mermaid"],
                ["drawio", "draw.io XML"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>

          {tab === "picture" ? (
            <div className="dg-frame-wrap">
              <div className="dg-zoom" role="group" aria-label="How big to draw it">
                <button type="button" aria-pressed={zoom === "actual"} onClick={() => setZoom("actual")}>
                  1:1 — read it
                </button>
                <button type="button" aria-pressed={zoom === "fit"} onClick={() => setZoom("fit")}>
                  Whole shape
                </button>
              </div>
              <iframe
                key={zoom}
                className={`dg-frame dg-frame-${zoom}`}
                title={`${answer.repo} diagram`}
                /* a click inside the picture must open a TAB, not navigate this frame: a real site
                   refuses to be framed (X-Frame-Options), and the reader would be left looking at a
                   blank "this content has been blocked" page inside the diagram. */
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                srcDoc={diagramDoc(answer.mermaid, zoom)}
              />
              <p className="zn-faint dg-frame-note">
                Mermaid draws it in a sealed frame, from the same text you can download. It opens at <strong>1:1</strong> so the labels are
                readable — scroll inside the frame. <strong>Clicking a box opens its source in a new tab</strong> (never inside the frame: a real
                site refuses to be framed, and you would be looking at a blocked page). <strong>Whole shape</strong> zooms out until the entire system fits, which is how you see the
                layers but not the words. If the frame stays empty the text is still the truth — open the <strong>Mermaid</strong> tab.
              </p>
            </div>
          ) : (
            <pre className="dg-code" data-testid="dg-code">
              <code>{tab === "mermaid" ? answer.mermaid : answer.drawio}</code>
            </pre>
          )}

          <div className={`dg-findings ${errors.length ? "dg-findings-bad" : ""}`}>
            <strong>
              {errors.length ? `${errors.length} error${errors.length > 1 ? "s" : ""} — this would not render` : "Checks pass"}
              {problems.length - errors.length > 0 ? ` · ${problems.length - errors.length} note${problems.length - errors.length > 1 ? "s" : ""}` : ""}
            </strong>
            {problems.length ? (
              <ul>
                {problems.map((finding, index) => (
                  <li key={`${finding.rule}-${index}`} data-level={finding.level}>
                    <em>{finding.level === "error" ? "error" : "note"}</em> {finding.message}
                    {finding.line ? <span className="zn-faint"> (line {finding.line})</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="zn-faint">
                Structure, labels, styles and links all check out: every box is declared once, every arrow has a verb, every style and click
                points at something that exists.
              </p>
            )}
          </div>

          <div className="dg-legend">
            {answer.groups.map((group) => (
              <span key={group.layer} className="dg-legend-item" data-tone={group.tone}>
                <i aria-hidden />
                {group.title} <em>{group.nodes}</em>
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section className="dg-own" aria-labelledby="dg-own-title">
        <h2 className="zn-h2" id="dg-own-title">
          Check a diagram you already have
        </h2>
        <p className="zn-sub">
          The same linter the generator is held to. Paste Mermaid from anywhere — a README, another tool, your own hand — and it will say why
          a renderer refuses it before you find out on a slide.
        </p>
        <textarea
          className="zn-input dg-own-input"
          value={own}
          onChange={(event) => setOwn(event.target.value)}
          placeholder={"flowchart TD\n  a[\"Start\"] -->|\"hands off to\"| b[\"Finish\"]"}
          spellCheck={false}
          rows={7}
        />
        <div className="dg-row">
          <button type="button" className="zn-btn" onClick={() => void checkOwn()} disabled={ownBusy}>
            {ownBusy ? "Checking…" : "Check it"}
          </button>
          {ownFindings ? (
            <span className="zn-faint" data-testid="dg-own-result">
              {ownFindings.filter((finding) => finding.level === "error").length} error
              {ownFindings.filter((finding) => finding.level === "error").length === 1 ? "" : "s"} ·{" "}
              {ownFindings.filter((finding) => finding.level === "warn").length} note
              {ownFindings.filter((finding) => finding.level === "warn").length === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
        {ownError ? <div className="zn-error">{ownError}</div> : null}
        {ownFindings ? (
          <div className={`dg-findings ${ownFindings.some((f) => f.level === "error") ? "dg-findings-bad" : ""}`}>
            <strong>{ownFindings.length ? "What it found" : "Nothing wrong: every rule passes."}</strong>
            {ownFindings.length ? (
              <ul>
                {ownFindings.map((finding, index) => (
                  <li key={`${finding.rule}-${index}`} data-level={finding.level}>
                    <em>{finding.level === "error" ? "error" : "note"}</em> {finding.message}
                    {finding.line ? <span className="zn-faint"> (line {finding.line})</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="dg-rules" aria-labelledby="dg-rules-title">
        <h2 className="zn-h2" id="dg-rules-title">
          The rules it draws by
        </h2>
        <p className="zn-sub">
          A diagram is an argument, not an inventory. These are the rules the generator obeys and the linter enforces — borrowed from three
          skill packages that say the same thing in different words, and written out here so you can hold the picture to them.
        </p>
        <div className="dg-rules-grid">
          <article className="dg-rule">
            <h3>Seven layers, {tones.length} tones</h3>
            <p>One subgraph per layer and one tone per subgraph. A box&apos;s colour means its layer and nothing else.</p>
            <ul>
              {layers.map((layer) => (
                <li key={layer.id}>
                  <i aria-hidden data-tone={layer.tone} />
                  <strong>{layer.title}</strong> — {layer.hint}
                </li>
              ))}
            </ul>
          </article>
          <article className="dg-rule">
            <h3>One idea, then stop</h3>
            <p>
              Under 45 boxes, seven layers at most. The files that make the picture are the ones everything else imports, plus the entry
              points — not the whole tree. The sentence under the title says how many files were left out.
            </p>
          </article>
          <article className="dg-rule">
            <h3>A verb on every arrow</h3>
            <p>
              An arrow that says nothing is a line. <code>imports</code>, <code>uses</code>, <code>defines</code> — and the linter fails any
              edge without one.
            </p>
          </article>
          <article className="dg-rule">
            <h3>Validated, not hoped at</h3>
            <p>
              Balanced <code>subgraph</code>/<code>end</code>, no node declared twice, no style or click pointing at a box that does not
              exist, quoted labels for anything with punctuation. The findings come back with the diagram, always.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
