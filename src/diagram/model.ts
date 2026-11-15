/* A repository, drawn the way the good diagrams we were shown are drawn.
 *
 * Three sources, three ideas, none of their code:
 *   · Agents365-ai/drawio-skill — a diagram is a *plan* before it is markup: group by layer, name
 *     the role, then emit (Mermaid or draw.io XML), then validate and look at the result.
 *   · cathrynlavery/diagram-design — design rules that make a diagram readable: one idea per
 *     picture, a small closed set of tones, short labels, edges that carry a verb.
 *   · tommyjepsen/awesome-ux-skills — the reader's job: what is the first thing to look at, what is
 *     grouped, what is decoration.
 *   · the two samples pasted (gitdiagram.com) — the target look: `subgraph` per layer, a title plus
 *     a role plus `[file]` per node, quoted verb on every edge, `classDef tone*` + `class` lines,
 *     and `click` on every node that has a source file.
 *
 * So this module builds a *model* first (layers, nodes, edges, tones), and the two emitters and the
 * linter work on that model. Nothing here talks to the network.
 */

export type LayerId = "entry" | "core" | "data" | "ui" | "external" | "quality" | "docs";

export type Tone = "blue" | "amber" | "mint" | "rose" | "indigo" | "teal" | "neutral";

export type LayerDef = { id: LayerId; title: string; tone: Tone; hint: string };

/** The closed set of tones — seven, the same seven the samples use. */
export const TONES: Record<Tone, { fill: string; stroke: string; text: string }> = {
  blue: { fill: "#dbeafe", stroke: "#2563eb", text: "#172554" },
  amber: { fill: "#fef3c7", stroke: "#d97706", text: "#78350f" },
  mint: { fill: "#dcfce7", stroke: "#16a34a", text: "#14532d" },
  rose: { fill: "#ffe4e6", stroke: "#e11d48", text: "#881337" },
  indigo: { fill: "#e0e7ff", stroke: "#4f46e5", text: "#312e81" },
  teal: { fill: "#ccfbf1", stroke: "#0f766e", text: "#134e4a" },
  neutral: { fill: "#f8fafc", stroke: "#334155", text: "#0f172a" },
};

export const LAYERS: LayerDef[] = [
  { id: "entry", title: "Entry points", tone: "blue", hint: "where a request, a command or a page starts" },
  { id: "core", title: "Core", tone: "amber", hint: "the files everything else leans on" },
  { id: "data", title: "Data & services", tone: "mint", hint: "storage, network, background work" },
  { id: "ui", title: "Interface", tone: "indigo", hint: "what a person sees and clicks" },
  { id: "quality", title: "Tests & tooling", tone: "rose", hint: "the code that checks the code" },
  { id: "docs", title: "Docs", tone: "teal", hint: "the words around the code" },
  { id: "external", title: "Outside", tone: "neutral", hint: "packages this project depends on" },
];

export type DiagramNode = {
  id: string;
  /** one short line: what this thing is */
  title: string;
  /** its job, in a few words */
  role: string;
  /** the file, when there is one */
  file?: string;
  layer: LayerId;
  /** how many edges touch it, so the emitter can keep the picture small */
  weight: number;
  /** a link to the source, when the repo is known */
  href?: string;
  /** drawn as a stadium: something outside the codebase */
  external?: boolean;
};

export type DiagramEdge = { from: string; to: string; label: string; kind: "import" | "uses" | "defines" | "calls" };

export type DiagramModel = {
  title: string;
  repo?: string;
  branch?: string;
  /** where the picture was read from — a repository's imports, or a site's own pages */
  origin?: "repo" | "site";
  groups: { layer: LayerId; title: string; tone: Tone; nodes: DiagramNode[] }[];
  edges: DiagramEdge[];
  /** numbers the page may state, measured from the input */
  stats: { nodes: number; edges: number; groups: number; files: number; entries?: number; links?: number };
};

/* ── naming ──────────────────────────────────────────────────────────────── */

const snake = (value: string) => value.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase();

/** A stable, readable node id: `node_app_py`, never `n1`. */
export function nodeId(file: string, taken: Set<string> = new Set()): string {
  const base = `node_${snake(file)}`.slice(0, 48);
  let id = base;
  let index = 2;
  while (taken.has(id)) id = `${base}_${index++}`;
  taken.add(id);
  return id;
}

