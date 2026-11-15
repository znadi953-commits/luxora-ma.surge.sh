"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* /understand — a repository you have never seen, drawn as a map.

   Type owner/repo: the server unpacks it, notes what each file imports and what
   it exports, and hands back a graph. Here it is laid out with a small force
   simulation (springs on the imports, repulsion between everything), drawn as
   SVG, and made clickable: a file tells you what it exports, what it pulls in
   and who imports it. Then "Explain it" asks the agent for a guided tour, from
   the same numbers. */

type Node = { id: string; label: string; kind: "file" | "package" | "symbol"; lang?: string; loc?: number; symbols?: number; folder: string; weight: number };
type Edge = { from: string; to: string; kind: "import" | "uses" | "defines" };
type SiteInfo = {
  url: string;
  origin: string;
  title: string;
  description: string;
  lang: string;
  tech: string[];
  words: number;
  images: number;
  forms: number;
  headings: { level: number; text: string }[];
  pages: { path: string; title: string; status: number; words: number; inLinks: number; outLinks: number; ms: number }[];
  external: { host: string; links: number }[];
  sitemap: boolean;
  robots: boolean;
  missing: string[];
};

type Graph = {
  mode?: "repo" | "site";
  site?: SiteInfo;
  repo: string;
  owner: string;
  name: string;
  branch: string;
  nodes: Node[];
  edges: Edge[];
  stats: { files: number; folders: number; lines: number; symbols: number; edges: number; packages: number; languages: { lang: string; files: number }[] };
  hotspots: { path: string; loc: number; symbols: number; importedBy: number; imports: number }[];
  orphans: string[];
  hubs: { path: string; importedBy: number }[];
  packages: { name: string; uses: number }[];
  cycles: string[][];
  entryPoints: string[];
  folders: { path: string; files: number; lines: number }[];
  readingOrder: string[];
};

type Placed = Node & { x: number; y: number; r: number; imports: number; importedBy: number };

type Mode = "repo" | "site";

const EXAMPLES: Record<Mode, string[]> = {
  repo: ["pacifio/atlas", "Oldcircle/geo-sleuth", "hypit-ai/hypit", "hesreallyhim/awesome-claude-code"],
  site: ["luxora-studio-blush.vercel.app", "news.ycombinator.com", "wikipedia.org", "openstreetmap.org"],
};
const W = 900;
const H = 560;

/** A few hundred rounds of springs and repulsion: enough for a shape you can read.
 *  A website has a dozen pages, not a hundred files, so it gets a wider spread — otherwise the page
 *  cluster collapses into one unreadable knot in the middle of the canvas. */
