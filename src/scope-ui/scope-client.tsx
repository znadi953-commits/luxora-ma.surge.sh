"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { priceLine, serviceById } from "@/services/catalog";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { BRANCHES, countOf, itemsOf, QUESTIONS, STATUSES, type Status } from "@/scope/scope";
import { SCOPE_COPY } from "@/scope/copy";

import "./scope.css";

/* /perimetre — the scope of work, with the border drawn.
 *
 * The page answers the question a client is too polite to ask: "and what do you NOT do?". Three
 * states, colour-coded, and the money is traceable — a line that says "we do it" carries the offer
 * and the price from /services, because a scope without a price is a brochure.
 *
 * Every control does something: the three counters are the filters, the chips are the same filters,
 * and the copy button puts the six questions on the clipboard so they can be carried to a competitor.
 * A page that tells a client how to leave is the only page worth trusting on the subject.
 */

type Filter = Status | "all";

export function ScopeClient({ lang }: { lang: Lang }) {
  const copy = SCOPE_COPY[lang];
  const catalog = CATALOG_COPY[lang];
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState(false);

  const counts = useMemo(
    () => ({ in: countOf("in"), half: countOf("half"), out: countOf("out") }),
    [],
  );

  /* the branches that still have something to show under the current filter — an empty card is the
     one thing this page must never render */
  const shown = useMemo(
    () =>
      BRANCHES.map((branch) => ({ branch, items: itemsOf(branch, filter) })).filter(
        (entry) => entry.items.length > 0,
      ),
    [filter],
  );

  const offerLine = useCallback(
    (id: string | undefined) => {
      const service = id ? serviceById(id) : undefined;
      if (!service) return null;
      const words = catalog.offers[service.id];
      return { href: `/services#${service.id}`, label: words?.name ?? service.name, price: priceLine(service) };
    },
    [catalog],
  );

  const copyQuestions = useCallback(async () => {
    const text = QUESTIONS.map((id, index) => `${index + 1}. ${copy.questions[id]}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      /* no clipboard: the list is on screen and selectable, which is the point of a list */
      setCopied(false);
    }
  }, [copy.questions]);

  return (
    <main className="zsc-page">
      <Reveal as="section" className="zsc-head">
        <p className="zsc-eyebrow">{copy.ui.eyebrow}</p>
        <h1>{copy.ui.title}</h1>
        <p className="zsc-lead">{copy.ui.lead}</p>
      </Reveal>

      <Reveal as="section" className="zsc-filters" delay={0.04}>
        <p className="zsc-label" id="zsc-filter-label">
          {copy.ui.filtersLabel}
        </p>
        {/* the counters ARE the filters: a number you can press is a number you can check */}
        <div className="zsc-chips" role="group" aria-labelledby="zsc-filter-label">
          <button
            type="button"
            className="zsc-chip"
            data-on={filter === "all"}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            {copy.ui.all}
            <span>{counts.in + counts.half + counts.out}</span>
          </button>
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className="zsc-chip"
              data-status={status}
              data-on={filter === status}
              aria-pressed={filter === status}
              onClick={() => setFilter(status)}
            >
              {copy.statuses[status].label}
              <span>{counts[status]}</span>
            </button>
          ))}
        </div>
        <p className="zsc-summary" aria-live="polite">
          {copy.ui.summary(
            String(counts.in),
            String(counts.half),
            String(counts.out),
          )}
        </p>
      </Reveal>

      <Stagger className="zsc-grid" as="ul" gap={0.04} aria-label={copy.ui.eyebrow}>
        {shown.map(({ branch, items }) => (
          <motion.li key={branch.id} variants={staggerChild} className="zsc-branch" data-branch={branch.id}>
            <header className="zsc-branch-head">
              <h2>{copy.branches[branch.id].name}</h2>
              <p>{copy.branches[branch.id].line}</p>
              <span className="zsc-count">
                {copy.ui.items(String(items.length))}
              </span>
            </header>
            <ul className="zsc-lines">
              {items.map((item) => {
                const words = copy.items[item.id];
                const offer = offerLine(item.service);
                if (!words) return null;
                return (
                  <li key={item.id} className="zsc-line" data-status={item.status}>
                    <p className="zsc-line-top">
                      <span className="zsc-dot" aria-hidden="true" />
                      <span className="zsc-line-name">{words.name}</span>
                      <span className="zsc-state">{copy.statuses[item.status].label}</span>
                    </p>
                    {words.why ? <p className="zsc-why">{words.why}</p> : null}
                    {offer ? (
                      <p className="zsc-offer">
                        <span className="zsc-offer-k">{copy.ui.offersLabel}</span>
                        <Link href={offer.href}>{offer.label}</Link>
                        <span className="zsc-price">{offer.price}</span>
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </motion.li>
        ))}
      </Stagger>

      <Reveal as="section" className="zsc-questions" delay={0.03}>
        <h2>{copy.ui.questionsTitle}</h2>
        <p className="zsc-questions-lead">{copy.ui.questionsLead}</p>
        <ol className="zsc-question-list">
          {QUESTIONS.map((id) => (
            <li key={id}>{copy.questions[id]}</li>
          ))}
        </ol>
        <button type="button" className="zsc-cta" onClick={copyQuestions}>
          {copied ? copy.ui.copied : copy.ui.copyQuestions}
        </button>
      </Reveal>

      <Reveal as="section" className="zsc-foot" delay={0.02}>
        <p className="zsc-honest">{copy.ui.honest}</p>
        <div className="zsc-ctas">
          <Link className="zsc-cta" href="/services#demande">
            {copy.ui.ctaQuote}
          </Link>
          <Link className="zsc-ghost" href="/services">
            {copy.ui.ctaServices}
          </Link>
          <Link className="zsc-ghost" href="/sequence">
            {copy.ui.ctaSequence}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
