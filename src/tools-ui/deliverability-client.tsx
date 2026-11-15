"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { motion, Reveal, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import type { Report } from "@/tools/deliverability";
import { DELIVER_COPY } from "@/tools/deliverability-copy";

import "./tools.css";

/* /delivrabilite — the four records, read the way a receiving server reads them.
 *
 * The rule of this page: it reads, it does not promise. A DNS tool that says "your e-mails will land
 * in the inbox" is showing you a screenshot, not a measurement — so the four findings are printed
 * with the raw record next to them, and the paragraph at the bottom says what DNS cannot see.
 *
 * The form is real: it calls /api/deliverability, which does the lookups on our server, and every
 * state (empty domain, bad domain, rate limit, nothing found) has its own sentence on screen.
 */

type Answer = { ok: boolean; report?: Report; cached?: boolean; empty?: boolean; error?: string };

const LEVELS = ["ok", "warn", "bad"] as const;

export function DeliverabilityClient({ lang, initial }: { lang: Lang; initial?: string }) {
  const copy = DELIVER_COPY[lang];
  const [domain, setDomain] = useState(initial ?? "");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const read = useCallback(async () => {
    const value = domain.trim();
    if (!value) {
      setAnswer({ ok: false, error: copy.ui.errorDefault });
      return;
    }
    setBusy(true);
    setAnswer(null);
    try {
      const response = await fetch(`/api/deliverability?domain=${encodeURIComponent(value)}`);
      const body = (await response.json()) as Answer;
      setAnswer(response.ok ? body : { ok: false, error: body.error ?? copy.ui.errorDefault });
    } catch {
      setAnswer({ ok: false, error: copy.ui.errorDefault });
    } finally {
      setBusy(false);
    }
  }, [copy.ui.errorDefault, domain]);

  const report = answer?.report;

  const reportText = useMemo(() => {
    if (!report) return "";
    const lines = report.findings.map((finding) => {
      const words = copy.checks[finding.id];
      return `- ${words.name} : ${copy.levels[finding.level]} — ${finding.found || copy.ui.nothing}`;
    });
    return [`${report.domain} — ${copy.ui.verdict(String(report.ok), String(report.total))}`, ...lines, copy.ui.tried(report.tried.join(", "))].join("\n");
  }, [copy, report]);

  const copyReport = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }, [reportText]);

  return (
    <main className="zt-page">
      <Reveal as="section" className="zt-head">
        <p className="zt-eyebrow">{copy.ui.eyebrow}</p>
        <h1>{copy.ui.title}</h1>
        <p className="zt-lead">{copy.ui.lead}</p>
      </Reveal>

      <Reveal as="section" className="zt-form" delay={0.04}>
        <form
          className="zt-form-row"
          onSubmit={(event) => {
            event.preventDefault();
            void read();
          }}
        >
          <label className="zt-sr" htmlFor="zt-domain">
            {copy.ui.placeholder}
          </label>
          <input
            id="zt-domain"
            className="zt-input"
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            placeholder={copy.ui.placeholder}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="zt-cta" type="submit" disabled={busy}>
            {busy ? copy.ui.checking : copy.ui.check}
          </button>
        </form>
        {answer?.error ? <p className="zt-error">{answer.error}</p> : null}
        {answer?.empty ? <p className="zt-error">{copy.ui.empty}</p> : null}
      </Reveal>

      {report ? (
        <>
          <Reveal as="section" className="zt-verdict" delay={0.02} aria-live="polite">
            <p className="zt-verdict-line">
              <b>{report.domain}</b> · {copy.ui.verdict(String(report.ok), String(report.total))}
            </p>
            <div className="zt-dots" aria-hidden="true">
              {LEVELS.map((level) => (
                <span key={level} className="zt-dot" data-level={level} data-count={report.findings.filter((finding) => finding.level === level).length} />
              ))}
            </div>
            <button type="button" className="zt-ghost" onClick={copyReport}>
              {copied ? copy.ui.copied : copy.ui.copyReport}
            </button>
          </Reveal>

          <Stagger className="zt-cards" as="ul" gap={0.05}>
            {report.findings.map((finding) => {
              const words = copy.checks[finding.id];
              return (
                <motion.li key={finding.id} variants={staggerChild} className="zt-card" data-level={finding.level}>
                  <header className="zt-card-head">
                    <h2>{words.name}</h2>
                    <span className="zt-level">{copy.levels[finding.level]}</span>
                  </header>
                  <p className="zt-k">{copy.ui.whatWeRead}</p>
                  <p className="zt-what">{words.what}</p>
                  <p className="zt-k">{copy.ui.whatWeFound}</p>
                  <p className="zt-record">{finding.found || copy.ui.nothing}</p>
                  <p className="zt-advice">{words.advice[finding.level]}</p>
                </motion.li>
              );
            })}
          </Stagger>

          {report.tried.length ? <p className="zt-tried">{copy.ui.tried(report.tried.join(", "))}</p> : null}
        </>
      ) : null}

      <Reveal as="section" className="zt-foot" delay={0.02}>
        <p className="zt-honest">{copy.ui.honest}</p>
        <div className="zt-ctas">
          <Link className="zt-cta" href="/services#campaign">
            {copy.ui.ctaCampaign}
          </Link>
          <Link className="zt-ghost" href="/caracteres">
            {copy.ui.ctaCharacters}
          </Link>
          <Link className="zt-ghost" href="/perimetre">
            {copy.ui.ctaScope}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
