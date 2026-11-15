/* The drawing, but yours to move.
 *
 * The map on the /learn page is an SVG — a picture. You can look at it, download it as a picture, and
 * that is where it stops: the box you disagree with cannot be dragged, the note you want to add has
 * nowhere to go.
 *
 * The Medium piece the owner sent is about exactly that gap, and about the trick that closes it: an
 * MCP server that takes a diagram the model wrote, compresses the XML, encodes it into a URL fragment,
 * and hands back a link. Click it and the same diagram opens in draw.io — every box editable, every
 * arrow re-pointable, exportable to PNG, PDF or Visio. No screenshot, no static image.
 *
 * The compression is the whole mechanism, so it is worth saying plainly:
 *
 *   1. draw.io documents are mxfile XML (mxGraphModel: cells, geometry, styles).
 *   2. `#R` in a draw.io URL means "deflate-raw this, then base64 it, and URL-encode the XML first".
 *   3. So the entire document travels in the link. Nothing is uploaded, nothing is stored, and
 *      whoever opens the link gets the map in their own editor.
 *
 * Two honest limits, both written into the code rather than discovered later:
 *   · a URL has a practical ceiling — notes are dropped from the document before the link is given up,
 *     and past that we hand back the .drawio file instead of a broken link;
 *   · the ids in the map are ours, so an edge that names a node we do not have is skipped, not guessed.
 */

import { deflateRawSync, inflateRawSync } from "node:zlib";

import type { LearningMap, MapNode } from "./draw";

const PAD = 40;
const COL_W = 250;
const COL_GAP = 40;
const CARD_W = 200;
const CARD_GAP = 26;
const LANE_HEADER = 30;
const TOP = 60;

/** XML text, escaped once. Arabic, quotes and ampersands all survive the round trip. */
export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    /* a newline inside a draw.io label is `&#10;` — the geometry uses it too */
    .replace(/\r?\n/g, "&#10;");
}

/** How tall a card has to be to hold its text without cutting it. draw.io measures nothing for us. */
function cardHeight(node: MapNode): number {
  const labelLines = Math.max(1, Math.ceil(node.label.length / 24));
  const noteLines = node.note ? Math.ceil(node.note.length / 28) : 0;
  return Math.max(52, 24 + labelLines * 16 + noteLines * 14);
}

/** Text as HTML — the first escaping, the one the person's text needs to be safe as markup. */
function htmlText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, " ");
}

/** HTML as an XML attribute — the second escaping, the one the document needs to stay well formed.
 *
 *  draw.io stores a rich label as HTML inside an attribute, so `value="&lt;b&gt;…&lt;/b&gt;"`. Two
 *  escaping passes look like a bug and are not: the first makes the label safe as markup, the second
 *  makes that markup safe as XML. Get either one wrong and the file will not open — which is exactly
 *  how this was caught, by parsing the output instead of trusting it.
 */
