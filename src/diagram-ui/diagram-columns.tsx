"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/* The light plate: the diagram drawn as columns of cards, the way the reference the brief pointed
 * at draws a data pipeline.
 *
 * Everything here is read from the Mermaid text that is already on the page — the subgraphs become
 * the columns, the nodes become the cards, the arrows become the connectors, the `click` lines
 * become the source links. Nothing is re-derived from the repository, so this view can never
 * disagree with the text a person downloads: it is the same file, drawn twice.
 *
 * The connectors are measured, not guessed: after layout, every card's box is read from the DOM
 * and the arrows are drawn into an SVG layer over the top. That is what lets a line leave one card
 * at its own height and arrive at another card's own height, which is the whole reason the
 * reference reads as a flow instead of a list.
 */

type Column = { id: string; title: string; tone: string; nodes: string[] };
type Node = { id: string; title: string; role: string; column: string; external: boolean };
type Edge = { from: string; to: string; verb: string };
type Plate = { columns: Column[]; nodes: Record<string, Node>; edges: Edge[]; clicks: Record<string, string> };

const TINT: Record<string, { tag: string; ink: string }> = {
  blue: { tag: "#dbeafe", ink: "#1e40af" },
  amber: { tag: "#fef3c7", ink: "#92400e" },
  mint: { tag: "#dcfce7", ink: "#15803d" },
  rose: { tag: "#ffe4e6", ink: "#9f1239" },
  indigo: { tag: "#e0e7ff", ink: "#3730a3" },
  teal: { tag: "#ccfbf1", ink: "#0f766e" },
  neutral: { tag: "#eef1f6", ink: "#334155" },
};

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return trimmed;
}

/** Read the Mermaid flow back into columns, cards, edges and source links. */
export function readPlate(mermaid: string): Plate | null {
  const lines = mermaid.split("\n");
  const columns: Column[] = [];
  const nodes: Record<string, Node> = {};
  const edges: Edge[] = [];
  const clicks: Record<string, string> = {};
  const tones: Record<string, string> = {};

  let open: Column | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const start = line.match(/^subgraph\s+([A-Za-z0-9_]+)\s*\[(.*)\]$/);
    if (start) {
      open = { id: start[1]!, title: unquote(start[2]!), tone: "neutral", nodes: [] };
      columns.push(open);
      continue;
    }
    if (line === "end") {
      open = null;
      continue;
    }
    if (/^(flowchart|graph)\s/.test(line) || line.startsWith("%%")) continue;

    const click = line.match(/^click\s+([A-Za-z0-9_]+)\s+(.*)$/);
    if (click) {
      clicks[click[1]!] = unquote(click[2]!);
      continue;
    }
    const klass = line.match(/^classDef\s+tone([A-Za-z]+)\s/);
    if (klass) continue;
    const applied = line.match(/^class\s+([A-Za-z0-9_,\s]+?)\s+tone([A-Za-z]+)\s*$/);
    if (applied) {
      for (const id of applied[1]!.split(",")) tones[id.trim()] = applied[2]!.toLowerCase();
      continue;
    }

    /* a node: id["Title<br/>role"] or id(("Title<br/>role")) for something outside the repo */
    const node = line.match(/^([A-Za-z0-9_]+)\s*(\(\(|\[|\()(.*?)(\)\)|\]|\))\s*$/);
    if (node && !line.includes("-->")) {
      const id = node[1]!;
      const [title, role = ""] = unquote(node[3]!).split(/<br\s*\/?>/i);
      nodes[id] = { id, title: (title ?? id).trim(), role: role.trim(), column: open?.id ?? "", external: node[2] === "((" };
      if (open) open.nodes.push(id);
      continue;
    }

    const edge = line.match(/^([A-Za-z0-9_]+)\s*-{2,3}>\s*(?:\|(.*?)\|)?\s*([A-Za-z0-9_]+)\s*$/);
    if (edge) edges.push({ from: edge[1]!, to: edge[3]!, verb: unquote(edge[2] ?? "") });
  }

  for (const column of columns) column.tone = tones[column.nodes[0] ?? ""] ?? "neutral";
  const live = columns.filter((column) => column.nodes.length);
  if (!live.length) return null;
  return { columns: live, nodes, edges, clicks };
}

