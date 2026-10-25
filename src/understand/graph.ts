import { fetchRepo, parseRepo, type RepoFile } from "./fetch";
import { parseFile } from "./parse";

/* A repository turned into something you can look at.

   The pipeline is the one Understand-Anything describes — read every file, note
   what it imports and what it exports, then hand back a graph a person can walk
   — written from scratch for this app, on top of the tarball reader in fetch.ts.
   What comes out: nodes (files, packages, the biggest symbols), edges (imports,
   dependencies), and the handful of numbers that actually tell you where a
   codebase hurts: the god files, the orphans, the cycles, the weight of the tree. */

export type GraphNode = {
  id: string;
  label: string;
  kind: "file" | "package" | "symbol";
  lang?: string;
  loc?: number;
  symbols?: number;
  folder: string;
  /** most important first — the UI keeps the first N */
  weight: number;
};

export type GraphEdge = { from: string; to: string; kind: "import" | "uses" | "defines" };

export type RepoGraph = {
  repo: string;
  owner: string;
  name: string;
  branch: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: {
    files: number;
    folders: number;
    lines: number;
    symbols: number;
    edges: number;
    packages: number;
    languages: { lang: string; files: number }[];
  };
  hotspots: { path: string; loc: number; symbols: number; importedBy: number; imports: number }[];
  orphans: string[];
  hubs: { path: string; importedBy: number }[];
  packages: { name: string; uses: number }[];
  cycles: string[][];
  entryPoints: string[];
  folders: { path: string; files: number; lines: number }[];
  readingOrder: string[];
};

const MAX_NODES = 190;

function folderOf(path: string): string {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
}

function detectEntries(files: RepoFile[]): string[] {
  const wanted = [
    /^(src\/)?(app\/)?(page|layout|main|index|app|server|cli|__main__)\.(tsx?|jsx?|py)$/i,
    /^(src\/)?(index|main)\.(rs|go)$/i,
    /^cmd\/[^/]+\/main\.go$/i,
    /^bin\//i,
    /^src\/(index|main|app)\.(tsx?|jsx?)$/i,
    /^packages\/[^/]+\/src\/index\.tsx?$/i,
  ];
  const found = files.filter((file) => wanted.some((pattern) => pattern.test(file.path))).map((file) => file.path);
  /* the shallowest ones first: they are the ones a person should open */
  return [...new Set(found)].sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b)).slice(0, 8);
}

/** Depth-first cycle hunt, bounded — enough to name the tangle, not to be a compiler. */
function findCycles(edges: GraphEdge[], limit = 6): string[][] {
  const out = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.kind !== "import") continue;
    out.set(edge.from, [...(out.get(edge.from) ?? []), edge.to]);
  }
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const walk = (node: string, path: string[], onPath: Set<string>) => {
    if (cycles.length >= limit) return;
    for (const next of out.get(node) ?? []) {
      if (onPath.has(next)) {
        const start = path.indexOf(next);
        const cycle = path.slice(start >= 0 ? start : 0).concat(next);
        const key = [...cycle].sort().join(">");
        if (!seen.has(key) && cycle.length < 12) {
          seen.add(key);
          cycles.push(cycle);
        }
        continue;
      }
      if (path.length > 10) continue;
      walk(next, [...path, next], new Set([...onPath, next]));
    }
  };
  for (const node of out.keys()) {
    if (cycles.length >= limit) break;
    walk(node, [node], new Set([node]));
  }
  return cycles;
}