function attr(html: string): string {
  return html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The label as draw.io will show it: the title in bold, the note under it. */
function cardLabel(node: MapNode): string {
  const label = `<b>${htmlText(node.label)}</b>`;
  return node.note ? `${label}<br><font style="font-size:11px">${htmlText(node.note)}</font>` : label;
}

const LAYOUT = {
  box: "rounded=1;whiteSpace=wrap;html=1;arcSize=14;align=left;verticalAlign=top;spacingLeft=8;spacingTop=6;fillColor=#ffffff;strokeColor=#b9b3c9;shadow=1;fontSize=13;",
  lane: "swimlane;rounded=1;startSize=30;html=1;align=left;verticalAlign=top;spacingLeft=10;fontSize=13;fontStyle=1;collapsible=0;",
  edge: "edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;endArrow=block;endFill=1;strokeColor=#7c6fd0;strokeWidth=1.5;fontSize=10;labelBackgroundColor=#ffffff;",
};

/* one colour per column, the same family as the page's own drawing */
const LANE_FILL = ["#efeaff", "#e4f7fa", "#e7f8ee", "#fdf1e2"];
const LANE_STROKE = ["#8f6fe0", "#2fa8b5", "#2f9e6b", "#c98a3c"];

/**
 * The map as a draw.io document.
 *
 * One swimlane per column, the cards inside it, and every edge that names two cards we actually have.
 * `withNotes` is a parameter because the notes are the first thing to go when the document has to fit
 * in a URL.
 */
export function mapToDrawio(map: LearningMap, options: { withNotes?: boolean } = {}): string {
  const withNotes = options.withNotes ?? true;
  const groups = map.groups.length ? map.groups : ["Start", "Foundations", "Build", "Apply"];
  const laneCount = Math.max(1, Math.min(4, groups.length));
  const nodes = map.nodes.map((node) => ({ ...node, group: Math.max(0, Math.min(laneCount - 1, node.group)), note: withNotes ? node.note : "" }));

  const cells: string[] = [];
  cells.push(`<mxCell id="0"/>`);
  cells.push(`<mxCell id="1" parent="0"/>`);

  /* ── the columns ─────────────────────────────────────────────────────── */
  const perLane: Record<number, typeof nodes> = {};
  for (const node of nodes) (perLane[node.group] ??= []).push(node);

  let tallest = 0;
  for (let lane = 0; lane < laneCount; lane += 1) {
    const mine = perLane[lane] ?? [];
    const body = mine.reduce((sum, node) => sum + cardHeight(node) + CARD_GAP, 0);
    /* header + the 14px the first card starts at + the cards + a little air at the bottom */
    const height = Math.max(120, LANE_HEADER + 14 + body + 8);
    tallest = Math.max(tallest, height);
    const x = PAD + lane * (COL_W + COL_GAP);
    cells.push(
      `<mxCell id="lane${lane}" value="${xmlEscape(groups[lane] ?? `Column ${lane + 1}`)}" ` +
        `style="${LAYOUT.lane}fillColor=${LANE_FILL[lane % LANE_FILL.length]};strokeColor=${LANE_STROKE[lane % LANE_STROKE.length]};" ` +
        `vertex="1" parent="1"><mxGeometry x="${x}" y="${TOP}" width="${COL_W}" height="${height}" as="geometry"/></mxCell>`,
    );
  }
  /* ── the cards ───────────────────────────────────────────────────────── */
  let seq = 0;
  const placed = new Map<string, { id: string; x: number; y: number; w: number; h: number }>();
  for (let lane = 0; lane < laneCount; lane += 1) {
    let cursor = TOP + LANE_HEADER + 14;
    for (const node of perLane[lane] ?? []) {
      seq += 1;
      const id = `n${seq}`;
      const height = cardHeight(node);
      const x = PAD + lane * (COL_W + COL_GAP) + (COL_W - CARD_W) / 2;
      cells.push(
        `<mxCell id="${id}" value="${attr(cardLabel(node))}" style="${LAYOUT.box}" vertex="1" parent="lane${lane}">` +
          `<mxGeometry x="${Math.round(x - (PAD + lane * (COL_W + COL_GAP)))}" y="${cursor - TOP}" width="${CARD_W}" height="${height}" as="geometry"/></mxCell>`,
      );
      placed.set(node.id.toLowerCase(), { id, x, y: cursor, w: CARD_W, h: height });
      cursor += height + CARD_GAP;
    }
  }

  /* ── the arrows, only where both ends exist ──────────────────────────── */
  let edges = 0;
  for (const edge of map.edges) {
    const from = String(edge[0] ?? "").toLowerCase();
    const to = String(edge[1] ?? "").toLowerCase();
    const a = placed.get(from);
    const b = placed.get(to);
    /* an id we do not have is a fact about the model's answer, not something to invent */
    if (!a || !b || a.id === b.id) continue;
    edges += 1;
    const label = typeof edge[2] === "string" && edge[2] ? ` value="${xmlEscape(edge[2])}"` : "";
    cells.push(
      `<mxCell id="e${edges}"${label} style="${LAYOUT.edge}" edge="1" parent="1" source="${a.id}" target="${b.id}">` +
        `<mxGeometry relative="1" as="geometry"/></mxCell>`,
    );
  }

  const width = PAD * 2 + laneCount * COL_W + (laneCount - 1) * COL_GAP;
  const height = TOP + tallest + PAD;

  return (
    `<mxfile host="zin.studio" type="device" compressed="false">` +
    `<diagram id="zin-map" name="${xmlEscape(map.title || "Map")}">` +
    `<mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" ` +
    `fold="1" page="1" pageScale="1" pageWidth="${width}" pageHeight="${height}" math="0" shadow="0">` +
    `<root>${cells.join("")}</root></mxGraphModel></diagram></mxfile>`
  );
}

/** draw.io's `#R` encoding: URL-encode the XML, deflate it raw, then base64. */
export function encodeDrawio(xml: string): string {
  return deflateRawSync(Buffer.from(encodeURIComponent(xml), "utf8")).toString("base64");
}

/** The other half of the same trick, kept here so the audit can prove the round trip. */
export function decodeDrawio(encoded: string): string {
  return decodeURIComponent(inflateRawSync(Buffer.from(encoded, "base64")).toString("utf8"));
}

export const DRAWIO_BASE = "https://app.diagrams.net/";

/** Past this the link starts to be refused by chat clients and browsers. */
export const MAX_URL = 12_000;

export type DrawioLink = {
  /** the link that opens the map in draw.io, or null when the document is too big for one */
  url: string | null;
  /** how long the link is, the number that decides */
  size: number;
  /** true when the notes had to be dropped to make it fit */
  trimmed: boolean;
  /** the document itself — always valid, always the full map */
  xml: string;
};

/**
 * A link first, and the document always.
 *
 * The document is built twice at most: once with the notes, once without. If neither fits, the caller
 * still gets the XML and can serve it as a `.drawio` download — a link that silently opens a cut map
 * would be worse than no link.
 */
export function drawioLink(map: LearningMap): DrawioLink {
  const full = mapToDrawio(map, { withNotes: true });
  const fullUrl = `${DRAWIO_BASE}?title=${encodeURIComponent(fileName(map))}#R${encodeDrawio(full)}`;
  if (fullUrl.length <= MAX_URL) return { url: fullUrl, size: fullUrl.length, trimmed: false, xml: full };

  const lean = mapToDrawio(map, { withNotes: false });
  const leanUrl = `${DRAWIO_BASE}?title=${encodeURIComponent(fileName(map))}#R${encodeDrawio(lean)}`;
  if (leanUrl.length <= MAX_URL) return { url: leanUrl, size: leanUrl.length, trimmed: true, xml: full };

  return { url: null, size: leanUrl.length, trimmed: true, xml: full };
}

/** `zin-map-electronics-2026-10-29.drawio` — no spaces, no surprises in a download header. */
export function fileName(map: LearningMap, at = new Date()): string {
  const slug = (map.title || "map")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  const day = at.toISOString().slice(0, 10);
  return `zin-map-${slug || "map"}-${day}.drawio`;
}

/**
 * The same map as Mermaid text.
 *
 * Not decoration: it is the escape hatch for a person who does not want draw.io, and the format that
 * survives being pasted into a README, a Notion page or a GitHub comment.
 */
export function mapToMermaid(map: LearningMap): string {
  const lines = ["flowchart LR"];
  const groups = map.groups.length ? map.groups : ["Start"];
  const laneCount = Math.max(1, Math.min(4, groups.length));
  const safe = (id: string) => `n_${id.replace(/[^a-zA-Z0-9_]/g, "_")}`;
  const quote = (value: string) => `"${value.replace(/"/g, "'").replace(/\r?\n/g, " ")}"`;
  for (let lane = 0; lane < laneCount; lane += 1) {
    const mine = map.nodes.filter((node) => Math.max(0, Math.min(laneCount - 1, node.group)) === lane);
    if (!mine.length) continue;
    lines.push(`  subgraph g${lane}[${quote(groups[lane] ?? `Column ${lane + 1}`)}]`);
    for (const node of mine) lines.push(`    ${safe(node.id)}[${quote(node.note ? `${node.label} — ${node.note}` : node.label)}]`);
    lines.push("  end");
  }
  const known = new Set(map.nodes.map((node) => node.id.toLowerCase()));
  for (const edge of map.edges) {
    const from = String(edge[0] ?? "").toLowerCase();
    const to = String(edge[1] ?? "").toLowerCase();
    if (!known.has(from) || !known.has(to) || from === to) continue;
    const label = typeof edge[2] === "string" && edge[2] ? `|${edge[2].replace(/\|/g, "/")}|` : "";
    lines.push(`  ${safe(from)} -->${label} ${safe(to)}`);
  }
  return lines.join("\n");
}
