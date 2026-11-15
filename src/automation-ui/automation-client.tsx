"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { AUTOMATION_COPY } from "@/automation/copy";
import { CASES, DEMO_COUNT, LAYERS, QUESTIONS, REFUSALS, TOTAL_COUNT } from "@/automation/automation";
import { FlowCanvas } from "./flow-canvas";

import "./automation.css";

/* /automatisation — the switch is the whole page.
 *
 * Every screenshot a client sends shows two layers: something fires, something happens. That works,
 * once, on a laptop, in front of a camera. Pressing "production" adds the five layers nobody draws —
 * the error branch, the idempotency key, the alert, the watchdog on silence, the cost per run, the
 * human gate — and the drawing stops being a demo.
 *
 * The control is a real switch with two states and a live count, because a diagram you cannot press
 * is a poster, and the difference between the two states is the only sales argument on this page.
 */

type Mode = "demo" | "prod";

export function AutomationClient({ lang }: { lang: Lang }) {
  const copy = AUTOMATION_COPY[lang];
  const [mode, setMode] = useState<Mode>("prod");
  const [copied, setCopied] = useState(false);

  const digits = useMemo(() => new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-MA"), [lang]);
  const here = mode === "demo" ? DEMO_COUNT : TOTAL_COUNT;

  const copyQuestions = useCallback(async () => {
    const text = QUESTIONS.map((id, index) => `${index + 1}. ${copy.questions[id]}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }, [copy.questions]);

  return (
    <main className="za-page">
      <Reveal as="section" className="za-head">
        <p className="za-eyebrow">{copy.ui.eyebrow}</p>
        <h1>{copy.ui.title}</h1>
        <p className="za-lead">{copy.ui.lead}</p>
      </Reveal>

      <Reveal as="section" className="za-switch" delay={0.04}>
        <p className="za-label" id="za-mode-label">
          {copy.ui.modeLabel}
        </p>
        <div className="za-switch-row" role="group" aria-labelledby="za-mode-label">
          <button type="button" className="za-mode" data-on={mode === "demo"} aria-pressed={mode === "demo"} onClick={() => setMode("demo")}>
            {copy.ui.demo}
          </button>
          <button type="button" className="za-mode" data-on={mode === "prod"} aria-pressed={mode === "prod"} onClick={() => setMode("prod")}>
            {copy.ui.production}
          </button>
        </div>
        <p className="za-note" aria-live="polite">
          <b>{copy.ui.tally(digits.format(here), digits.format(TOTAL_COUNT))}</b> ·{" "}
          {mode === "demo" ? copy.ui.demoNote : copy.ui.productionNote}
        </p>
      </Reveal>

      <Stagger className="za-ladder" as="ol" gap={0.04} aria-label={copy.ui.modeLabel}>
        {LAYERS.map((layer, index) => {
          const words = copy.layers[layer.id];
          const present = mode === "prod" || layer.inDemo;
          return (
            <motion.li key={layer.id} variants={staggerChild} className="za-layer" data-present={present} data-core={layer.inDemo}>
              <div className="za-layer-top">
                <span className="za-num" aria-hidden="true">
                  {index + 1}
                </span>
                <h2>{words.name}</h2>
                <span className="za-state">{present ? copy.ui.whatItDoes : copy.ui.absent}</span>
              </div>
              <p className="za-line">{words.line}</p>
              {present ? (
                <>
                  <p className="za-k">{copy.ui.howYouKnow}</p>
                  <p className="za-signal">{words.signal}</p>
                </>
              ) : null}
              {/* always served: "what breaks without this layer" is the argument of the page, so it is
                  in the markup in both modes — loud when the layer is missing, quiet when it is there */}
              <p className={present ? "za-k" : "za-k za-k-bad"}>{copy.ui.whatBreaks}</p>
              <p className="za-missing" data-absent={!present}>
                {words.missing}
              </p>
            </motion.li>
          );
        })}
      </Stagger>

      {/* The row of tiles every screenshot shows, built in front of the reader — and the four rails
          that run underneath it once the same workflow is real. The mode above drives it too: in the
          demo the chain loses its human gate, and the rails have nothing to attach to. */}
      <Reveal as="section" className="za-flowbuild" delay={0.03}>
        <h2>{copy.ui.flowTitle}</h2>
        <p className="za-cases-lead">{copy.ui.flowLead}</p>
        <FlowCanvas lang={lang} mode={mode} />
      </Reveal>

      <Reveal as="section" className="za-cases" delay={0.03}>
        <h2>{copy.ui.casesTitle}</h2>
        <p className="za-cases-lead">{copy.ui.casesLead}</p>
        <ul className="za-case-list">
          {CASES.map((entry) => {
            const words = copy.cases[entry.id];
            return (
              <li key={entry.id} className="za-case">
                <h3>{words.name}</h3>
                <p className="za-k">{copy.ui.caseFlow}</p>
                <p className="za-flow">{words.flow}</p>
                <p className="za-k">{copy.ui.caseNeeds}</p>
                <p className="za-small">{words.needs}</p>
                <p className="za-k">{copy.ui.caseWhere}</p>
                <p className="za-small">{words.where}</p>
                <p className="za-k za-k-bad">{copy.ui.caseBreaks}</p>
                <p className="za-small">{words.breaks}</p>
              </li>
            );
          })}
        </ul>
      </Reveal>

      <Reveal as="section" className="za-questions" delay={0.02}>
        <h2>{copy.ui.questionsTitle}</h2>
        <p className="za-questions-lead">{copy.ui.questionsLead}</p>
        <ol className="za-question-list">
          {QUESTIONS.map((id) => (
            <li key={id}>{copy.questions[id]}</li>
          ))}
        </ol>
        <button type="button" className="za-cta" onClick={copyQuestions}>
          {copied ? copy.ui.copied : copy.ui.copyQuestions}
        </button>
      </Reveal>

      <Reveal as="section" className="za-refused" delay={0.02}>
        <h2>{copy.ui.refusalTitle}</h2>
        <p className="za-questions-lead">{copy.ui.refusalLead}</p>
        <ul className="za-refused-list">
          {REFUSALS.map((entry) => (
            <li key={entry.id}>
              <p className="za-refused-name">{copy.refusals[entry.id].name}</p>
              <p className="za-why">{copy.refusals[entry.id].why}</p>
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal as="section" className="za-foot" delay={0.02}>
        <p className="za-honest">{copy.ui.honest}</p>
        <div className="za-ctas">
          <Link className="za-cta" href="/services#demande">
            {copy.ui.ctaQuote}
          </Link>
          <Link className="za-ghost" href="/services#app">
            {copy.ui.ctaOffer}
          </Link>
          <Link className="za-ghost" href="/perimetre">
            {copy.ui.ctaScope}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