/** Labels in the samples are `Title<br/>role<br/>[file]` — no HTML inside, so it is escaped. */
export function nodeLabel(node: DiagramNode): string {
  const clean = (value: string) => value.replace(/[<>"]/g, "").replace(/\s+/g, " ").trim();
  const parts = [clean(node.title)];
  if (node.role) parts.push(clean(node.role));
  if (node.file) parts.push(`[${clean(node.file)}]`);
  return parts.join("<br/>");
}

export function edgeLabel(kind: DiagramEdge["kind"]): string {
  return kind === "import" ? "imports" : kind === "defines" ? "defines" : kind === "calls" ? "calls" : "uses";
}

/* ── from a repository graph to a model ──────────────────────────────────── */

type GraphLike = {
  owner: string;
  name: string;
  branch: string;
  nodes: { id: string; label: string; kind: "file" | "package" | "symbol"; weight?: number; lang?: string; folder?: string }[];
  edges: { from: string; to: string; kind: "import" | "uses" | "defines" }[];
  entryPoints: string[];
  hotspots: { path: string; loc: number; symbols: number; importedBy: number; imports: number }[];
  hubs: { path: string; importedBy: number }[];
  stats: { files: number; lines: number; edges: number };
};

const DATA = /(^|\/)(api|server|db|store|storage|services?|lib\/db|jobs|workers?|cron|queue|billing)(\/|\.|$)/i;
const UI = /(^|\/)(ui|components?|pages|views|screens|styles?|app-shell|.*-ui)(\/|\.|$)/i;
const QUALITY = /(^|\/)(tests?|__tests__|spec|scripts|\.github|ci)(\/|\.|$)/i;
const DOCS = /(^|\/)(docs?|readme|changelog|license)(\/|\.|$)/i;

/** Which layer a file belongs to. Order matters: a test of a UI file is a test. */
export function layerOf(path: string, entryPoints: string[], hubs: Map<string, number>): LayerId {
  if (QUALITY.test(path)) return "quality";
  if (DOCS.test(path) || /\.(md|mdx|txt)$/i.test(path)) return "docs";
  if (entryPoints.includes(path)) return "entry";
  if (UI.test(path)) return "ui";
  if (DATA.test(path)) return "data";
  if ((hubs.get(path) ?? 0) >= 3) return "core";
  return "core";
}

/** A short human title from a path: `src/app/api/diagram/route.ts` → `route.ts`.
 *  Long test names are the one thing that makes a diagram unreadable, so the scaffolding goes
 *  first (`test_openapi_separate_input.py` → `openapi separate input.py`) and the result is cut
 *  at 30 characters with an ellipsis. */
export function titleOfPath(path: string): string {
  const raw = path.split("/").pop() ?? path;
  const dot = raw.lastIndexOf(".");
  const stem = dot > 0 ? raw.slice(0, dot) : raw;
  const ext = dot > 0 ? raw.slice(dot) : "";
  const bare = stem.replace(/^test_/i, "").replace(/[._-](test|spec)$/i, "");
  /* underscores read as glue: a long name gets spaces, a short one (`__init__`) keeps its shape */
  const name = (bare.length > 20 ? bare.replace(/_/g, " ") : bare) + ext;
  return name.length <= 30 ? name : `${name.slice(0, 28).replace(/[._\-\s]+$/, "")}…`;
}

const FOLDER_WORDS: Record<string, string> = {
  sansio: "framework-free core",
  api: "API layer",
  db: "database",
  store: "storage",
  services: "service layer",
  service: "service layer",
  ui: "interface",
  components: "components",
  pages: "pages",
  views: "views",
  tests: "tests",
  test: "tests",
  scripts: "tooling",
  cli: "command line",
  json: "serialisation",
  ctx: "context",
  templating: "rendering",
  views_: "views",
};

/** The role line: the folder it lives in, in words. Two segments at most, said like a person. */
export function roleOfPath(path: string, repoName = ""): string {
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  if (!folder) return "top-level file";
  const parts = folder
    .split("/")
    .filter((part) => !["src", "app", "lib", "packages", "internal", "pkg"].includes(part))
    .filter((part) => part !== repoName);
  if (!parts.length) return repoName ? `${repoName} package` : "package root";
  const said = parts.slice(-2).map((part) => FOLDER_WORDS[part] ?? part.replace(/[-_]/g, " "));
  return said.join(" · ");
}

/** Entry points of our own: the shallow files everyone starts from. /understand finds some of
 *  these (`main`, `index`, `app`), but a Python package opens at `__init__.py` and a Next app at
 *  `page.tsx`, so the diagram makes its own list rather than inherit a gap. */
export function entryFiles(paths: string[], known: string[], limit = 5, repoName = ""): string[] {
  const pattern = /(^|\/)(__init__|index|main|app|page|layout|mod|lib|cli|server|__main__)\.[a-z]+$/i;
  const noisy = /(^|\/)(examples?|tests?|__tests__|docs?|scripts|fixtures|benchmarks?|samples?)\//i;
  /* not every match is a door: `examples/javascript/js-example/__init__.py` is a sample, not the
     place a program starts. Depth first, then the folders that actually hold the program. */
  const score = (path: string) => {
    let value = path.split("/").length;
    if (/(^|\/)src\//.test(path)) value -= 1;
    if (repoName && path.includes(`/${repoName}/`)) value -= 1;
    if (noisy.test(path)) value += 3;
    return value;
  };
  const found = paths.filter((path) => pattern.test(path) && path.split("/").length <= 4);
  const ordered = [...new Set([...known.filter((path) => paths.includes(path)), ...found])];
  return ordered.sort((a, b) => score(a) - score(b) || a.localeCompare(b)).slice(0, limit);
}

export type ModelOptions = {
  /** how many nodes the picture may hold (design rule: under 45) */
  maxNodes?: number;
  /** how many dependency pills to draw */
  maxPackages?: number;
  /** where the repo lives, for click-throughs */
  href?: (path: string) => string;
};

export function modelFromGraph(graph: GraphLike, options: ModelOptions = {}): DiagramModel {
  const maxNodes = Math.min(60, Math.max(6, options.maxNodes ?? 34));
  const maxPackages = Math.min(12, Math.max(0, options.maxPackages ?? 5));
  const hubs = new Map(graph.hubs.map((hub) => [hub.path, hub.importedBy]));
  const files = graph.nodes.filter((node) => node.kind === "file");
  const symbols = graph.nodes.filter((node) => node.kind === "symbol");
  const packages = graph.nodes.filter((node) => node.kind === "package");
  /* our own entry list: /understand knows `main` and `index`, but not `__init__.py` or `page.tsx` */
  const entries = entryFiles(files.map((node) => node.id), graph.entryPoints, 5, graph.name);

  /* Which files earn a place. The rule is not "the biggest ones" — it is "the ones that are part
     of the story": entry points first, then a file only if it is already connected to something in
     the picture. A box with no arrow is a list item, not a diagram (the linter says so too), and a
     test suite is not what a project *is* — so tests and tooling are capped at a seventh of the
     scene and a test nobody else touches is never drawn. */
  const ranked = [...files].sort((a, b) => {
    const entry = Number(entries.includes(b.id)) - Number(entries.includes(a.id));
    if (entry) return entry;
    const hub = (hubs.get(b.id) ?? 0) - (hubs.get(a.id) ?? 0);
    if (hub) return hub;
    return (b.weight ?? 0) - (a.weight ?? 0);
  });
  const fileSlots = Math.max(4, maxNodes - Math.min(maxPackages, packages.length));
  const neighbours = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    neighbours.get(a)!.add(b);
  };
  for (const edge of graph.edges) {
    if (edge.kind !== "import") continue;
    link(edge.from, edge.to);
    link(edge.to, edge.from);
  }
  const qualityCap = Math.max(3, Math.round(fileSlots / 7));
  const keep: typeof ranked = [];
  const chosen = new Set<string>();
  const add = (node: (typeof ranked)[number]) => {
    keep.push(node);
    chosen.add(node.id);
  };
  for (const path of entries) {
    const node = ranked.find((one) => one.id === path);
    if (node && !chosen.has(node.id) && keep.length < fileSlots) add(node);
  }
  let quality = keep.filter((node) => layerOf(node.id, entries, hubs) === "quality").length;
  /* two sweeps: the first only takes files that touch the picture, the second tops up to a floor
     so a small repository is not left half-drawn — but never pads a big one with lonely boxes,
     because sixteen boxes with no arrow is a list, not a diagram */
  const floor = Math.max(8, Math.ceil(fileSlots * 0.6));
  for (const connectedOnly of [true, false]) {
    for (const node of ranked) {
      if (keep.length >= (connectedOnly ? fileSlots : floor)) break;
      if (chosen.has(node.id)) continue;
      if (connectedOnly && ![...(neighbours.get(node.id) ?? [])].some((other) => chosen.has(other))) continue;
      const isQuality = layerOf(node.id, entries, hubs) === "quality";
      if (isQuality && quality >= qualityCap) continue;
      add(node);
      if (isQuality) quality += 1;
    }
  }
  const taken = new Set<string>();

  const nodes: DiagramNode[] = keep.map((node) => ({
    id: nodeId(node.id, taken),
    title: titleOfPath(node.id),
    role: roleOfPath(node.id, graph.name),
    file: node.id,
    layer: layerOf(node.id, entries, hubs),
    weight: hubs.get(node.id) ?? 0,
    href: options.href ? options.href(node.id) : undefined,
  }));

  /* the packages the project leans on, drawn as stadium nodes so they read as "outside" */
  const topPackages = [...packages].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0)).slice(0, maxPackages);
  for (const pack of topPackages) {
    nodes.push({
      id: nodeId(`ext_${pack.label}`, taken),
      title: pack.label,
      role: "package",
      layer: "external",
      weight: pack.weight ?? 0,
      external: true,
    });
  }

  const byPath = new Map<string, DiagramNode>();
  for (const node of nodes) if (node.file) byPath.set(node.file, node);
  const extByLabel = new Map<string, DiagramNode>();
  for (const node of nodes) if (node.external) extByLabel.set(node.title, node);

  /* edges: file → file imports, then file → package; both deduped, both labelled with a verb */
  const edges: DiagramEdge[] = [];
  const seen = new Set<string>();
  const externalEdges: { from: DiagramNode; to: DiagramNode }[] = [];
  for (const edge of graph.edges) {
    const from = byPath.get(edge.from);
    if (!from) continue;
    const to = byPath.get(edge.to);
    if (to && to.id !== from.id) {
      const key = `${from.id}>${to.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ from: from.id, to: to.id, label: edgeLabel(edge.kind), kind: edge.kind });
      }
      continue;
    }
    /* a file importing a package that is in the picture */
    /* /understand names a package edge `pkg:react`; our own nodes are titled `react` */
    const target = extByLabel.get(edge.to.replace(/^(ext|pkg):/, ""));
    if (target) externalEdges.push({ from, to: target });
  }
  /* at most one "uses" edge per file–package pair, and the heaviest few, so the picture stays quiet */
  const pairSeen = new Set<string>();
  for (const { from, to } of externalEdges) {
    const key = `${from.id}>${to.id}`;
    if (pairSeen.has(key)) continue;
    pairSeen.add(key);
    edges.push({ from: from.id, to: to.id, label: "uses", kind: "uses" });
  }

  /* A hairball is not a diagram. Every import is a fact, but the picture is an argument, so it
     keeps the links that carry the argument: what the entry points hand out, what the heavily
     imported files receive, and what leaves the codebase. The rest is reported by the count in the
     sentence, not drawn — 34 boxes with 119 arrows is a wall, not a picture. */
  const hubWeight = (path: string) => hubs.get(path) ?? 0;
  const rankOf = (edge: DiagramEdge) => {
    const fromPath = byPath.get(edge.from)?.file ?? "";
    const toPath = byPath.get(edge.to)?.file ?? "";
    return (entries.includes(fromPath) ? 100 : 0) + Math.min(60, hubWeight(toPath) * 5) + Math.min(20, hubWeight(fromPath) * 2) + (edge.label === "uses" ? 3 : 0);
  };
  const budget = Math.max(24, Math.min(72, Math.round(fileSlots * 1.7)));
  const considered = edges.length;
  /* the outside world is part of the story (the reference diagrams all have an external edge), so
     the packages get their links before the budget is spent on internal ones */
  const externalId = new Set(nodes.filter((node) => node.external).map((node) => node.id));
  const reserved: DiagramEdge[] = [];
  const seenPackage = new Set<string>();
  for (const edge of [...edges].sort((a, b) => rankOf(b) - rankOf(a))) {
    if (edge.label !== "uses" || !externalId.has(edge.to) || seenPackage.has(edge.to)) continue;
    seenPackage.add(edge.to);
    reserved.push(edge);
    if (reserved.length >= Math.min(4, maxPackages)) break;
  }
  const rankedEdges = [...edges]
    .filter((edge) => !reserved.includes(edge))
    .sort((a, b) => rankOf(b) - rankOf(a) || a.from.localeCompare(b.from))
    .slice(0, Math.max(0, budget - reserved.length));
  const keptEdges = [...reserved, ...rankedEdges];
  const keptIds = new Set(keptEdges.flatMap((edge) => [edge.from, edge.to]));
  /* a box nothing points at and that points at nothing is a list item: it leaves the picture,
     unless it is an entry point (the story starts there) */
  const alive = nodes.filter((node) => keptIds.has(node.id) || Boolean(node.file && entries.includes(node.file)));
  const aliveIds = new Set(alive.map((node) => node.id));
  const drawnEdges = keptEdges.filter((edge) => aliveIds.has(edge.from) && aliveIds.has(edge.to)).sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));

  const groups = LAYERS.map((layer) => ({
    layer: layer.id,
    title: layer.title,
    tone: layer.tone,
    nodes: alive.filter((node) => node.layer === layer.id),
  })).filter((group) => group.nodes.length > 0);

  /* a symbol nobody could see is not drawn; but its existence is reported, so the page can say
     "34 of 190 files are in the picture" instead of implying it drew everything */
  void symbols;

  return {
    title: `${graph.owner}/${graph.name}`,
    repo: `${graph.owner}/${graph.name}`,
    branch: graph.branch,
    groups,
    edges: drawnEdges,
    stats: {
      nodes: alive.length,
      edges: drawnEdges.length,
      groups: groups.length,
      files: graph.stats.files,
      entries: entries.filter((path) => byPath.has(path)).length,
      links: considered,
    },
  };
}

/* ── Mermaid ─────────────────────────────────────────────────────────────── */

const quote = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export function toMermaid(model: DiagramModel, options: { direction?: "TD" | "LR" } = {}): string {
  const lines: string[] = [];
  const from = model.origin === "site" ? "the site's own pages, one by one" : "the repository's own imports";
  lines.push("%% " + model.title + (model.repo ? ` — drawn by Zin from ${from}` : " — drawn by Zin"));
  lines.push(`flowchart ${options.direction ?? "TD"}`);
  lines.push("");
  for (const group of model.groups) {
    const gid = `group_${group.layer}`;
    lines.push(`subgraph ${gid}[${quote(group.title)}]`);
    for (const node of group.nodes) {
      lines.push(node.external ? `  ${node.id}((${quote(node.title + "<br/>" + node.role)}))` : `  ${node.id}[${quote(nodeLabel(node))}]`);
    }
    lines.push("end");
  }
  lines.push("");
  for (const edge of model.edges) lines.push(`${edge.from} -->|${quote(edge.label)}| ${edge.to}`);
  const clicked = model.groups.flatMap((group) => group.nodes).filter((node) => node.href);
  if (clicked.length) {
    lines.push("");
    for (const node of clicked) lines.push(`click ${node.id} ${quote(node.href!)}`);
  }
  lines.push("");
  /* only the tones this picture actually uses: a style declared and never used is dead weight,
     and our own linter says so */
  const usedTones = new Set(model.groups.map((group) => group.tone));
  for (const [name, tone] of Object.entries(TONES)) {
    if (!usedTones.has(name as Tone)) continue;
    lines.push(`classDef tone${name[0]!.toUpperCase()}${name.slice(1)} fill:${tone.fill},stroke:${tone.stroke},stroke-width:1.5px,color:${tone.text}`);
  }
  for (const group of model.groups) {
    const name = `tone${group.tone[0]!.toUpperCase()}${group.tone.slice(1)}`;
    lines.push(`class ${group.nodes.map((node) => node.id).join(",")} ${name}`);
  }
  return lines.join("\n") + "\n";
}

/* ── draw.io (diagrams.net) ──────────────────────────────────────────────── */

const xmlEscape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * A real `.drawio` file: an `<mxfile>` around an `<mxGraphModel>` around an `<mxCell id="0"/>` root.
 * Layers become labelled containers, nodes become rounded rectangles, edges become undirected
 * arrows with the label above them. Numbers are computed here, so the file opens laid out instead
 * of as a pile in the top-left corner.
 */
export function toDrawio(model: DiagramModel): string {
  const cell = (id: string, value: string, style: string, x: number, y: number, w: number, h: number, parent = "1", link = "") =>
    `<mxCell id="${xmlEscape(id)}" value="${xmlEscape(value)}" style="${xmlEscape(style)}" vertex="1" parent="${parent}"${link ? ` link="${xmlEscape(link)}"` : ""}>` +
    `<mxGeometry x="${Math.round(x)}" y="${Math.round(y)}" width="${w}" height="${h}" as="geometry"/></mxCell>`;

  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  const NODE_W = 190;
  const NODE_H = 54;
  const GAP_X = 26;
  const GAP_Y = 34;
  const BAND_PAD = 26;
  let y = 20;

  for (const group of model.groups) {
    const tone = TONES[group.tone];
    const columns = Math.min(4, Math.max(1, group.nodes.length));
    const rows = Math.ceil(group.nodes.length / columns);
    const bandW = columns * NODE_W + (columns - 1) * GAP_X + BAND_PAD * 2;
    const bandH = rows * NODE_H + (rows - 1) * GAP_Y + BAND_PAD * 2 + 18;
    const bandId = `band_${group.layer}`;
    cells.push(cell(bandId, group.title, `rounded=0;html=1;dashed=1;fillColor=${tone.fill};strokeColor=${tone.stroke};verticalAlign=top;align=left;spacingLeft=12;spacingTop=6;fontStyle=1;fontColor=${tone.text};`, 40, y, bandW, bandH));
    group.nodes.forEach((node, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const isExternal = node.external;
      const style = isExternal
        ? `ellipse;whiteSpace=wrap;html=1;fillColor=${tone.fill};strokeColor=${tone.stroke};fontColor=${tone.text};`
        : `rounded=1;arcSize=14;whiteSpace=wrap;html=1;fillColor=${tone.fill};strokeColor=${tone.stroke};fontColor=${tone.text};strokeWidth=1.5;`;
      /* diagrams.net renders <br> inside an html=1 label; a bare \n would be lost */
      const label = isExternal ? node.title : `${node.title}<br>${node.role}${node.file ? `<br>[${node.file}]` : ""}`;
      cells.push(
        cell(node.id, label, style, 40 + BAND_PAD + column * (NODE_W + GAP_X), y + BAND_PAD + 18 + row * (NODE_H + GAP_Y), NODE_W, isExternal ? NODE_H - 6 : NODE_H, bandId, node.href ?? ""),
      );
    });
    y += bandH + 26;
  }

  for (const edge of model.edges) {
    const id = `edge_${snake(edge.from)}_${snake(edge.to)}`.slice(0, 60);
    cells.push(
      `<mxCell id="${xmlEscape(id)}" value="${xmlEscape(edge.label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;endArrow=block;strokeColor=#334155;fontColor=#334155;fontSize=10;" edge="1" parent="1" source="${xmlEscape(edge.from)}" target="${xmlEscape(edge.to)}">` +
        `<mxGeometry relative="1" as="geometry"/></mxCell>`,
    );
  }

  const width = 1200;
  const height = Math.max(400, y + 40);
  return `<mxfile host="zin" agent="Zin diagram"><diagram id="zin-1" name="${xmlEscape(model.title)}"><mxGraphModel dx="${width}" dy="${height}" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${width}" pageHeight="${height}" math="0" shadow="0"><root>${cells.join("")}</root></mxGraphModel></diagram></mxfile>`;
}

/* ── the linter ──────────────────────────────────────────────────────────── */

export type Finding = { level: "error" | "warn"; rule: string; message: string; line?: number };

const RESERVED = new Set(["end", "subgraph", "flowchart", "graph", "class", "classDef", "click", "style", "linkStyle", "direction"]);

/**
 * Checks a Mermaid flowchart the way a compiler would, on the rules that actually break rendering
 * and the design rules that make a diagram worth looking at. Deliberately conservative: it reports
 * what it can prove from the text.
 */
export function lintMermaid(text: string): Finding[] {
  const findings: Finding[] = [];
  const lines = text.split("\n");
  const declared = new Set<string>();
  const styled = new Set<string>();
  const clicked = new Set<string>();
  const classNames = new Set<string>();
  const groupMembers = new Map<string, number>();
  let depth = 0;
  let openGroup = "";
  let openLine = 0;
  let hasHeader = false;

  if (!/^\s*(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/m.test(text)) {
    findings.push({ level: "error", rule: "header", message: "A flowchart starts with `flowchart TD` (or LR/RL/TB/…)." });
  } else {
    hasHeader = true;
  }

  lines.forEach((raw, index) => {
    const line = raw.trim();
    const number = index + 1;
    if (!line || line.startsWith("%%")) return;

    if (/^subgraph\b/.test(line)) {
      depth += 1;
      if (depth > 1) findings.push({ level: "error", rule: "nested", message: "Subgraphs are not nested here: one layer per subgraph keeps it readable.", line: number });
      const match = line.match(/^subgraph\s+([A-Za-z0-9_]+)/);
      if (!match) findings.push({ level: "error", rule: "subgraph-id", message: "A subgraph needs an id: `subgraph group_core[Core]`.", line: number });
      else {
        openGroup = match[1]!;
        openLine = number;
        groupMembers.set(openGroup, 0);
      }
      return;
    }
    if (line === "end") {
      if (depth === 0) findings.push({ level: "error", rule: "end", message: "`end` without an open subgraph.", line: number });
      depth = Math.max(0, depth - 1);
      return;
    }

    /* Node declarations — standalone (`a["App"]`) or inline in an edge (`a["App"] -->|"imports"| b`).
       Half the Mermaid in the world declares its boxes on the arrow line, so a linter that only
       looks at the start of the line calls a perfectly good diagram broken. */
    let sawDeclaration = false;
    /* these lines carry their own grammar: their brackets are not node shapes */
    const isDirective = /^(classDef|class|click|style|linkStyle|direction)\b/.test(line);
    /* labels are prose, not shapes: a file path inside `id["…[src/app.py]"]` is not a node.
       So the scan runs on the line with its quoted labels taken out. */
    const scan = isDirective ? "" : line.replace(/"[^"]*"/g, '""');
    const shapes = [...scan.matchAll(/([A-Za-z0-9_]+)\s*(\[\(|\(\(|\[\[|\[|\{\{|\(|<)/g)];
    for (const match of shapes) {
      const id = match[1]!;
      if (/^(subgraph|end|class|classDef|click|style|linkStyle|direction|flowchart|graph)$/.test(id)) continue;
      if (RESERVED.has(id)) findings.push({ level: "error", rule: "reserved-id", message: `“${id}” is a keyword, not a node id.`, line: number });
      if (declared.has(id)) findings.push({ level: "error", rule: "duplicate-node", message: `“${id}” is declared twice.`, line: number });
      declared.add(id);
      if (openGroup) groupMembers.set(openGroup, (groupMembers.get(openGroup) ?? 0) + 1);
      sawDeclaration = true;
    }
    const isEdgeLine = /-->|==>|-\.->|--x|--o/.test(line);
    if (sawDeclaration && !isEdgeLine) {
      if (!/^\s*[A-Za-z0-9_]+\(\(.*\)\)\s*$/.test(line) && !/["]/.test(line) && /[()<>[\]{}|;:]/.test(line.split(/[\[\(\{]/).slice(1).join(""))) {
        findings.push({ level: "warn", rule: "quote-labels", message: "Labels with punctuation should be quoted: `id[\"Label\"]`.", line: number });
      }
      return;
    }

    if (/^classDef\s+/.test(line)) {
      const match = line.match(/^classDef\s+([A-Za-z0-9_]+)\s+/);
      if (match) classNames.add(match[1]!);
      return;
    }
    if (/^class\s+/.test(line)) {
      const match = line.match(/^class\s+([A-Za-z0-9_,\s]+?)\s+([A-Za-z0-9_]+)\s*$/);
      if (!match) {
        findings.push({ level: "error", rule: "class-syntax", message: "Use `class id1,id2 toneName`.", line: number });
        return;
      }
      for (const id of match[1]!.split(",").map((entry) => entry.trim()).filter(Boolean)) styled.add(id);
      if (!classNames.has(match[2]!)) findings.push({ level: "error", rule: "unknown-class", message: `Style “${match[2]}” is used but never defined with classDef.`, line: number });
      return;
    }
    if (/^click\s+/.test(line)) {
      const match = line.match(/^click\s+([A-Za-z0-9_]+)\s+(\S.*)$/);
      if (match) {
        clicked.add(match[1]!);
        /* a click is code the reader runs: only http(s) URLs and page paths are accepted, so a
           pasted diagram cannot smuggle `javascript:` into someone's page. */
        const target = match[2]!.trim().replace(/^"(.*)"$/, "$1");
        if (!/^(https?:\/\/|\/|\.\/|\.\.\/|#)/i.test(target)) {
          findings.push({ level: "error", rule: "click-scheme", message: `A click may only point at an http(s) URL or a page path — “${target.slice(0, 32)}” does not.`, line: number });
        }
      }
      return;
    }
    if (/^(linkStyle|style|direction)\b/.test(line)) return;
    if (/^(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/.test(line)) return;

    /* an edge: a -->|"verb"| b, or a --> b — with any inline `id["label"]` reduced to `id` */
    const bare = line.replace(/([A-Za-z0-9_]+)\s*(\(\(.*?\)\)|\[\(.*?\)\]|\[.*?\]|\(.*?\)|\{\{.*?\}\})/g, "$1");
    const edge = bare.match(/^([A-Za-z0-9_]+)\s*(-{2,3}>|===>|-\.->|--x|--o)\s*(\|[^|]*\|)?\s*([A-Za-z0-9_]+)/);
    if (edge) {
      const [, from, , label, to] = edge;
      if (!label) findings.push({ level: "warn", rule: "edge-verb", message: `“${from} → ${to}” says nothing: give the edge a verb.`, line: number });
      for (const id of [from!, to!]) {
        if (!declared.has(id)) findings.push({ level: "error", rule: "undeclared", message: `“${id}” is used in an edge but never declared as a node.`, line: number });
      }
      return;
    }
    findings.push({ level: "warn", rule: "unknown-line", message: `This line is not a node, edge, subgraph, class or click: “${line.slice(0, 40)}”.`, line: number });
  });

  if (depth !== 0) findings.push({ level: "error", rule: "end", message: `${depth} subgraph(s) are never closed with \`end\`.`, line: openLine || undefined });
  for (const [id, count] of groupMembers) {
    if (count === 0) findings.push({ level: "error", rule: "empty-subgraph", message: `Subgraph “${id}” holds no nodes.` });
  }
  for (const id of clicked) {
    if (!declared.has(id)) findings.push({ level: "error", rule: "click-unknown", message: `A click points at “${id}”, which is not a node.` });
  }
  for (const id of styled) {
    if (!declared.has(id)) findings.push({ level: "error", rule: "class-unknown-node", message: `A class names “${id}”, which is not a node.` });
  }
  /* a colour nobody uses is a colour that should not be in the file */
  const usedStyles = new Set<string>();
  for (const line of text.split("\n")) {
    const match = line.trim().match(/^class\s+[A-Za-z0-9_,\s]+?\s+([A-Za-z0-9_]+)\s*$/);
    if (match) usedStyles.add(match[1]!);
  }
  for (const name of classNames) {
    if (!usedStyles.has(name)) findings.push({ level: "warn", rule: "unused-class", message: `Style “${name}” is defined but never used.` });
  }
  if (!declared.size && hasHeader) findings.push({ level: "warn", rule: "empty", message: "The flowchart has no nodes." });
  if (declared.size > 60) findings.push({ level: "warn", rule: "size", message: `${declared.size} nodes is more than a person can read at once (60 is the ceiling).` });
  if (/[“”‘’]/.test(text)) findings.push({ level: "warn", rule: "smart-quotes", message: "Smart quotes render literally inside Mermaid labels — use plain \" or nothing." });
  return findings;
}

/** The design rules, on the model (the things a diagram should be, not just do). */
export function designRules(model: DiagramModel): Finding[] {
  const out: Finding[] = [];
  const nodes = model.groups.flatMap((group) => group.nodes);
  if (nodes.length > 45) out.push({ level: "warn", rule: "focus", message: `${nodes.length} boxes: a diagram is one idea, not an inventory. Keep under 45.` });
  if (model.groups.length > 7) out.push({ level: "warn", rule: "layers", message: `${model.groups.length} layers — seven is the ceiling (the tone set is seven).` });
  if (model.groups.length === 1) out.push({ level: "warn", rule: "layers", message: "Everything is in one layer: say what the second layer would be, or the grouping is decoration." });
  const lonely = nodes.filter((node) => !model.edges.some((edge) => edge.from === node.id || edge.to === node.id));
  if (lonely.length > Math.max(1, Math.floor(nodes.length / 3))) {
    out.push({ level: "warn", rule: "edges", message: `${lonely.length} of ${nodes.length} boxes have no edge — they are listed, not drawn.` });
  }
  for (const node of nodes) {
    if (node.title.length > 32) out.push({ level: "warn", rule: "label", message: `“${node.title.slice(0, 28)}…” is a sentence, not a label.` });
  }
  const unlabelled = model.edges.filter((edge) => !edge.label.trim());
  if (unlabelled.length) out.push({ level: "warn", rule: "edge-verb", message: `${unlabelled.length} edges have no verb.` });
  if (!nodes.some((node) => node.external) && model.edges.length > 0) {
    out.push({ level: "warn", rule: "outside", message: "Nothing outside the codebase is drawn — the picture stops at the door." });
  }
  return out;
}

/** One line the page can print above the picture: what was drawn, and out of what. */
export function diagramSentence(model: DiagramModel): string {
  const shown = model.stats.nodes;
  const files = model.stats.files;
  const share = files > 0 ? Math.round((shown / files) * 100) : 0;
  const entries = model.stats.entries ?? 0;
  const links = model.stats.links ?? model.stats.edges;
  const why = entries ? `the ${entries} entry point${entries > 1 ? "s" : ""} and what everything else imports` : "what everything else imports";
  const arrows = links > model.stats.edges ? `the strongest ${model.stats.edges} of ${links} links` : `${links} links`;
  return `${model.stats.groups} layers, ${shown} boxes, ${arrows}${files ? ` — ${shown} of ${files} files (${share}%), chosen by ${why}` : ""}.`;
}
