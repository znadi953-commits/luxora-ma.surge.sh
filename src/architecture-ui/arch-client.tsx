"use client";

import Link from "next/link";
import { useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { ARCH_COPY } from "@/architecture/copy";
import { CORE, LAYERS, RAILS, ROADMAP, TONES, type LayerId } from "@/architecture/arch";

import "./arch.css";

/* /architecture — la pile, la boucle, la feuille de route.
 *
 * Trois procédés pris aux planches que le client a collées : une pile en couches avec deux rails
 * verticaux qui la traversent, une boucle d'agent en sept temps avec sa porte de sortie, et une
 * feuille de route en pastilles où la couleur dit le statut.
 *
 * La règle qui tient tout : une couche ne cite que ce qui existe, et chaque nom est un lien. Ce qui
 * n'existe pas est dans la feuille de route, sous « ensuite » ou sous « refusé » — et « refusé » veut
 * dire refusé, avec la raison écrite à côté.
 */

export function ArchClient({ lang }: { lang: Lang }) {
  const copy = ARCH_COPY[lang];
  const ui = copy.ui;
  const [open, setOpen] = useState<LayerId>("orchestration");

  return (
    <main className="zr-page">
      <Reveal as="section" className="zr-head">
        <p className="zr-eyebrow">{ui.eyebrow}</p>
        <h1>{ui.title}</h1>
        <p className="zr-lead">{ui.lead}</p>
      </Reveal>

      {/* ── A. la pile, avec ses deux rails ────────────────────────────── */}
      <Reveal as="section" className="zr-block" delay={0.03}>
        <h2>{ui.layersTitle}</h2>
        <p className="zr-block-lead">{ui.layersLead}</p>

        <div className="zr-stack">
          <aside className="zr-rail" data-side="left" aria-label={ui.railLeft}>
            <p className="zr-rail-name">{ui.railLeft}</p>
            <p className="zr-rail-line">{copy.rails.securite.line}</p>
            <ul>
              {RAILS[0].items.map((item) => (
                <li key={item.label}>
                  <span className="zr-rail-dot" aria-hidden />
                  {item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
                </li>
              ))}
            </ul>
          </aside>

          <div className="zr-layers">
            {LAYERS.map((layer) => {
              const words = copy.layers[layer.id];
              const on = open === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  className="zr-layer"
                  data-on={on}
                  onClick={() => setOpen(layer.id)}
                  aria-expanded={on}
                >
                  <span className="zr-layer-top">
                    <span className="zr-layer-num" aria-hidden>
                      {layer.index}
                    </span>
                    <span className="zr-layer-name">{words.name}</span>
                    <span className="zr-layer-caret" aria-hidden>
                      {on ? "−" : "+"}
                    </span>
                  </span>
                  <span className="zr-parts">
                    {layer.parts.map((part) =>
                      part.href ? (
                        <Link
                          key={part.label}
                          href={part.href}
                          className="zr-chip"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {part.label}
                        </Link>
                      ) : (
                        <span key={part.label} className="zr-chip">
                          {part.label}
                        </span>
                      ),
                    )}
                  </span>
                  {on ? (
                    <span className="zr-layer-detail">
                      <span>
                        <b>{ui.whatItIs}</b> {words.what}
                      </span>
                      <span>
                        <b>{ui.where}</b> {words.where}
                      </span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <aside className="zr-rail" data-side="right" aria-label={ui.railRight}>
            <p className="zr-rail-name">{ui.railRight}</p>
            <p className="zr-rail-line">{copy.rails.observabilite.line}</p>
            <ul>
              {RAILS[1].items.map((item) => (
                <li key={item.label}>
                  <span className="zr-rail-dot" aria-hidden />
                  {item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
                </li>
              ))}
            </ul>
          </aside>
        </div>
        <p className="zr-hint">{ui.layerHint}</p>
      </Reveal>

      {/* ── B. la boucle ───────────────────────────────────────────────── */}
      <Reveal as="section" className="zr-block" delay={0.03}>
        <h2>{ui.coreTitle}</h2>
        <p className="zr-block-lead">{ui.coreLead}</p>

        <ol className="zr-core">
          {CORE.map((step, index) => {
            const words = copy.core[step.id];
            return (
              <li key={step.id} className="zr-beat">
                <span className="zr-beat-num" aria-hidden>
                  {index + 1}
                </span>
                <span className="zr-beat-body">
                  <span className="zr-beat-name">
                    {step.href ? <Link href={step.href}>{words.name}</Link> : words.name}
                  </span>
                  <span className="zr-beat-line">{words.line}</span>
                </span>
                {index < CORE.length - 1 ? <span className="zr-beat-wire" aria-hidden /> : null}
              </li>
            );
          })}
        </ol>

        <div className="zr-loops">
          <p className="zr-loop">
            <span className="zr-loop-mark" aria-hidden>
              ↺
            </span>
            {ui.coreLoop}
          </p>
          <p className="zr-loop" data-tone="gate">
            <span className="zr-loop-mark" aria-hidden>
              ⛨
            </span>
            {ui.coreStop}
          </p>
        </div>
      </Reveal>

      {/* ── C. la feuille de route ─────────────────────────────────────── */}
      <Reveal as="section" className="zr-block" delay={0.03}>
        <h2>{ui.roadmapTitle}</h2>
        <p className="zr-block-lead">{ui.roadmapLead}</p>

        <p className="zr-legend">
          <span className="zr-legend-title">{ui.legend}</span>
          {TONES.map((tone) => (
            <span key={tone} className="zr-chip" data-tone={tone}>
              {copy.tones[tone]}
            </span>
          ))}
        </p>

        <Stagger className="zr-road" gap={0.04}>
          {ROADMAP.map((stage) => (
            <motion.div key={stage.id} variants={staggerChild} className="zr-stage">
              <p className="zr-stage-name">
                {copy.stages[stage.id]}
                <span className="zr-stage-wire" aria-hidden />
              </p>
              <p className="zr-stage-chips">
                {stage.chips.map((chip) =>
                  chip.href ? (
                    <Link key={chip.label} href={chip.href} className="zr-chip" data-tone={chip.tone}>
                      {chip.label}
                    </Link>
                  ) : (
                    <span key={chip.label} className="zr-chip" data-tone={chip.tone}>
                      {chip.label}
                    </span>
                  ),
                )}
              </p>
            </motion.div>
          ))}
        </Stagger>
      </Reveal>

      <Reveal as="section" className="zr-foot" delay={0.02}>
        <p className="zr-honest">{ui.honest}</p>
        <div className="zr-ctas">
          <Link className="zr-cta" href="/services#demande">
            {ui.ctaQuote}
          </Link>
          <Link className="zr-ghost" href="/services#app">
            {ui.ctaOffer}
          </Link>
          <Link className="zr-ghost" href="/perimetre">
            {ui.ctaScope}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