export function DiagramColumns({ mermaid }: { mermaid: string }) {
  const plate = useMemo(() => readPlate(mermaid), [mermaid]);
  const wrap = useRef<HTMLDivElement | null>(null);
  const [paths, setPaths] = useState<{ d: string; key: string }[]>([]);
  const [pills, setPills] = useState<{ x: number; y: number; label: string; key: string }[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const measure = useCallback(() => {
    const host = wrap.current;
    if (!host || !plate) return;
    const base = host.getBoundingClientRect();
    const boxes = new Map<string, DOMRect>();
    host.querySelectorAll<HTMLElement>("[data-node]").forEach((element) => {
      boxes.set(element.dataset.node!, element.getBoundingClientRect());
    });

    const columnIndex = new Map(plate.columns.map((column, index) => [column.id, index]));
    const drawn: { d: string; key: string }[] = [];
    /* One pill per (columns · verb), parked in the gutter between the two columns — never on top
       of a card. Forty-two "uses" written forty-two times is noise; "uses ×12" once, in the gap
       the arrows actually cross, is the same information and is readable. */
    const bundles = new Map<string, { count: number; sumY: number; fromX: number; toX: number; verb: string }>();

    for (const edge of plate.edges.slice(0, 160)) {
      const from = boxes.get(edge.from);
      const to = boxes.get(edge.to);
      if (!from || !to) continue;
      const fromCol = columnIndex.get(plate.nodes[edge.from]!.column) ?? 0;
      const toCol = columnIndex.get(plate.nodes[edge.to]!.column) ?? 0;
      const forward = fromCol <= toCol;
      const x1 = (forward ? from.right : from.left) - base.left;
      const y1 = from.top - base.top + from.height / 2;
      const x2 = (forward ? to.left : to.right) - base.left;
      const y2 = to.top - base.top + to.height / 2;
      const midX = x1 + (x2 - x1) * 0.5;
      const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(midX + (forward ? 10 : -10)).toFixed(1)} ${y1.toFixed(1)}, ${(midX - (forward ? 10 : -10)).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      drawn.push({ d, key: `${edge.from}-${edge.to}-${drawn.length}` });

      const key = `${forward ? fromCol : toCol}>${forward ? toCol : fromCol}|${edge.verb}`;
      /* x1 is always the source-side edge and x2 the target-side one (the branch above normalised
         the direction), so the gutter a bundle may be labelled in is [max(x1), min(x2)] */
      const bundle = bundles.get(key);
      if (bundle) {
        bundle.count += 1;
        bundle.sumY += (y1 + y2) / 2;
        bundle.fromX = Math.max(bundle.fromX, x1);
        bundle.toX = Math.min(bundle.toX, x2);
      } else {
        bundles.set(key, { count: 1, sumY: (y1 + y2) / 2, fromX: x1, toX: x2, verb: edge.verb });
      }
    }

    const marks: { x: number; y: number; label: string; key: string }[] = [];
    /* a label may only sit where nothing else is: the pill's own box is checked against every card
       box before it is drawn, so a caption can never cover the thing it is describing */
    const cardRects = [...boxes.values()].map((rect) => ({
      left: rect.left - base.left,
      right: rect.right - base.left,
      top: rect.top - base.top,
      bottom: rect.bottom - base.top,
    }));
    [...bundles.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 6)
      .forEach(([key, bundle]) => {
        /* short on purpose: the reference puts a small dark "Link 1" in the gap, not a sentence.
           The verb itself is on every card and in the Mermaid text one tab away. */
        const label = bundle.count > 1 ? `×${bundle.count}` : bundle.verb || "→";
        const width = Math.min(150, label.length * 6 + 18);
        const height = 17;
        const gutter = bundle.toX - bundle.fromX;
        if (gutter < width + 8) return;
        const x = bundle.fromX + gutter / 2;
        const y = bundle.sumY / bundle.count;
        const clashes = cardRects.some(
          (rect) => x + width / 2 > rect.left - 2 && x - width / 2 < rect.right + 2 && y + height / 2 > rect.top - 2 && y - height / 2 < rect.bottom + 2,
        );
        if (clashes) return;
        marks.push({ x, y, label, key });
      });

    setPaths(drawn);
    setPills(marks);
    setSize({ w: base.width, h: base.height });
  }, [plate]);

  useLayoutEffect(() => {
    measure();
  }, [measure, mermaid]);

  useEffect(() => {
    const host = wrap.current;
    if (!host) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(host);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  if (!plate) return null;

  return (
    <div className="dgl" ref={wrap}>
      <svg className="dgl-links" width={size.w} height={size.h} aria-hidden>
        {paths.map((path) => (
          <path key={path.key} d={path.d} className="dgl-link" />
        ))}
      </svg>
      {pills.map((pill) => (
        <span key={pill.key} className="dgl-pill" style={{ left: pill.x, top: pill.y }}>
          {pill.label}
        </span>
      ))}

      <div className="dgl-cols" style={{ ["--cols" as string]: Math.min(plate.columns.length, 5) }}>
        {plate.columns.map((column, index) => {
          const tint = TINT[column.tone] ?? TINT.neutral!;
          const shown = column.nodes.slice(0, 9);
          const rest = column.nodes.length - shown.length;
          return (
            <section key={column.id} className="dgl-col">
              <header className="dgl-col-head">
                <span className="dgl-col-tag" style={{ background: tint.tag, color: tint.ink }}>
                  {column.tone}
                </span>
                <b>{column.title}</b>
                <i>{column.nodes.length}</i>
              </header>
              <div className="dgl-col-body">
                {shown.map((id) => {
                  const node = plate.nodes[id]!;
                  const href = plate.clicks[id];
                  const depth = plate.edges.filter((edge) => edge.from === id).length;
                  return (
                    <article key={id} className="dgl-card" data-node={id} data-external={node.external ? "1" : "0"}>
                      <div className="dgl-card-top">
                        <b title={node.title}>{node.title}</b>
                        <span className="dgl-card-count">{depth}</span>
                      </div>
                      <p className="dgl-card-role">{node.role || "no role given"}</p>
                      <div className="dgl-card-foot">
                        {href ? (
                          <a href={href} target="_blank" rel="noreferrer noopener" title={href}>
                            {href.replace(/^https?:\/\/github\.com\//, "").split("/").slice(2).join("/") || "source"}
                          </a>
                        ) : (
                          <span>{node.external ? "outside the repo" : "no file"}</span>
                        )}
                        <span className="dgl-card-dot" style={{ background: tint.ink }} aria-hidden />
                      </div>
                    </article>
                  );
                })}
                {rest > 0 ? <p className="dgl-more">+ {rest} more in this layer</p> : null}
              </div>
              <span className="dgl-col-index">{String(index + 1).padStart(2, "0")}</span>
            </section>
          );
        })}
      </div>
    </div>
  );
}
