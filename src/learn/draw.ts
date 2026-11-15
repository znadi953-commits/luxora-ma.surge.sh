/* The drawing — pure, so the page can render it without pulling the model router into the browser.
 *
 * The look: a process-flow sheet, not a dump of boxes. Each column is a dashed container with its
 * own colour, the nodes are rounded cards with a soft shadow, and every dependency is a thin curve
 * with a small round badge where it lands on the next card — the shape people already know from a
 * good diagram, drawn here from Zin's own data.
 */

export type MapNode = { id: string; label: string; note: string; group: number };
export type MapEdge = { from: string; to: string; label?: string };
export type LearningMap = {
  title: string;
  summary: string;
  /** the names of the columns, index = group */
  groups: string[];
  nodes: MapNode[];
  /** [from, to] or [from, to, label] using node ids */
  edges: [string, string] | (string | undefined)[][];
};

type Palette = { bg: string; ink: string; sub: string; card: string; stroke: string; groups: string[]; shadow: string; badge: string; badgeInk: string };

const DARK: Palette = {
  bg: "#22243a",
  ink: "#ffffff",
  sub: "#c9c6e4",
  card: "#ffffff",
  stroke: "#4a4d70",
  groups: ["#a98bf5", "#4fd6e0", "#5ee7a8", "#f5b061"],
  shadow: "rgba(0,0,0,0.35)",
  badge: "#ffffff",
  badgeInk: "#22243a",
};

const LIGHT: Palette = {
  bg: "#f7f4ec",
  ink: "#1b1813",
  sub: "#6b6355",
  card: "#ffffff",
  stroke: "#cdc6b6",
  groups: ["#8f6fe0", "#2fa8b5", "#2f9e6b", "#c98a3c"],
  shadow: "rgba(31,27,19,0.14)",
  badge: "#ffffff",
  badgeInk: "#1b1813",
};

/** two lines that fit the card, with an ellipsis instead of an overflow */
function wrap(value: string, maxChars: number, lines: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = "";
  for (const word of words) {
    if ((`${current} ${word}`).trim().length <= maxChars) {
      current = (`${current} ${word}`).trim();
      continue;
    }
    if (current) out.push(current);
    current = word;
    if (out.length === lines) break;
  }
  if (current && out.length < lines) out.push(current);
  const used = out.join(" ").length;
  const shown = out.slice(0, lines);
  if (shown.length && used < value.length) {
    const lastIndex = shown.length - 1;
    shown[lastIndex] = trim(`${shown[lastIndex]}…`, maxChars);
  }
  return shown;
}