function layout(graph: Graph): { placed: Placed[]; edges: Edge[] } {
  const spread = graph.site ? 1.7 : 1;
  const ids = new Set(graph.nodes.map((node) => node.id));
  const edges = graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
  const imports = new Map<string, number>();
  const importedBy = new Map<string, number>();
  for (const edge of edges) {
    imports.set(edge.from, (imports.get(edge.from) ?? 0) + 1);
    importedBy.set(edge.to, (importedBy.get(edge.to) ?? 0) + 1);
  }

  const placed: Placed[] = graph.nodes.map((node, index) => {
    const angle = index * 2.399963; // golden angle: no clumps on the first frame
    const radius = (40 + Math.sqrt(index) * 26) * spread;
    const traffic = (importedBy.get(node.id) ?? 0) * 2 + (imports.get(node.id) ?? 0);
    return {
      ...node,
      x: W / 2 + Math.cos(angle) * radius,
      y: H / 2 + Math.sin(angle) * radius,
      r: node.kind === "package" ? 5 : Math.min(15, 4 + Math.sqrt(traffic + Math.max(node.weight, 1)) * 0.9),
      imports: imports.get(node.id) ?? 0,
      importedBy: importedBy.get(node.id) ?? 0,
    };
  });

  const byId = new Map(placed.map((node) => [node.id, node]));
  const link = edges
    .map((edge) => ({ a: byId.get(edge.from), b: byId.get(edge.to), kind: edge.kind }))
    .filter((entry): entry is { a: Placed; b: Placed; kind: Edge["kind"] } => Boolean(entry.a && entry.b));

  for (let round = 0; round < 260; round += 1) {
    const cooling = 1 - round / 300;
    /* push everything apart */
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy) || 0.01;
        if (distance > 200 * spread) continue;
        const push = ((260 * 26 * spread) / (distance * distance)) * cooling;
        dx = (dx / distance) * push;
        dy = (dy / distance) * push;
        a.x -= dx;
        a.y -= dy;
        b.x += dx;
        b.y += dy;
      }
    }
    /* pull imports together */
    for (const entry of link) {
      const dx = entry.b.x - entry.a.x;
      const dy = entry.b.y - entry.a.y;
      const distance = Math.hypot(dx, dy) || 0.01;
      const pull = (distance - 78 * spread) * 0.012 * cooling;
      entry.a.x += (dx / distance) * pull;
      entry.a.y += (dy / distance) * pull;
      entry.b.x -= (dx / distance) * pull;
      entry.b.y -= (dy / distance) * pull;
    }
    /* gravity, so nothing drifts away */
    for (const node of placed) {
      node.x += (W / 2 - node.x) * 0.006 * cooling;
      node.y += (H / 2 - node.y) * 0.006 * cooling;
      node.x = Math.min(W - 14, Math.max(14, node.x));
      node.y = Math.min(H - 14, Math.max(14, node.y));
    }
  }
  return { placed, edges: link.map((entry) => ({ from: entry.a.id, to: entry.b.id, kind: entry.kind })) };
}

const LANG_COLOUR: Record<string, string> = {
  ts: "#3ec5ff",
  py: "#ffd166",
  go: "#5ee0c0",
  rust: "#ff9d6b",
  java: "#c792ea",
  ruby: "#ff7b9c",
  php: "#9aa7ff",
  c: "#b8c4cc",
  other: "#7d8587",
};

