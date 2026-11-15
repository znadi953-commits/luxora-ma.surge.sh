"use client";

import { useState } from "react";

import type { DiagnosticCopy } from "@/diagnostic/copy";
import type { Area, Report } from "@/diagnostic/types";

/* Le diagramme 3D — deux lectures du même objet, en trois plans.
 *
 * Vue « le site » : contenu / ressources / sécurité. Chaque constat est posé sur la couche où il vit,
 * et c'est tout l'argument de la page — un en-tête manquant ne se corrige pas au même endroit qu'une
 * image sans alt.
 *
 * Vue « les agents » : lecture / failles / correctifs. Le même empilement, mais cette fois chaque
 * plan porte ce que l'agent a réellement produit pendant ce run — les chiffres viennent du rapport,
 * pas du dessin.
 *
 * Rien n'est importé : pas de three.js, pas de WebGL, pas d'image. Trois plans en CSS 3D, une
 * perspective, une oscillation lente qu'on peut arrêter. Les plans sont des boutons : on en touche
 * un, il isole ses points et les autres s'effacent.
 */

type Mode = "site" | "agents";

const AREAS: Record<string, Area[]> = {
  contenu: ["contenu", "seo"],
  ressources: ["performance"],
  securite: ["securite", "fuite"],
};

export function LayerScene({ report, copy }: { report: Report; copy: DiagnosticCopy }) {
  const [mode, setMode] = useState<Mode>("site");
  const [focus, setFocus] = useState<number | null>(null);
  const [spin, setSpin] = useState(true);
  const facts = report.facts;
  const ui = copy.ui;

  const snippets = report.findings.reduce(
    (total, item) => total + (["csp", "hsts", "frame", "nosniff", "referrer", "permissions", "https", "mixed", "banner", "exposed", "blank", "form-target", "img-alt", "video-track", "h1", "description", "slow"].includes(item.rule) ? 1 : 0),
    0,
  );

  const sitePlanes = [
    {
      key: "contenu",
      name: ui.area.contenu,
      nodes: [`${facts.headings.h1} h1`, `${facts.images.total} img`, `${facts.videos.tags + facts.videos.embeds} vidéo`, `${facts.forms.total} form`],
      pins: report.findings.filter((item) => AREAS.contenu.includes(item.area)),
    },
    {
      key: "ressources",
      name: ui.area.performance,
      nodes: [`${facts.scripts.total} script`, `${facts.styles.total} css`, `${Math.round(facts.bytes / 1024)} Ko`, `${facts.ms} ms`],
      pins: report.findings.filter((item) => AREAS.ressources.includes(item.area)),
    },
    {
      key: "securite",
      name: ui.area.securite,
      nodes: [`${Object.values(facts.security).filter(Boolean).length}/7 en-têtes`, facts.https ? "https" : "http", `${facts.probes.filter((probe) => probe.status === 200).length} sonde(s) 200`],
      pins: report.findings.filter((item) => AREAS.securite.includes(item.area)),
    },
  ];

  const agentPlanes = [
    { key: "a1", name: ui.agents[0].name, nodes: [`${facts.images.total} img`, `${facts.videos.tags + facts.videos.embeds} vidéo`, `${facts.scripts.total} script`, `${facts.ms} ms`], pins: [] as typeof report.findings },
    {
      key: "a2",
      name: ui.agents[1].name,
      nodes: [
        `${report.findings.length} constats`,
        `${report.counts.critical} crit.`,
        `${report.counts.high} élevés`,
        `${facts.probes.length} sondes`,
      ],
      pins: report.findings,
    },
    { key: "a3", name: ui.agents[2].name, nodes: [`${snippets} extraits`, "PDF", "scan.py"], pins: [] as typeof report.findings },
  ];

  const planes = mode === "site" ? sitePlanes : agentPlanes;

  const worstOf = (pins: typeof report.findings) =>
    pins.some((item) => item.severity === "critical")
      ? "critical"
      : pins.some((item) => item.severity === "high")
        ? "high"
        : pins.length
          ? "medium"
          : "clean";

  return (
    <div className="zd">
      <div className="zd-modes" role="group" aria-label={ui.diagramTitle}>
        <button type="button" className="zd-mode" data-on={mode === "site"} aria-pressed={mode === "site"} onClick={() => { setMode("site"); setFocus(null); }}>
          {ui.diagramSite}
        </button>
        <button type="button" className="zd-mode" data-on={mode === "agents"} aria-pressed={mode === "agents"} onClick={() => { setMode("agents"); setFocus(null); }}>
          {ui.diagramAgents}
        </button>
      </div>

      <div className="zd-scene">
        <div className="zd-stack" data-spin={spin} data-mode={mode}>
          {planes.map((plane, index) => {
            const worst = worstOf(plane.pins);
            return (
              <button
                type="button"
                key={plane.key}
                className="zd-plane"
                data-focus={focus === index}
                data-dim={focus !== null && focus !== index}
                data-worst={worst}
                style={{ ["--i" as string]: index }}
                onClick={() => setFocus(focus === index ? null : index)}
                aria-pressed={focus === index}
              >
                <span className="zd-plane-top">
                  <span className="zd-plane-name">{plane.name}</span>
                  <span className="zd-pin" data-empty={plane.pins.length === 0}>
                    {plane.pins.length}
                  </span>
                </span>
                <span className="zd-nodes">
                  {plane.nodes.map((node) => (
                    <span className="zd-node" key={node}>
                      {node}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="zd-bar">
        <p className="zd-hint">{ui.diagramHint}</p>
        <button type="button" className="zd-toggle" onClick={() => setSpin((value) => !value)} aria-pressed={spin}>
          {spin ? "⏸" : "▶"}
        </button>
      </div>
    </div>
  );
}
