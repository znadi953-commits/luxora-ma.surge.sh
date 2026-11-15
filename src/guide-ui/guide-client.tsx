"use client";

import Link from "next/link";
import { useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { GUIDE_COPY } from "@/guide/copy";
import { ISSUES, ISSUE_LINK, MODES, MODE_LINK, PANELS, SECTIONS, WAYS } from "@/guide/guide";

import "./guide.css";

/* /guide — la fiche de référence rapide.
 *
 * Le procédé vient d'une « job aid » qu'on colle au mur : cinq blocs numérotés, chacun avec sa
 * couleur, deux colonnes, des icônes dessinées et des listes à cocher. Ce qui change ici, c'est que
 * rien n'est inventé — chaque étape mène à une page de ce site, chaque mode ouvre un outil qui
 * tourne, et la maquette d'interface au milieu est la vraie disposition du site.
 *
 * Le seul contrôle est la maquette : trois parties, on en touche une, elle s'explique. Une maquette
 * qu'on ne peut pas interroger est une capture d'écran — et une capture, on en a déjà plein.
 */

const ICONS: Record<string, React.ReactNode> = {
  ecrire: (
    <>
      <path d="M4.5 5.5h15v9.6h-9.4L4.5 19z" />
      <path d="M8.2 9.6h7.4M8.2 12.4h4.8" />
    </>
  ),
  joindre: (
    <>
      <path d="M15.8 8.3 9.2 14.9a2.4 2.4 0 0 0 3.4 3.4l7.1-7.1a4.2 4.2 0 0 0-6-6l-8 8a5.8 5.8 0 0 0 8.2 8.2l4.6-4.6" />
    </>
  ),
  demander: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M9.7 9.6a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1 .9-1 1.7" />
      <path d="M12 16.6v.2" />
    </>
  ),
  continuer: (
    <>
      <path d="M4.6 12a7.4 7.4 0 0 1 12.6-5.2l2.2 2.1" />
      <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.2" />
      <path d="M19.4 4.3v4.7h-4.7" />
    </>
  ),
  diagnostic: (
    <>
      <path d="M3.6 12S7 6.4 12 6.4 20.4 12 20.4 12 17 17.6 12 17.6 3.6 12 3.6 12z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  contenu: (
    <>
      <path d="M12 3.4l1.9 4.6 4.6 1.9-4.6 1.9L12 16.4l-1.9-4.6L5.5 9.9l4.6-1.9z" />
      <path d="M18.4 15.2l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
    </>
  ),
  sequence: (
    <>
      <path d="M3.6 8.2h7.2M3.6 15.8h7.2M13.2 12h7.2" />
      <circle cx="11.4" cy="8.2" r="1.6" />
      <circle cx="11.4" cy="15.8" r="1.6" />
      <circle cx="12.4" cy="12" r="1.6" />
    </>
  ),
  automatisation: (
    <>
      <rect x="3.4" y="4.2" width="7" height="6" rx="1.8" />
      <rect x="3.4" y="14" width="7" height="6" rx="1.8" />
      <rect x="14" y="9" width="6.6" height="6" rx="1.8" />
      <path d="M10.4 7.2h3.6v4M10.4 17h3.6v-4" />
    </>
  ),
  outils: (
    <>
      <path d="M14.6 3.6a4.6 4.6 0 0 0 5.8 5.8l-9.4 9.4-3.6-3.6z" />
      <path d="M6.2 14.4 3.6 17l3.4 3.4 2.6-2.6" />
    </>
  ),
};

const ISSUE_GLYPH: Record<string, React.ReactNode> = {
  rien: (
    <>
      <path d="M5 12a7 7 0 1 1 2.1 5" />
      <path d="M3.6 8.4v4.2h4.2" />
      <path d="M12 8.4v4.4M12 15.4v.2" />
    </>
  ),
  acces: (
    <>
      <rect x="4.6" y="10.4" width="14.8" height="9.4" rx="2.4" />
      <path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4" />
      <path d="M12 14.2v2.2" />
    </>
  ),
  reponse: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M8.4 12h7.2M12.8 8.6 16.2 12l-3.4 3.4" />
    </>
  ),
};