export function UnderstandClient({ initialRepo = "", initialSite = "" }: { initialRepo?: string; initialSite?: string }) {
  const [mode, setMode] = useState<Mode>(initialSite ? "site" : "repo");
  const [repo, setRepo] = useState(initialSite || initialRepo);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hover, setHover] = useState<string>("");
  const [chosen, setChosen] = useState<string>("");
  const [query, setQuery] = useState("");
  const [tour, setTour] = useState("");
  const [tourBusy, setTourBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const run = useCallback(
    async (what: string, which: Mode = "repo") => {
      const value = what.trim();
      if (!value) return;
      setBusy(true);
      setError("");
      setTour("");
      setChosen("");
      setMode(which);
      try {
        const response = await fetch("/api/understand", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(which === "site" ? { site: value } : { repo: value }),
        });
        const data = (await response.json()) as { graph?: Graph; text?: string; error?: string };
        if (!response.ok || !data.graph) throw new Error(data.error ?? `The map failed (${response.status})`);
        setGraph(data.graph);
        setText(data.text ?? "");
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "That repository could not be read");
        setGraph(null);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (initialSite) void run(initialSite, "site");
    else if (initialRepo) void run(initialRepo, "repo");
  }, [initialRepo, initialSite, run]);

  const { placed, edges } = useMemo(() => (graph ? layout(graph) : { placed: [], edges: [] }), [graph]);
  const byId = useMemo(() => new Map(placed.map((node) => [node.id, node])), [placed]);
  const neighbours = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const edge of edges) {
      if (!map.has(edge.from)) map.set(edge.from, new Set());
      if (!map.has(edge.to)) map.set(edge.to, new Set());
      map.get(edge.from)?.add(edge.to);
      map.get(edge.to)?.add(edge.from);
    }
    return map;
  }, [edges]);

  const match = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return null;
    return placed.filter((node) => node.id.toLowerCase().includes(needle));
  }, [placed, query]);

  const spotlight = chosen || hover;
  const dim = (id: string) => Boolean(spotlight) && id !== spotlight && !neighbours.get(spotlight)?.has(id);

  const explain = async () => {
    if (!graph || tourBusy) return;
    setTourBusy(true);
    setTour("");
    abort.current?.abort();
    abort.current = new AbortController();
    try {
      const prompt = graph.site
        ? `Here is the map of a website I want to understand:\n\n${text}\n\nWalk me through it like a consultant who has just audited it: what this business or project is, how the pages are organised and whether that organisation makes sense, where a visitor is led and where they get stuck, what is missing or weak (from the "missing or weak" line only), and what I should look at first. Then answer: what would I change first, in order? Use short headings and bullets, name real pages from the map, and do not invent pages that are not in it.`
        : `Here is the map of a repository I want to understand:\n\n${text}\n\nWalk me through it like a senior engineer onboarding a new teammate: what it is, how it is put together, where the real logic lives, what I should read first and in what order, and what looks risky (cycles, god files, orphans). Then answer: what would I change first? Use short headings and bullets, name real files from the map, and do not invent files that are not in it.`;
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: prompt }] }),
        signal: abort.current.signal,
      });
      if (!response.ok || !response.body) throw new Error(`The agent answered ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload.startsWith("{")) continue;
          try {
            const event = JSON.parse(payload) as { type?: string; text?: string };
            if (event.type === "answer" && event.text) {
              answer = event.text;
              setTour(answer);
            }
          } catch {
            /* a partial frame: the next read will finish it */
          }
        }
      }
      if (!answer) setTour("The agent answered nothing — try again.");
    } catch (problem) {
      if ((problem as Error).name !== "AbortError") setTour(problem instanceof Error ? problem.message : "The agent did not answer");
    } finally {
      setTourBusy(false);
    }
  };

  const inspect = chosen ? byId.get(chosen) : null;
  const fileOf = (id: string) => graph?.hotspots.find((spot) => spot.path === id);
  const detail = chosen && graph ? {
    path: chosen,
    node: inspect,
    imports: edges.filter((edge) => edge.from === chosen).map((edge) => edge.to),
    importedBy: edges.filter((edge) => edge.to === chosen).map((edge) => edge.from),
    spot: fileOf(chosen),
  } : null;

  return (
    <main className="zu-page">
      <header className="zu-head">
        <p className="zu-kicker">Understand</p>
        <h1>Any site or repository, drawn as a map</h1>
        <p>
          Paste a website — yours, a client&apos;s, a competitor&apos;s — and it is read page by page: what each page is, which page links to
          which, what the site is built with, which pages nothing links to and what is missing. Or paste a GitHub repository and get the same
          answer about its code. Free, keyless, nothing stored.
        </p>
      </header>

      <div className="zu-modes" role="tablist" aria-label="What to map">
        {([
          ["site", "A website", "any address: example.com"],
          ["repo", "A repository", "owner/repo on GitHub"],
        ] as const).map(([id, label, line]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            data-on={mode === id ? "1" : undefined}
            onClick={() => {
              setMode(id);
              setGraph(null);
              setError("");
              setRepo("");
            }}
          >
            <b>{label}</b>
            <small>{line}</small>
          </button>
        ))}
      </div>

      <form
        className="zu-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(repo, mode);
        }}
      >
        <input
          value={repo}
          onChange={(event) => setRepo(event.target.value)}
          placeholder={mode === "site" ? "example.com or https://example.com/pricing" : "owner/repo or https://github.com/owner/repo"}
          aria-label={mode === "site" ? "Website address" : "GitHub repository"}
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" className="zu-go" disabled={busy}>
          {busy ? (mode === "site" ? "Reading the site…" : "Reading the repo…") : "Map it"}
        </button>
      </form>

      {!graph && !busy ? (
        <div className="zu-examples">
          <span>Try</span>
          {EXAMPLES[mode].map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setRepo(example);
                void run(example, mode);
              }}
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="zu-error">{error}</p> : null}
      {busy ? (
        <p className="zu-loading">
          {mode === "site"
            ? "Opening the home page, following the links inside it, reading up to twelve pages… about ten seconds."
            : "Unpacking the archive, reading every file, counting imports… a big repository takes up to a minute."}
        </p>
      ) : null}

      {graph ? (
        <>
          <section className="zu-stats" aria-label="At a glance">
            <div>
              <b>{graph.site ? graph.site.origin.replace(/^https?:\/\//, "") : graph.repo}</b>
              <small>
                {graph.site
                  ? `${graph.site.pages.length} pages · ${graph.site.tech.length ? graph.site.tech.slice(0, 3).join(" · ") : "no framework detected"}`
                  : `${graph.branch} · ${graph.stats.languages.map((lang) => `${lang.lang} ${lang.files}`).join(" · ")}`}
              </small>
            </div>
            {(graph.site
              ? ([
                  ["pages", graph.site.pages.length],
                  ["links", graph.stats.edges],
                  ["words", graph.stats.lines.toLocaleString("en-US")],
                  ["external hosts", graph.stats.packages],
                  ["forms", graph.site.forms],
                ] as [string, string | number][])
              : ([
                  ["files", graph.stats.files],
                  ["lines", graph.stats.lines.toLocaleString("en-US")],
                  ["symbols", graph.stats.symbols],
                  ["packages", graph.stats.packages],
                  ["folders", graph.stats.folders],
                ] as [string, string | number][])
            ).map(([label, value]) => (
              <div key={String(label)}>
                <b>{value}</b>
                <small>{label}</small>
              </div>
            ))}
          </section>

          <div className="zu-tools">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={graph.site ? "Find a page…" : "Find a file…"}
              aria-label={graph.site ? "Find a page" : "Find a file"}
            />
            <button type="button" className="zu-go" onClick={() => void explain()} disabled={tourBusy}>
              {tourBusy ? "The agent is reading it…" : graph.site ? "Explain the site" : "Explain it"}
            </button>
            <a
              className="zu-mini"
              href={graph.site ? graph.site.url : `https://github.com/${graph.repo}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              {graph.site ? "Open the site" : "Open on GitHub"}
            </a>
          </div>

          {match ? (
            <ul className="zu-matches">
              {match.slice(0, 12).map((node) => (
                <li key={node.id}>
                  <button type="button" onClick={() => setChosen(node.id)}>
                    {node.id}
                  </button>
                </li>
              ))}
              {!match.length ? <li className="zu-faint">No file with that name in the map.</li> : null}
            </ul>
          ) : null}

          <div className="zu-canvas">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Import map of ${graph.repo}`}>
              {edges.map((edge) => {
                const a = byId.get(edge.from);
                const b = byId.get(edge.to);
                if (!a || !b) return null;
                const faded = dim(edge.from) && dim(edge.to);
                return (
                  <line
                    key={`${edge.from}->${edge.to}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={edge.kind === "uses" ? "#5c6b73" : "#8899a6"}
                    strokeOpacity={faded ? 0.05 : edge.kind === "uses" ? 0.18 : 0.32}
                    strokeWidth={edge.kind === "uses" ? 0.6 : 0.9}
                  />
                );
              })}
              {placed.map((node) => {
                const active = node.id === spotlight;
                return (
                  <g key={node.id} onMouseEnter={() => setHover(node.id)} onMouseLeave={() => setHover("")} onClick={() => setChosen(node.id)} className="zu-node">
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.r}
                      fill={node.kind === "package" ? "#5c6b73" : LANG_COLOUR[node.lang ?? "other"] ?? LANG_COLOUR.other}
                      fillOpacity={dim(node.id) ? 0.18 : active ? 1 : 0.82}
                      stroke={active ? "#d1fe17" : "transparent"}
                      strokeWidth={active ? 2 : 0}
                    />
                    {active || node.r > 10 || graph.site ? (
                      <text x={node.x + node.r + 3} y={node.y + 3} fontSize={active ? 11 : 9} fill={active ? "#eef0f0" : "#9aa7ae"} opacity={dim(node.id) ? 0.25 : 1}>
                        {node.label}
                      </text>
                    ) : null}
                    <title>{`${node.id}${node.loc ? ` · ${node.loc} lines` : ""}${node.importedBy ? ` · imported by ${node.importedBy}` : ""}`}</title>
                  </g>
                );
              })}
            </svg>
            <div className="zu-key">
              {Object.entries(LANG_COLOUR)
                .filter(([lang]) => graph.stats.languages.some((entry) => entry.lang === lang))
                .map(([lang, colour]) => (
                  <span key={lang}>
                    <i style={{ background: colour }} />
                    {lang}
                  </span>
                ))}
              <span>
                <i style={{ background: "#5c6b73" }} />
                {graph.site ? "external site" : "package"}
              </span>
            </div>
          </div>

          {graph.site ? (
            <section className="zu-site" aria-label="What the site is">
              <div className="zu-site-head">
                <b>{graph.site.title}</b>
                <span className="zu-mini-2">
                  {graph.site.origin.replace(/^https?:\/\//, "")} · {graph.site.lang || "no lang attribute"}
                  {graph.site.sitemap ? " · sitemap ✓" : " · no sitemap"}
                  {graph.site.robots ? " · robots ✓" : " · no robots.txt"}
                </span>
              </div>
              {graph.site.description ? <p className="zu-site-desc">{graph.site.description}</p> : null}

              {graph.site.headings.length ? (
                <div className="zu-site-block">
                  <span className="zu-label">The home page says</span>
                  <ol className="zu-outline">
                    {graph.site.headings.map((heading, index) => (
                      <li key={`${heading.level}-${index}`} data-level={heading.level}>
                        <em>h{heading.level}</em>
                        {heading.text}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {graph.site.tech.length ? (
                <div className="zu-site-block">
                  <span className="zu-label">Built with</span>{" "}
                  {graph.site.tech.map((tech) => (
                    <span key={tech} className="zu-chip zu-chip-still">
                      {tech}
                    </span>
                  ))}
                </div>
              ) : null}

              {graph.site.missing.length ? (
                <div className="zu-site-block">
                  <span className="zu-label">Missing or weak</span>
                  <ul className="zu-missing">
                    {graph.site.missing.map((row) => (
                      <li key={row}>{row}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="zu-site-block">
                  <span className="zu-label">Missing or weak</span>{" "}
                  <span className="zu-ok">nothing obvious: sitemap, robots, description, h1 and a contact page are all there.</span>
                </div>
              )}

              <div className="zu-site-block">
                <span className="zu-label">The pages, as read</span>
                <table className="zu-table">
                  <thead>
                    <tr>
                      <th>page</th>
                      <th>title</th>
                      <th>words</th>
                      <th>in</th>
                      <th>out</th>
                      <th>ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...graph.site.pages]
                      .sort((a, b) => b.inLinks - a.inLinks || b.words - a.words)
                      .map((page) => (
                        <tr key={page.path} onClick={() => setChosen(page.path)} className={chosen === page.path ? "on" : undefined}>
                          <td>
                            <b>{page.path}</b>
                          </td>
                          <td>{page.title.slice(0, 54)}</td>
                          <td>{page.words}</td>
                          <td>{page.inLinks}</td>
                          <td>{page.outLinks}</td>
                          <td>{page.ms}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {graph.site.external.length ? (
                <div className="zu-site-block">
                  <span className="zu-label">It sends people to</span>{" "}
                  {graph.site.external.map((entry) => (
                    <span key={entry.host} className="zu-chip zu-chip-still">
                      {entry.host} ×{entry.links}
                    </span>
                  ))}
                </div>
              ) : null}

              {graph.orphans.length ? (
                <div className="zu-site-block">
                  <span className="zu-label">Nothing on the site links to</span>{" "}
                  {graph.orphans.map((path) => (
                    <button key={path} type="button" className="zu-chip" onClick={() => setChosen(path)}>
                      {path}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {detail ? (
            <section className="zu-inspect">
              <div className="zu-inspect-head">
                <b>{detail.path}</b>
                <button type="button" className="zu-mini" onClick={() => setChosen("")}>
                  Close
                </button>
              </div>
              <p className="zu-faint">
                {detail.node?.loc ? `${detail.node.loc} lines · ` : ""}
                {detail.node?.symbols ? `${detail.node.symbols} exported names · ` : ""}
                {detail.imports.length} imports · imported by {detail.importedBy.length}
              </p>
              {detail.imports.length ? (
                <p>
                  <span className="zu-label">Imports</span>{" "}
                  {detail.imports.map((id) => (
                    <button key={id} type="button" className="zu-chip" onClick={() => setChosen(id)}>
                      {id}
                    </button>
                  ))}
                </p>
              ) : null}
              {detail.importedBy.length ? (
                <p>
                  <span className="zu-label">Used by</span>{" "}
                  {detail.importedBy.map((id) => (
                    <button key={id} type="button" className="zu-chip" onClick={() => setChosen(id)}>
                      {id}
                    </button>
                  ))}
                </p>
              ) : null}
              <a className="zu-mini" href={`https://github.com/${graph.repo}/blob/${graph.branch}/${detail.path}`} target="_blank" rel="noreferrer noopener">
                Read the file on GitHub
              </a>
            </section>
          ) : null}

          <div className="zu-grid">
            <section className="zu-card">
              <h2>Read in this order</h2>
              <ol>
                {graph.readingOrder.map((path) => (
                  <li key={path}>
                    <button type="button" onClick={() => setChosen(path)}>
                      {path}
                    </button>
                  </li>
                ))}
                {!graph.readingOrder.length ? <li className="zu-faint">No obvious entry point — look at the hubs on the right.</li> : null}
              </ol>
            </section>
            <section className="zu-card">
              <h2>Where the weight is</h2>
              <ul>
                {graph.hotspots.slice(0, 8).map((spot) => (
                  <li key={spot.path}>
                    <button type="button" onClick={() => setChosen(spot.path)}>
                      {spot.path}
                    </button>
                    <small>
                      {spot.loc} lines · {spot.importedBy} importers · {spot.symbols} symbols
                    </small>
                  </li>
                ))}
              </ul>
            </section>
            <section className="zu-card">
              <h2>Most depended on</h2>
              <ul>
                {graph.hubs.map((hub) => (
                  <li key={hub.path}>
                    <button type="button" onClick={() => setChosen(hub.path)}>
                      {hub.path}
                    </button>
                    <small>imported by {hub.importedBy} files</small>
                  </li>
                ))}
                {!graph.hubs.length ? <li className="zu-faint">Nothing imports anything: a script pile, or one language we read loosely.</li> : null}
              </ul>
            </section>
            <section className="zu-card">
              <h2>Dependencies</h2>
              <div className="zu-pkgs">
                {graph.packages.slice(0, 18).map((entry) => (
                  <span key={entry.name}>
                    {entry.name} <i>{entry.uses}</i>
                  </span>
                ))}
                {!graph.packages.length ? <p className="zu-faint">No third-party packages in the files we read.</p> : null}
              </div>
            </section>
            <section className="zu-card">
              <h2>Tangled</h2>
              {graph.cycles.length ? (
                <ul>
                  {graph.cycles.map((cycle) => (
                    <li key={cycle.join(">")}>
                      <small>{cycle.join(" → ")}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="zu-faint">No circular imports found — the graph is a clean tree of directions.</p>
              )}
              {graph.orphans.length ? (
                <>
                  <h2>Nothing imports these</h2>
                  <ul>
                    {graph.orphans.slice(0, 6).map((path) => (
                      <li key={path}>
                        <small>{path}</small>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
            <section className="zu-card">
              <h2>Folders by weight</h2>
              <ul>
                {graph.folders.map((folder) => (
                  <li key={folder.path}>
                    <b>{folder.path}</b>
                    <small>
                      {folder.files} files · {folder.lines.toLocaleString("en-US")} lines
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {tour || tourBusy ? (
            <section className="zu-tour" aria-live="polite">
              <h2>The agent&apos;s tour</h2>
              {tour ? <div className="zu-prose">{tour}</div> : <p className="zu-faint">Reading the map…</p>}
            </section>
          ) : null}

          <p className="zu-foot">
            Public archives only. A repository over about 9 MB packed is read file by file through jsDelivr, so a huge project gives you a map
            of its most important files rather than all of them. Want the same for a whole site in production? <Link href="/rea">RE lab</Link>.
          </p>
        </>
      ) : null}
    </main>
  );
}
