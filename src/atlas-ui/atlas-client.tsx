"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { ATLAS_COPY } from "@/atlas/copy";
import { BANDS, EDGES, KEY, MAP, NODE_H, NODES, STEPS, STATS, TABLE_ROWS, ZONES, type NodeId } from "@/atlas/atlas";

import "./atlas.css";

/* /atlas — la planche.
 *
 * Quatre procédés pris aux références que le client a collées, appliqués à ce que le studio fait
 * vraiment : une liste numérotée qui devient un tableau de couches, un schéma annoté avec sa légende,
 * un flux à connecteurs pointillés, et une bande de chiffres datés.
 *
 * Le seul contrôle de la page est la carte : on touche un nœud, ses dépendances s'allument et le
 * reste s'efface. C'est un contrôle qui fait quelque chose — il répond à la seule question qu'une
 * carte pose toujours : « et si ça n'existait pas ? »
 */

const H = NODE_H;

function anchors(fromId: NodeId, toId: NodeId) {
  const from = NODES.find((node) => node.id === fromId)!;
  const to = NODES.find((node) => node.id === toId)!;
  const fy = from.y + H / 2;
  const ty = to.y + H / 2;
  if (Math.abs(from.x - to.x) < 1) {
    return { sx: from.x + from.w / 2, sy: from.y + H, tx: to.x + to.w / 2, ty: to.y, vertical: true, backwards: false };
  }
  if (to.x > from.x) {
    return { sx: from.x + from.w, sy: fy, tx: to.x, ty, vertical: false, backwards: false };
  }
  return { sx: from.x, sy: fy, tx: to.x + to.w, ty, vertical: false, backwards: true };
}

function pathOf(fromId: NodeId, toId: NodeId) {
  const { sx, sy, tx, ty, vertical, backwards } = anchors(fromId, toId);
  if (vertical) return `M${sx} ${sy} C${sx} ${sy + 22}, ${tx} ${ty - 22}, ${tx} ${ty - 2}`;
  const bend = backwards ? -46 : 46;
  return `M${sx} ${sy} C${sx + bend} ${sy}, ${tx - bend} ${ty}, ${tx} ${ty}`;
}

/** Les sept vignettes du tableau — une par couche, tracées dans le même trait que le reste du site. */
const MARKS: Record<string, React.ReactNode> = {
  trigger: (
    <>
      <path d="M20 6 12 20h7l-3 12 10-15h-7z" />
      <path d="M40 8v26M40 8h14M40 21h9M40 34h14" />
    </>
  ),
  actions: (
    <>
      <rect x="4" y="12" width="14" height="14" rx="3" />
      <rect x="25" y="12" width="14" height="14" rx="3" />
      <rect x="46" y="12" width="14" height="14" rx="3" />
      <path d="M18 19h7M39 19h7" />
    </>
  ),
  errors: (
    <>
      <path d="M6 19h12l8-9h14M18 19l8 9h14" />
      <circle cx="6" cy="19" r="2.4" />
      <rect x="40" y="4" width="16" height="12" rx="3" />
      <rect x="40" y="22" width="16" height="12" rx="3" />
    </>
  ),
  retry: (
    <>
      <path d="M46 19a17 17 0 1 1-5.4-12.3" />
      <path d="M46 4v8h-8" />
      <circle cx="30" cy="24" r="3" />
    </>
  ),
  alert: (
    <>
      <path d="M22 24a8 8 0 0 1 16 0v7l3 5H19l3-5z" />
      <path d="M27 38a3 3 0 0 0 6 0" />
      <path d="M8 19h6M50 19h6" strokeDasharray="3 5" />
      <path d="M11 30h5" strokeDasharray="3 5" />
    </>
  ),
  trace: (
    <>
      <path d="M8 32V12M8 32h48" />
      <rect x="16" y="22" width="7" height="10" rx="2" />
      <rect x="28" y="16" width="7" height="16" rx="2" />
      <rect x="40" y="10" width="7" height="22" rx="2" />
    </>
  ),
  gate: (
    <>
      <circle cx="20" cy="14" r="6" />
      <path d="M10 38c0-7 4.5-11 10-11 3 0 5.5 1 7 3" />
      <path d="M36 26l7 7 12-14" />
    </>
  ),
};

