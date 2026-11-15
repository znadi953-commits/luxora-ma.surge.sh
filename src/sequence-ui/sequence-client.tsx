"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import {
  emailsFor,
  GOALS,
  MINUTES,
  minutesFor,
  onPath,
  REFUSALS,
  STAGES,
  TOTAL_EMAILS,
  type EmailId,
  type GoalId,
} from "@/sequence/blueprint";
import { SEQ_COPY } from "@/sequence/copy";

import "./sequence.css";

/* /sequence — the funnel map, rebuilt as something you can actually use.
 *
 * The original is a picture: eighteen circles, dashed arrows, no prices, no limits. This is the same
 * structure as a board you can drive — pick a goal and the path lights; click an e-mail and read the
 * brief you would otherwise have to invent. Every control on the page does something, because a
 * diagram whose buttons do nothing is a poster.
 *
 * Three things it will not do, on purpose: no invented percentages, no "fear factor", no pixel. The
 * refusals are on the page with their reason — hiding them would make the rest of the map a sales
 * pitch instead of a plan.
 */

export function SequenceClient({ lang }: { lang: Lang }) {
  const copy = SEQ_COPY[lang];
  const [goal, setGoal] = useState<GoalId>("vente");
  const [picked, setPicked] = useState<EmailId>("welcome");
  const [showRefusals, setShowRefusals] = useState(false);
  const [copied, setCopied] = useState(false);

  const digits = useMemo(() => new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-MA"), [lang]);

  const onPathEmails = useMemo(() => emailsFor(goal), [goal]);
  const minutes = useMemo(() => minutesFor(goal), [goal]);
  const hours = useMemo(() => digits.format(Math.round((minutes / 60) * 10) / 10), [digits, minutes]);
  const offPathCount = TOTAL_EMAILS - onPathEmails.length;

  const stageOf = useMemo(
    () => STAGES.find((stage) => stage.emails.includes(picked)) ?? STAGES[0]!,
    [picked],
  );
  const emailWords = copy.emails[picked];

  const chooseGoal = useCallback(
    (id: GoalId) => {
      setGoal(id);
      /* the picked e-mail may not be on the new path — move the reader to the first one that is */
      const first = emailsFor(id)[0];
      if (first && !emailsFor(id).includes(picked)) setPicked(first);
      setCopied(false);
    },
    [picked],
  );

  const pick = useCallback((id: EmailId) => {
    setPicked(id);
    setCopied(false);
  }, []);

  const copyBrief = useCallback(async () => {
    const text = `${emailWords.name}\n${emailWords.says}\n${emailWords.brief}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      /* no clipboard permission: the brief is on screen and readable, which is the point */
      setCopied(false);
    }
  }, [emailWords]);

  return (
    <main className="zsq-page">
      <Reveal as="section" className="zsq-head">
        <p className="zsq-eyebrow">{copy.ui.eyebrow}</p>
        <h1>{copy.ui.title}</h1>
        <p className="zsq-lead">{copy.ui.lead}</p>
      </Reveal>

      <Reveal as="section" className="zsq-goals" delay={0.05}>
        <p className="zsq-label" id="zsq-goals-label">
          {copy.ui.goalsLabel}
        </p>
        <div className="zsq-goal-row" role="group" aria-labelledby="zsq-goals-label">
          {GOALS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="zsq-goal"
              aria-pressed={goal === entry.id}
              data-on={goal === entry.id}
              onClick={() => chooseGoal(entry.id)}
            >
              <b>{copy.goals[entry.id].name}</b>
              <span>{copy.goals[entry.id].note}</span>
            </button>
          ))}
        </div>
        <div className="zsq-tally" aria-live="polite">
          <span>
            <b>{digits.format(onPathEmails.length)}</b> {copy.ui.pathEmails}
          </span>
          <span>
            <b>{hours}</b> {copy.ui.pathHours}
          </span>
          <span className="zsq-tally-dim">
            {digits.format(offPathCount)} {copy.ui.offPath}
          </span>
          <span className="zsq-tally-hint">{copy.ui.goalHint}</span>
        </div>
      </Reveal>

      <Stagger className="zsq-board" as="ol" gap={0.05} aria-label={copy.ui.boardLabel}>
        {STAGES.map((stage, index) => {
          const lit = onPath(goal, stage.id);
          const words = copy.stages[stage.id];
          return (
            <motion.li
              key={stage.id}
              variants={staggerChild}
              className="zsq-stage"
              data-off={!lit}
              data-lane={stage.lane}
              data-money={GOALS.find((entry) => entry.id === goal)?.money.includes(stage.id) ? "1" : "0"}
            >
              <div className="zsq-stage-top">
                <span className="zsq-num" aria-hidden="true">
                  {index + 1}
                </span>
                <h2>{words.name}</h2>
              </div>
              <p className="zsq-trigger">
                <span className="zsq-k">{copy.ui.needsLabel}</span> {words.trigger}
              </p>
              <p className="zsq-note">{words.note}</p>
              <ul className="zsq-mails">
                {stage.emails.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      className="zsq-mail"
                      aria-pressed={picked === id}
                      data-on={picked === id}
                      onClick={() => pick(id)}
                    >
                      <span className="zsq-mail-name">{copy.emails[id].name}</span>
                      <span className="zsq-mail-min">{copy.ui.minutes(digits.format(MINUTES[id]))}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="zsq-build" data-build={stage.needs}>
                <b>{copy.build[stage.needs].label}</b>
              </p>
            </motion.li>
          );
        })}
      </Stagger>

      <Reveal as="section" className="zsq-detail" delay={0.04} aria-live="polite">
        <p className="zsq-eyebrow">{copy.ui.detailLabel}</p>
        <h2>{emailWords.name}</h2>
        <p className="zsq-detail-stage">
          {copy.stages[stageOf.id].name} · {copy.ui.minutes(digits.format(MINUTES[picked]))}
        </p>
        <p className="zsq-k">{copy.ui.saysLabel}</p>
        <p className="zsq-detail-says">{emailWords.says}</p>
        <p className="zsq-k">{copy.ui.briefLabel}</p>
        <p className="zsq-detail-brief">{emailWords.brief}</p>
        <div className="zsq-detail-actions">
          <button type="button" className="zsq-cta" onClick={copyBrief}>
            {copied ? copy.ui.copied : copy.ui.copyBrief}
          </button>
          <span className="zsq-detail-build">{copy.build[stageOf.needs].note}</span>
        </div>
      </Reveal>

      <Reveal as="section" className="zsq-refused" delay={0.03}>
        <button
          type="button"
          className="zsq-ghost"
          aria-expanded={showRefusals}
          onClick={() => setShowRefusals((open) => !open)}
        >
          {showRefusals ? copy.ui.refusedHide : copy.ui.refusedToggle(digits.format(REFUSALS.length))}
        </button>
        {/* rendered on the server and only hidden: the refusal is the honest half of the page, and a
            crawler or a browser without JavaScript has to be able to read it too */}
        <div className="zsq-refused-body" hidden={!showRefusals}>
          <h2>{copy.ui.refusedTitle}</h2>
          <p className="zsq-refused-lead">{copy.ui.refusedLead}</p>
          <ul className="zsq-refused-list">
            {REFUSALS.map((entry) => (
              <li key={entry.id}>
                <p className="zsq-refused-name">{copy.refusals[entry.id].name}</p>
                <p className="zsq-refused-from">
                  {copy.ui.refusedFrom} : {entry.from}
                </p>
                <p className="zsq-refused-why">{copy.refusals[entry.id].why}</p>
              </li>
            ))}
          </ul>
        </div>
      </Reveal>

      <Reveal as="section" className="zsq-foot" delay={0.02}>
        <p className="zsq-honest">{copy.ui.honest}</p>
        <div className="zsq-ctas">
          <Link className="zsq-cta" href="/services#campaign">
            {copy.ui.ctaOffer}
          </Link>
          <Link className="zsq-ghost" href="/services#demande">
            {copy.ui.ctaQuote}
          </Link>
          <Link className="zsq-ghost" href="/campaign">
            {copy.ui.ctaTool}
          </Link>
        </div>
        <p className="zsq-count">
          {copy.ui.totalLabel(digits.format(TOTAL_EMAILS), digits.format(STAGES.length))}
        </p>
      </Reveal>
    </main>
  );
}