export async function buildGraph(input: string): Promise<RepoGraph> {
  const target = parseRepo(input);
  if (!target) throw new Error("Give a GitHub address like github.com/owner/repo, or owner/repo.");
  const { files, branch } = await fetchRepo(target);
  const known = new Set(files.map((file) => file.path));
  const parsed = files.map((file) => parseFile(file, known));

  const importedBy = new Map<string, number>();
  for (const file of parsed) for (const target of file.imports) importedBy.set(target, (importedBy.get(target) ?? 0) + 1);

  const packages = new Map<string, number>();
  for (const file of parsed) for (const name of file.packages) packages.set(name, (packages.get(name) ?? 0) + 1);

  const edges: GraphEdge[] = [];
  for (const file of parsed) for (const to of file.imports) edges.push({ from: file.path, to, kind: "import" });

  const byFolder = new Map<string, { files: number; lines: number }>();
  for (const file of parsed) {
    const key = folderOf(file.path);
    const entry = byFolder.get(key) ?? { files: 0, lines: 0 };
    entry.files += 1;
    entry.lines += file.loc;
    byFolder.set(key, entry);
  }

  const folders = [...byFolder.entries()]
    .map(([path, value]) => ({ path, ...value }))
    .sort((a, b) => b.lines - a.lines)
    .slice(0, 14);

  const languages = Object.entries(
    parsed.reduce<Record<string, number>>((all, file) => ({ ...all, [file.lang]: (all[file.lang] ?? 0) + 1 }), {}),
  )
    .map(([lang, count]) => ({ lang, files: count }))
    .sort((a, b) => b.files - a.files);

  const hotspots = parsed
    .map((file) => ({
      path: file.path,
      loc: file.loc,
      symbols: file.symbols.length,
      importedBy: importedBy.get(file.path) ?? 0,
      imports: file.imports.length,
    }))
    .sort((a, b) => b.importedBy * 40 + b.symbols * 6 + b.loc - (a.importedBy * 40 + a.symbols * 6 + a.loc))
    .slice(0, 10);

  const orphans = parsed
    .filter((file) => !(importedBy.get(file.path) ?? 0) && file.imports.length === 0)
    .slice(0, 12)
    .map((file) => file.path);

  const hubs = [...importedBy.entries()]
    .map(([path, count]) => ({ path, importedBy: count }))
    .sort((a, b) => b.importedBy - a.importedBy)
    .slice(0, 8);

  /* Which files deserve to be on the canvas: the ones with the most traffic,
     the entry points, and the biggest symbols. The rest stay in the lists. */
  const entryPoints = detectEntries(files);
  const weightOf = (path: string) => {
    const file = parsed.find((one) => one.path === path);
    return (importedBy.get(path) ?? 0) * 12 + (file?.symbols.length ?? 0) * 2 + Math.min(file?.loc ?? 0, 900) / 12 + (entryPoints.includes(path) ? 30 : 0);
  };
  const canvasFiles = [...parsed]
    .map((file) => ({ path: file.path, weight: weightOf(file.path) }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_NODES - 30)
    .map((entry) => entry.path);
  const onCanvas = new Set(canvasFiles);

  const nodes: GraphNode[] = [];
  for (const path of canvasFiles) {
    const file = parsed.find((one) => one.path === path);
    nodes.push({
      id: path,
      label: path.split("/").pop() ?? path,
      kind: "file",
      lang: file?.lang,
      loc: file?.loc,
      symbols: file?.symbols.length ?? 0,
      folder: folderOf(path),
      weight: weightOf(path),
    });
  }
  for (const [name, uses] of [...packages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) {
    nodes.push({ id: `pkg:${name}`, label: name, kind: "package", weight: uses * 6, folder: "packages" });
    for (const file of parsed) if (file.packages.includes(name) && onCanvas.has(file.path)) edges.push({ from: file.path, to: `pkg:${name}`, kind: "uses" });
  }

  const keptEdges = edges.filter((edge) => edge.kind !== "import" || (onCanvas.has(edge.from) && onCanvas.has(edge.to)));

  const stats = {
    files: parsed.length,
    folders: byFolder.size,
    lines: parsed.reduce((total, file) => total + file.loc, 0),
    symbols: parsed.reduce((total, file) => total + file.symbols.length, 0),
    edges: keptEdges.length,
    packages: packages.size,
    languages,
  };

  /* A reading order beats a funnel: entry points, then what they import, then
     the most depended-on files, then the rest by size. */
  const readingOrder: string[] = [];
  const push = (path: string) => {
    if (path && !readingOrder.includes(path) && readingOrder.length < 12) readingOrder.push(path);
  };
  for (const entry of entryPoints) push(entry);
  for (const entry of entryPoints) for (const target of parsed.find((file) => file.path === entry)?.imports ?? []) push(target);
  for (const hub of hubs) push(hub.path);
  for (const spot of hotspots) push(spot.path);

  return {
    repo: `${target.owner}/${target.repo}`,
    owner: target.owner,
    name: target.repo,
    branch,
    nodes,
    edges: keptEdges,
    stats,
    hotspots,
    orphans,
    hubs,
    packages: [...packages.entries()].map(([name, uses]) => ({ name, uses })).sort((a, b) => b.uses - a.uses).slice(0, 25),
    cycles: findCycles(edges),
    entryPoints,
    folders,
    readingOrder,
  };
}

/** The same map, written as prose for the agent to reason over. */
export function graphText(graph: RepoGraph): string {
  const lines = [
    `${graph.repo} (branch ${graph.branch}) — ${graph.stats.files} files, ${graph.stats.lines.toLocaleString("en-US")} lines, ${graph.stats.symbols} symbols, ${graph.stats.packages} packages`,
    `languages: ${graph.stats.languages.map((entry) => `${entry.lang} ${entry.files}`).join(", ")}`,
    `entry points: ${graph.entryPoints.join(", ") || "none found"}`,
    `biggest folders: ${graph.folders.slice(0, 6).map((folder) => `${folder.path} (${folder.files} files, ${folder.lines} lines)`).join(" · ")}`,
    `most depended on: ${graph.hubs.slice(0, 6).map((hub) => `${hub.path} ← ${hub.importedBy}`).join(" · ")}`,
    `heaviest files: ${graph.hotspots.slice(0, 6).map((spot) => `${spot.path} (${spot.loc} lines, ${spot.importedBy} importers)`).join(" · ")}`,
    `dependencies: ${graph.packages.slice(0, 12).map((entry) => `${entry.name}×${entry.uses}`).join(", ")}`,
    graph.cycles.length ? `circular imports: ${graph.cycles.slice(0, 3).map((cycle) => cycle.join(" → ")).join(" | ")}` : "circular imports: none found",
    graph.orphans.length ? `files nothing imports and that import nothing: ${graph.orphans.slice(0, 6).join(", ")}` : "",
    `read in this order: ${graph.readingOrder.join(" → ")}`,
  ];
  return lines.filter(Boolean).join("\n");
}