export function AtlasClient({ lang }: { lang: Lang }) {
  const copy = ATLAS_COPY[lang];
  const ui = copy.ui;
  const [focus, setFocus] = useState<NodeId | null>(null);

  /* Ce qui reste allumé : le nœud touché et tout ce qui en dépend, en descendant les traits. */
  const lit = useMemo(() => {
    if (!focus) return null;
    const seen = new Set<NodeId>([focus]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const edge of EDGES) {
        if (seen.has(edge.from) && !seen.has(edge.to)) {
          seen.add(edge.to);
          changed = true;
        }
      }
    }
    const edges = new Set(EDGES.filter((edge) => seen.has(edge.from) && seen.has(edge.to)).map((edge) => `${edge.from}>${edge.to}`));
    return { nodes: seen, edges };
  }, [focus]);

  const isOn = (id: NodeId) => !lit || lit.nodes.has(id);
  const edgeOn = (from: NodeId, to: NodeId) => !lit || lit.edges.has(`${from}>${to}`);

  return (
    <main className="zb-page">
      <Reveal as="section" className="zb-head">
        <p className="zb-eyebrow">{ui.eyebrow}</p>
        <h1>{ui.title}</h1>
        <p className="zb-lead">{ui.lead}</p>
      </Reveal>

      {/* ── A. la carte ─────────────────────────────────────────────────── */}
      <Reveal as="section" className="zb-block" delay={0.03}>
        <h2>{ui.mapTitle}</h2>
        <p className="zb-block-lead">{ui.mapLead}</p>

        <div className="zb-map-tools">
          <p className="zb-hint" aria-live="polite">
            {ui.mapHint}
          </p>
          <button type="button" className="zb-reset" onClick={() => setFocus(null)} disabled={!focus}>
            {ui.reset}
          </button>
        </div>

        <div className="zb-map" style={{ ["--map-ratio" as string]: `${MAP.w} / ${MAP.h}` }}>
          <svg className="zb-edges" viewBox={`0 0 ${MAP.w} ${MAP.h}`} aria-hidden="true" focusable="false">
            {BANDS.map((band) => (
              <rect key={band.zone} className="zb-band" x={band.x} y={6} width={band.w} height={MAP.h - 12} rx={16} data-zone={band.zone} />
            ))}
            {EDGES.map((edge, index) => (
              <g key={`${edge.from}>${edge.to}`} data-on={edgeOn(edge.from, edge.to)}>
                <path className="zb-edge-base" d={pathOf(edge.from, edge.to)} />
                <path
                  className="zb-edge-ink"
                  d={pathOf(edge.from, edge.to)}
                  pathLength={1}
                  style={{ animationDelay: `${index * 90}ms` }}
                />
              </g>
            ))}
          </svg>

          {NODES.map((node, index) => {
            const words = copy.nodes[node.id];
            const on = isOn(node.id);
            const body = (
              <>
                <span className="zb-node-name">
                  <span className="zb-node-dot" data-zone={node.zone} aria-hidden />
                  {words.name}
                </span>
                <span className="zb-node-note">{words.note}</span>
              </>
            );
            const style = {
              left: `${(node.x / MAP.w) * 100}%`,
              top: `${(node.y / MAP.h) * 100}%`,
              width: `${(node.w / MAP.w) * 100}%`,
              height: `${(H / MAP.h) * 100}%`,
              ["--i" as string]: index,
            };
            return node.href ? (
              <Link
                key={node.id}
                href={node.href}
                className="zb-node"
                data-zone={node.zone}
                data-on={on}
                data-focus={focus === node.id}
                style={style}
                onMouseEnter={() => setFocus(node.id)}
                onFocus={() => setFocus(node.id)}
                onClick={(event) => {
                  /* un clic sur un lien suit le lien ; c'est le survol et le focus qui allument */
                  if (focus !== node.id) {
                    event.preventDefault();
                    setFocus(node.id);
                  }
                }}
                title={ui.open}
              >
                {body}
              </Link>
            ) : (
              <button
                key={node.id}
                type="button"
                className="zb-node"
                data-zone={node.zone}
                data-on={on}
                data-focus={focus === node.id}
                style={style}
                onClick={() => setFocus(focus === node.id ? null : node.id)}
                aria-pressed={focus === node.id}
              >
                {body}
              </button>
            );
          })}

          <div className="zb-zone-labels" aria-hidden="true">
            {ZONES.map((zone) => {
              const band = BANDS.find((entry) => entry.zone === zone.id)!;
              return (
                <span
                  key={zone.id}
                  className="zb-zone-label"
                  data-zone={zone.id}
                  style={{ left: `${(band.x / MAP.w) * 100}%`, width: `${(band.w / MAP.w) * 100}%` }}
                >
                  {copy.zones[zone.id]}
                </span>
              );
            })}
          </div>
        </div>

        <ul className="zb-map-list" aria-label={ui.mapTitle}>
          {NODES.map((node) => (
            <li key={node.id} data-zone={node.zone} data-on={isOn(node.id)}>
              <span className="zb-node-dot" data-zone={node.zone} aria-hidden />
              {node.href ? <Link href={node.href}>{copy.nodes[node.id].name}</Link> : <b>{copy.nodes[node.id].name}</b>}
              <span>{copy.nodes[node.id].note}</span>
            </li>
          ))}
        </ul>
      </Reveal>

      {/* ── B. le tableau à trois colonnes ──────────────────────────────── */}
      <Reveal as="section" className="zb-block" delay={0.03}>
        <h2>{ui.tableTitle}</h2>
        <p className="zb-block-lead">{ui.tableLead}</p>
        <div className="zb-table-wrap">
          <table className="zb-table">
            <thead>
              <tr>
                <th scope="col">{ui.colWhat}</th>
                <th scope="col">{ui.colDraw}</th>
                <th scope="col">{ui.colWhere}</th>
              </tr>
            </thead>
            <tbody>
              {TABLE_ROWS.map((row, index) => (
                <tr key={row.id}>
                  <th scope="row">
                    <span className="zb-row-num">{index + 1}</span>
                    <Link href={row.href}>{copy.rows[row.id].what}</Link>
                  </th>
                  <td>
                    <svg viewBox="0 0 62 38" className="zb-mark" aria-hidden="true" focusable="false">
                      {MARKS[row.id]}
                    </svg>
                  </td>
                  <td>{copy.rows[row.id].where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>

      {/* ── C. les chiffres ─────────────────────────────────────────────── */}
      <Reveal as="section" className="zb-block" delay={0.03}>
        <h2>{ui.statsTitle}</h2>
        <p className="zb-block-lead">{ui.statsLead}</p>
        <Stagger className="zb-stats" gap={0.05}>
          {STATS.map((stat) => (
            <motion.a key={stat.id} variants={staggerChild} href={stat.href} className="zb-stat">
              <span className="zb-stat-num">{stat.value}</span>
              <span className="zb-stat-label">{copy.stats[stat.id].label}</span>
              <span className="zb-stat-note">{copy.stats[stat.id].note}</span>
              {stat.measured ? (
                <span className="zb-stat-date">
                  {ui.measured} {stat.measured}
                </span>
              ) : null}
            </motion.a>
          ))}
        </Stagger>
      </Reveal>

      {/* ── D. le flux ──────────────────────────────────────────────────── */}
      <Reveal as="section" className="zb-block" delay={0.03}>
        <h2>{ui.flowTitle}</h2>
        <p className="zb-block-lead">{ui.flowLead}</p>
        <ol className="zb-flow">
          {STEPS.map((step, index) => (
            <li key={step.id} className="zb-step">
              <span className="zb-step-num" aria-hidden="true">
                {index + 1}
              </span>
              <Link href={step.href} className="zb-step-name">
                {copy.steps[step.id].name}
              </Link>
              <span className="zb-step-line">{copy.steps[step.id].line}</span>
            </li>
          ))}
        </ol>
      </Reveal>

      {/* ── E. la clé ───────────────────────────────────────────────────── */}
      <Reveal as="section" className="zb-key" delay={0.02}>
        <h2>{ui.keyTitle}</h2>
        <ul>
          {KEY.map((id) => (
            <li key={id}>
              <span className="zb-swatch" data-key={id} aria-hidden />
              {copy.key[id]}
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal as="section" className="zb-foot" delay={0.02}>
        <p className="zb-honest">{ui.honest}</p>
        <div className="zb-ctas">
          <Link className="zb-cta" href="/services#demande">
            {ui.ctaQuote}
          </Link>
          <Link className="zb-ghost" href="/services#app">
            {ui.ctaOffer}
          </Link>
          <Link className="zb-ghost" href="/perimetre">
            {ui.ctaScope}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