export function GuideClient({ lang }: { lang: Lang }) {
  const copy = GUIDE_COPY[lang];
  const ui = copy.ui;
  const [part, setPart] = useState<"pages" | "fil" | "comptes">("pages");

  const tone = (index: number) => SECTIONS.find((section) => section.index === index)?.tone ?? "vert";

  return (
    <main className="zc-page">
      {/* ── l'en-tête de la fiche ──────────────────────────────────────── */}
      <Reveal as="section" className="zc-head">
        <div className="zc-brand">
          <svg viewBox="0 0 32 32" className="zc-mark" aria-hidden="true" focusable="false">
            <rect width="32" height="32" rx="9" fill="#d1fe17" />
            <path d="M10 10.5h12L10 21.5h12" fill="none" stroke="#141a02" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            <b>{ui.brand}</b>
            <i>{ui.brandLine}</i>
          </span>
        </div>
        <div className="zc-title-block">
          <h1>{ui.title}</h1>
          <p>{ui.subtitle}</p>
        </div>
      </Reveal>

      {/* ── les deux conseils du haut ─────────────────────────────────── */}
      <Reveal as="section" className="zc-tips" delay={0.02}>
        <div className="zc-tip">
          <span className="zc-tip-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.6l-5 2.4.9-5.6-4-3.9 5.6-.8z" />
            </svg>
          </span>
          <p>{ui.tipStar}</p>
        </div>
        <div className="zc-tip">
          <span className="zc-tip-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3.4a5.6 5.6 0 0 1 3.4 10.1v2.1H8.6v-2.1A5.6 5.6 0 0 1 12 3.4z" />
              <path d="M9.4 18.4h5.2M10.4 20.6h3.2" />
            </svg>
          </span>
          <p>{ui.tipBulb}</p>
        </div>
      </Reveal>

      <div className="zc-grid">
        {/* ── 1. comment y accéder ────────────────────────────────────── */}
        <Reveal as="section" className="zc-card" data-tone={tone(1)} delay={0.03}>
          <h2>
            <span className="zc-num">1</span>
            {copy.access.title}
          </h2>
          <div className="zc-two">
            <div>
              <p className="zc-sub">
                <svg viewBox="0 0 24 24" className="zc-mini" aria-hidden="true">
                  <rect x="3.4" y="5" width="17.2" height="11" rx="1.8" />
                  <path d="M8.6 19.4h6.8M12 16v3.4" />
                </svg>
                {copy.access.computer}
              </p>
              <ol className="zc-steps">
                {copy.access.computerSteps.map((step, index) => (
                  <li key={step}>
                    <span className="zc-step-num">{index + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="zc-sub">
                <svg viewBox="0 0 24 24" className="zc-mini" aria-hidden="true">
                  <rect x="6.6" y="3" width="10.8" height="18" rx="2.4" />
                  <path d="M10.6 18.2h2.8" />
                </svg>
                {copy.access.phone}
              </p>
              <ul className="zc-checks">
                {copy.access.phoneSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
              <div className="zc-stores">
                {copy.access.stores.map((store) => (
                  <span key={store}>{store}</span>
                ))}
              </div>
            </div>
          </div>
          <p className="zc-note">
            <svg viewBox="0 0 24 24" className="zc-mini" aria-hidden="true">
              <path d="M12 3.4 19.6 6v5.6c0 4.2-3.2 7.4-7.6 9-4.4-1.6-7.6-4.8-7.6-9V6z" />
              <path d="M9 12.2l2.2 2.2 4-4.2" />
            </svg>
            {copy.access.note}
          </p>
        </Reveal>

        {/* ── 2. comment parler au studio ─────────────────────────────── */}
        <Reveal as="section" className="zc-card" data-tone={tone(2)} delay={0.05}>
          <h2>
            <span className="zc-num">2</span>
            {copy.talk.title}
          </h2>
          <div className="zc-ways">
            {WAYS.map((id, index) => (
              <motion.div
                key={id}
                className="zc-way"
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.35, delay: index * 0.06 }}
              >
                <span className="zc-way-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">{ICONS[id]}</svg>
                </span>
                <b>{copy.talk.ways[id].name}</b>
                <span>{copy.talk.ways[id].line}</span>
              </motion.div>
            ))}
          </div>
          <p className="zc-under">{copy.talk.note}</p>
        </Reveal>

        {/* ── 3. connaître l'interface ────────────────────────────────── */}
        <Reveal as="section" className="zc-card zc-card-wide" data-tone={tone(3)} delay={0.03}>
          <h2>
            <span className="zc-num">3</span>
            {copy.panel.title}
          </h2>
          <div className="zc-ui">
            <div className="zc-ui-window">
              <div className="zc-ui-bar">
                <span className="zc-ui-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="zc-ui-url">zin — {ui.brand.toLowerCase()}</span>
              </div>
              <div className="zc-ui-body">
                {PANELS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`zc-ui-part zc-ui-${id}`}
                    data-on={part === id}
                    onClick={() => setPart(id)}
                    aria-pressed={part === id}
                  >
                    <span className="zc-ui-part-name">{copy.panel.parts[id].name}</span>
                    {id === "fil" ? (
                      <span className="zc-ui-chat">
                        <span className="zc-ui-greeting">{copy.panel.greeting}</span>
                        {copy.panel.items.fil.map((line) => (
                          <span key={line} className="zc-ui-line">
                            {line}
                          </span>
                        ))}
                        <span className="zc-ui-input">{copy.panel.placeholder}</span>
                      </span>
                    ) : (
                      <span className="zc-ui-list">
                        {copy.panel.items[id].map((item) => (
                          <span key={item}>
                            <span className="zc-ui-bullet" aria-hidden="true" />
                            {item}
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="zc-ui-explain">
              <p className="zc-ui-hint">{copy.panel.hint}</p>
              <p className="zc-ui-line-strong">{copy.panel.parts[part].name}</p>
              <p className="zc-ui-detail">{copy.panel.parts[part].line}</p>
            </div>
          </div>
        </Reveal>

        {/* ── 4. les modes et les outils ──────────────────────────────── */}
        <Reveal as="section" className="zc-card" data-tone={tone(4)} delay={0.04}>
          <h2>
            <span className="zc-num">4</span>
            {copy.modes.title}
          </h2>
          <ul className="zc-modes">
            {MODES.map((id) => (
              <li key={id}>
                <span className="zc-mode-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">{ICONS[id]}</svg>
                </span>
                <span className="zc-mode-text">
                  <b>{copy.modes.rows[id].name}</b>
                  <span>{copy.modes.rows[id].line}</span>
                </span>
                <Link href={MODE_LINK[id]} className="zc-mode-go" aria-label={copy.modes.rows[id].name}>
                  →
                </Link>
              </li>
            ))}
          </ul>
          <p className="zc-under">{copy.modes.note}</p>
        </Reveal>

        {/* ── 5. en cas de problème ───────────────────────────────────── */}
        <Reveal as="section" className="zc-card zc-card-wide" data-tone={tone(5)} delay={0.03}>
          <h2>
            <span className="zc-num">5</span>
            {copy.issues.title}
          </h2>
          <div className="zc-issues">
            {ISSUES.map((id) => (
              <div key={id} className="zc-issue">
                <span className="zc-issue-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">{ISSUE_GLYPH[id]}</svg>
                </span>
                <b>{copy.issues.cols[id].name}</b>
                <ul>
                  {copy.issues.cols[id].steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
                <Link className="zc-issue-go" href={ISSUE_LINK[id]}>
                  {GUIDE_COPY[lang].ui.ctaLink === "/diagnostic" ? "→" : "→"}
                </Link>
              </div>
            ))}
          </div>
        </Reveal>

        {/* ── la clé des sept couches ─────────────────────────────────── */}
        <Reveal as="section" className="zc-card zc-card-wide zc-key" delay={0.03}>
          <h2>{copy.key.title}</h2>
          <Stagger className="zc-key-list" gap={0.03}>
            {copy.key.rows.map((row, index) => (
              <motion.div key={row.id} variants={staggerChild} className="zc-key-row">
                <span className="zc-key-num">{index + 1}</span>
                <b>{row.name}</b>
                <span>{row.line}</span>
              </motion.div>
            ))}
          </Stagger>
        </Reveal>
      </div>

      {/* ── le pied de la fiche ────────────────────────────────────────── */}
      <Reveal as="section" className="zc-foot" delay={0.02}>
        <div className="zc-foot-cells">
          {ui.footer.map((line) => (
            <p key={line}>
              <span className="zc-star" aria-hidden="true">
                ✦
              </span>
              {line}
            </p>
          ))}
        </div>
        <p className="zc-honest">{ui.honest}</p>
        <div className="zc-ctas">
          <Link className="zc-cta" href={ui.ctaLink}>
            {ui.cta}
          </Link>
          <Link className="zc-ghost" href="/atlas">
            {lang === "fr" ? "La planche complète" : lang === "en" ? "The full sheet" : "اللوحة الكاملة"}
          </Link>
          <Link className="zc-ghost" href="/perimetre">
            {lang === "fr" ? "Le périmètre" : lang === "en" ? "The scope" : "النطاق"}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
