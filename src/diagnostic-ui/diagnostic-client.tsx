"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import type { Lang } from "@/i18n/lang";
import { Reveal } from "@/motion-ui/motion-kit";
import { DIAGNOSTIC_COPY } from "@/diagnostic/copy";
import { FIXES } from "@/diagnostic/fixes";
import type { Report } from "@/diagnostic/types";

import { LayerScene } from "./layer-scene";
import "./diagnostic.css";

/* /diagnostic — une adresse, trois agents, un rapport qu'on peut envoyer à qui décide.
 *
 * Le formulaire ne cache rien : on tape une adresse, on appuie, et les trois agents s'allument dans
 * l'ordre où ils travaillent. Le premier lit, le deuxième juge, le troisième écrit. Si la page ne
 * répond pas, il n'y a pas de rapport vide — il y a un message, et il dit ce qui s'est passé.
 *
 * Le diagramme 3D et les constats viennent du même objet `report` : une seule source, donc aucune
 * chance qu'un point rouge du dessin ne corresponde à aucune ligne du texte.
 */

type Phase = "idle" | "running" | "done" | "error";
type Problem = "bad" | "down" | "slow" | "wait" | "unknown";

export function DiagnosticClient({ lang }: { lang: Lang }) {
  const copy = DIAGNOSTIC_COPY[lang];
  const ui = copy.ui;

  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const run = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const target = value.trim();
      if (!target || phase === "running") return;
      setPhase("running");
      setProblem(null);
      setReport(null);
      setStage(1);

      try {
        const response = await fetch(`/api/diagnostic?url=${encodeURIComponent(target)}&lang=${lang}`, {
          headers: { accept: "application/json" },
        });
        const payload = (await response.json()) as { ok: boolean; code?: string; report?: Report };
        if (!response.ok || !payload.ok || !payload.report) {
          setProblem((payload.code as Problem) ?? "unknown");
          setPhase("error");
          setStage(0);
          return;
        }
        setReport(payload.report);
        setStage(2);
        later(() => setStage(3), 420);
        later(() => setPhase("done"), 760);
      } catch {
        setProblem("down");
        setPhase("error");
        setStage(0);
      }
    },
    [lang, phase, value],
  );

  const asText = (rule: keyof typeof copy.rules) => {
    const words = copy.rules[rule];
    const snippets = FIXES[rule] ?? [];
    return `${words.title}\n\n${ui.fixLabel}: ${words.fix}\n\n${snippets.map((snippet) => `# ${snippet.label}\n${snippet.code}`).join("\n\n")}`;
  };

  const copyFix = async (rule: keyof typeof copy.rules) => {
    try {
      await navigator.clipboard.writeText(asText(rule));
      setCopied(String(rule));
      window.setTimeout(() => setCopied(null), 2400);
    } catch {
      setCopied(null);
    }
  };

  const message =
    problem === "bad" || problem === "unknown"
      ? ui.errorBad
      : problem === "slow"
        ? ui.errorDown
        : problem === "wait"
          ? ui.errorWait
          : problem === "down"
            ? ui.errorDown
            : "";

  const encoded = report ? encodeURIComponent(report.url) : "";

  return (
    <main className="zg-page">
      <Reveal as="section" className="zg-head">
        <p className="zg-eyebrow">{ui.eyebrow}</p>
        <h1>{ui.title}</h1>
        <p className="zg-lead">{ui.lead}</p>
      </Reveal>

      <Reveal as="section" className="zg-form-block" delay={0.03}>
        <form className="zg-form" onSubmit={run}>
          <label className="zg-field">
            <span>{ui.urlLabel}</span>
            <input
              type="text"
              inputMode="url"
              autoComplete="url"
              placeholder={ui.placeholder}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
              dir="ltr"
            />
          </label>
          <button type="submit" className="zg-run" disabled={phase === "running"}>
            {phase === "running" ? ui.running : report ? ui.again : ui.run}
          </button>
        </form>
        {phase === "error" && message ? (
          <p className="zg-problem" role="alert">
            <b>{problem === "bad" || problem === "unknown" ? ui.errorName : ui.errorDown}</b> {message}
          </p>
        ) : null}
        <p className="zg-method">{ui.method}</p>
      </Reveal>

      {/* Les trois agents sont dans le HTML dès le premier octet : un visiteur qui n'a pas encore
          appuyé doit pouvoir lire ce que la machine va faire, et dans quel ordre. */}
      <ol className="zg-agents" aria-live="polite">
          {ui.agents.map((agent, index) => {
            const state = stage === 0 ? "idle" : stage > index ? "done" : stage === index ? "running" : "idle";
            return (
              <li key={agent.name} className="zg-agent" data-state={state}>
                <span className="zg-agent-dot" aria-hidden />
                <span className="zg-agent-name">{agent.name}</span>
                <span className="zg-agent-state">{ui.states[state as "idle" | "running" | "done"]}</span>
                <span className="zg-agent-line">{agent.line}</span>
              </li>
            );
          })}
      </ol>

      {report ? (
        <>
          <section className="zg-score" aria-label={ui.scoreTitle}>
            <div className="zg-score-total">
              <span className="zg-score-num">{report.score.total}</span>
              <span className="zg-score-cap">{ui.scoreTotal}</span>
              <span className="zg-score-raw">
                {ui.outOf(String(report.score.total))} ·{" "}
                {ui.summary(
                  String(report.counts.critical),
                  String(report.counts.high),
                  String(report.counts.medium),
                  String(report.counts.low),
                )}
              </span>
            </div>
            {(
              [
                [ui.scoreSecurity, report.score.security],
                [ui.scoreContent, report.score.content],
                [ui.scorePerformance, report.score.performance],
              ] as [string, number][]
            ).map(([label, score]) => (
              <div className="zg-bar" key={label} data-tone={score < 50 ? "bad" : score < 75 ? "warn" : "ok"}>
                <span className="zg-bar-label">{label}</span>
                <span className="zg-bar-track">
                  <span className="zg-bar-fill" style={{ width: `${Math.max(2, score)}%` }} />
                </span>
                <span className="zg-bar-num">{score}</span>
              </div>
            ))}
          </section>

          <section className="zg-diagram" aria-label={ui.diagramTitle}>
            <h2>{ui.diagramTitle}</h2>
            <p className="zg-diagram-lead">{ui.diagramLead}</p>
            <LayerScene report={report} copy={copy} />
          </section>

          <section className="zg-facts" aria-label={ui.factsTitle}>
            <h2>{ui.factsTitle}</h2>
            <dl className="zg-fact-list">
              <div>
                <dt>{ui.facts.status}</dt>
                <dd>
                  {report.facts.status} · {report.url}
                </dd>
              </div>
              <div>
                <dt>{ui.facts.ttfb}</dt>
                <dd>
                  {report.facts.ms} ms · {Math.round(report.facts.bytes / 1024)} Ko
                </dd>
              </div>
              <div>
                <dt>{ui.facts.title}</dt>
                <dd>{report.facts.title || "—"}</dd>
              </div>
              <div>
                <dt>{ui.facts.images}</dt>
                <dd>
                  {report.facts.images.total} · {report.facts.images.noAlt} / alt
                </dd>
              </div>
              <div>
                <dt>{ui.facts.videos}</dt>
                <dd>
                  {report.facts.videos.tags + report.facts.videos.embeds} · {report.facts.videos.tracks} / track
                </dd>
              </div>
              <div>
                <dt>{ui.facts.scripts}</dt>
                <dd>
                  {report.facts.scripts.total} · {report.facts.scripts.thirdParty} tiers
                </dd>
              </div>
              <div>
                <dt>{ui.facts.robots(report.facts.robots ? String(report.facts.robots) : "—")}</dt>
                <dd>{ui.facts.sitemap(report.facts.sitemap ? String(report.facts.sitemap) : "—")}</dd>
              </div>
            </dl>
          </section>

          <section className="zg-findings" aria-label={ui.findingsTitle}>
            <h2>{ui.findingsTitle}</h2>
            {report.findings.length === 0 ? (
              <p className="zg-clean">{ui.clean}</p>
            ) : (
              <ul className="zg-list">
                {report.findings.map((item) => {
                  const words = copy.rules[item.rule];
                  const snippets = FIXES[item.rule] ?? [];
                  return (
                    <li key={item.rule} className="zg-finding" data-severity={item.severity}>
                      <div className="zg-finding-top">
                        <span className="zg-sev">{ui.severity[item.severity]}</span>
                        <span className="zg-area">{ui.area[item.area]}</span>
                        <h3>{words.title}</h3>
                      </div>
                      <p className="zg-kv">
                        <span>{ui.whereLabel}</span> {item.where}
                      </p>
                      <p className="zg-kv">
                        <span>{ui.evidenceLabel}</span> {item.evidence}
                      </p>
                      <p className="zg-fix">
                        <span>{ui.fixLabel}</span> {words.fix}
                      </p>
                      {snippets.length ? (
                        <div className="zg-code-block">
                          {snippets.slice(0, 2).map((snippet) => (
                            <div key={snippet.label}>
                              <p className="zg-code-label">{snippet.label}</p>
                              <pre className="zg-code">{snippet.code}</pre>
                            </div>
                          ))}
                          <button type="button" className="zg-copy" onClick={() => copyFix(item.rule)}>
                            {copied === String(item.rule) ? ui.copied : ui.copyFix}
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="zg-exports" aria-label={ui.downloadPdf}>
            <div className="zg-export-row">
              <a className="zg-cta" href={`/api/diagnostic/pdf?url=${encoded}&lang=${lang}`}>
                {ui.downloadPdf}
              </a>
              <a className="zg-ghost" href={`/api/diagnostic/script?url=${encoded}`}>
                {ui.downloadScript}
              </a>
            </div>
            <p className="zg-note">{ui.pdfNote}</p>
            <p className="zg-note">{ui.scriptNote}</p>
          </section>
        </>
      ) : null}

      <Reveal as="section" className="zg-foot" delay={0.02}>
        <p className="zg-honest">{ui.honest}</p>
        <div className="zg-ctas">
          <Link className="zg-cta" href="/services#demande">
            {ui.offerCta}
          </Link>
          <Link className="zg-ghost" href="/services#app">
            {ui.offerLink}
          </Link>
          <Link className="zg-ghost" href="/perimetre">
            {ui.scopeLink}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