function trim(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The drawing: same function feeds the page, the .svg file and the handout. */
export function mapSvg(map: LearningMap, options: { width?: number; dark?: boolean } = {}): string {
  const p = options.dark === false ? LIGHT : DARK;
  const width = options.width ?? 960;
  const pad = 34;
  const colGap = 20;
  const nodeHeight = 64;
  const nodeGap = 46; // room for the connector badge between two cards in the same column
  const boxPad = 14;
  const groupHead = 30;
  const titleBlock = map.summary ? 74 : 52;

  const byGroup: MapNode[][] = [[], [], [], []];
  for (const node of map.nodes) byGroup[Math.max(0, Math.min(3, node.group))].push(node);
  /* an empty stage is not drawn as an empty box: the columns that have something fill the sheet */
  const active = byGroup.map((nodes, index) => ({ nodes, index })).filter((group) => group.nodes.length > 0);
  const columns = Math.max(1, active.length);
  const colWidth = (width - pad * 2 - colGap * (columns - 1)) / columns;
  const tallest = Math.max(...active.map((group) => group.nodes.length), 1);
  const groupHeight = groupHead + boxPad * 2 + tallest * nodeHeight + (tallest - 1) * nodeGap;
  const height = pad + titleBlock + groupHeight + pad;

  const edges: MapEdge[] = normalizeEdges(map.edges);
  const placed = new Map<string, { x: number; y: number; w: number; h: number; color: string }>();

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif" role="img">`);
  out.push(`<defs>
    <filter id="zn-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="${p.shadow}"/></filter>
    <marker id="zn-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="${p.stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>
  </defs>`);
  out.push(`<rect width="${width}" height="${height}" fill="${p.bg}"/>`);

  /* the sheet's head: what this is, in one line */
  out.push(`<text x="${pad}" y="${pad + 22}" font-size="21" font-weight="800" fill="${p.ink}" letter-spacing="-0.2">${escape(trim(map.title, 60))}</text>`);
  if (map.summary) out.push(`<text x="${pad}" y="${pad + 44}" font-size="11.5" fill="${p.sub}">${escape(trim(map.summary, 120))}</text>`);

  const startY = pad + titleBlock;

  /* the columns: a dashed container per stage, coloured */
  active.forEach(({ nodes, index: group }, position) => {
    const x = pad + position * (colWidth + colGap);
    const color = p.groups[group % p.groups.length];
    out.push(`<rect x="${x}" y="${startY}" width="${colWidth}" height="${groupHeight}" rx="16" fill="${color}" fill-opacity="0.09" stroke="${color}" stroke-opacity="0.75" stroke-width="1.3" stroke-dasharray="5 5"/>`);
    const stageChars = Math.max(8, Math.floor((colWidth - 24) / 8.3));
    out.push(`<text x="${x + 14}" y="${startY + groupHead - 10}" font-size="10.5" font-weight="800" letter-spacing="1.1" fill="${color}">${escape(trim((map.groups[group] ?? `Stage ${group + 1}`).toUpperCase(), stageChars))}</text>`);

    nodes.forEach((node, row) => {
      const nx = x + boxPad;
      const ny = startY + groupHead + row * (nodeHeight + nodeGap);
      const nw = colWidth - boxPad * 2;
      placed.set(node.id, { x: nx, y: ny, w: nw, h: nodeHeight, color });
      out.push(`<rect x="${nx}" y="${ny}" width="${nw}" height="${nodeHeight}" rx="13" fill="${color}" filter="url(#zn-shadow)"/>`);
      const perLine = Math.min(46, Math.max(16, Math.floor((nw - 26) / 4.75)));
      const perTitle = Math.min(26, Math.max(12, Math.floor((nw - 30) / 7.6)));
      out.push(`<text x="${nx + 13}" y="${ny + 25}" font-size="13" font-weight="700" fill="#12131f">${escape(trim(node.label, perTitle))}</text>`);
      if (node.note) {
        const lines = wrap(node.note, perLine, 2);
        lines.forEach((line, index) => {
          out.push(`<text x="${nx + 13}" y="${ny + 42 + index * 12}" font-size="9.6" fill="#12131f" fill-opacity="0.8">${escape(line)}</text>`);
        });
      }
    });
  });

  /* the dependencies: a thin curve, a round badge where it meets the card, the words if we have them */
  for (const edge of edges) {
    const a = placed.get(edge.from);
    const b = placed.get(edge.to);
    if (!a || !b) continue;
    const forward = b.x > a.x;
    let d = "";
    let badgeX = 0;
    let badgeY = 0;
    let labelX = 0;
    let labelY = 0;
    let endX = 0;
    let endY = 0;

    if (forward) {
      const sx = a.x + a.w;
      const sy = a.y + a.h / 2;
      const ex = b.x - 9;
      const ey = b.y + b.h / 2;
      const midX = (sx + ex) / 2;
      d = `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ey}, ${ex} ${ey}`;
      badgeX = midX;
      badgeY = (sy + ey) / 2;
      labelX = midX;
      labelY = badgeY - 16;
      endX = ex;
      endY = ey;
    } else {
      const sx = a.x + a.w / 2;
      const sy = a.y + a.h;
      const ex = b.x + b.w / 2;
      const ey = b.y - 9;
      const midY = (sy + ey) / 2;
      d = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;
      badgeX = sx;
      badgeY = midY;
      labelX = sx + 12;
      labelY = midY + 3;
      endX = ex;
      endY = ey;
    }

    out.push(`<path d="${d}" fill="none" stroke="${p.stroke}" stroke-width="1.5" stroke-linecap="round" marker-end="url(#zn-arrow)" opacity="0.95"/>`);
    const badgeColor = placed.get(edge.to)?.color ?? p.groups[0];
    out.push(`<circle cx="${badgeX}" cy="${badgeY}" r="9" fill="${p.badge}" stroke="${badgeColor}" stroke-width="1.5"/>`);
    out.push(`<path d="M ${badgeX - 3} ${badgeY - 1.6} L ${badgeX} ${badgeY + 1.8} L ${badgeX + 3} ${badgeY - 1.6}" fill="none" stroke="${p.badgeInk}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (edge.label) {
      out.push(`<text x="${labelX}" y="${labelY}" font-size="8.6" font-weight="700" letter-spacing="0.6" text-anchor="${forward ? "middle" : "start"}" fill="${p.sub}">${escape(edge.label.toUpperCase().slice(0, 18))}</text>`);
    }
    void endX;
    void endY;
  }

  out.push("</svg>");
  return out.join("");
}

function normalizeEdges(raw: LearningMap["edges"]): MapEdge[] {
  const edges: MapEdge[] = [];
  if (!Array.isArray(raw)) return edges;
  for (const item of raw as unknown[]) {
    if (Array.isArray(item) && item.length >= 2) {
      const from = String(item[0] ?? "").toLowerCase();
      const to = String(item[1] ?? "").toLowerCase();
      const label = typeof item[2] === "string" ? item[2] : undefined;
      if (from && to && from !== to) edges.push({ from, to, label });
    } else if (item && typeof item === "object") {
      const one = item as Record<string, unknown>;
      const from = String(one.from ?? one.source ?? one.a ?? "").toLowerCase();
      const to = String(one.to ?? one.target ?? one.b ?? "").toLowerCase();
      const label = typeof one.label === "string" ? one.label : undefined;
      if (from && to && from !== to) edges.push({ from, to, label });
    }
  }
  return edges;
}
