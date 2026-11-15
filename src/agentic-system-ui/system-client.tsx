"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { SYSTEM_CAPABILITIES, SYSTEM_CHECK_IDS, SYSTEM_GROUPS } from "@/agentic-system/catalog";
import type { SystemCheckResult, SystemInventory } from "@/agentic-system/checks";
import { SYSTEM_COPY } from "@/agentic-system/copy";
import { dirOf, useLang, type Lang } from "@/i18n/lang";

import "./system.css";

type Report = {
  ok: boolean;
  runId: string;
  at: string;
  ms: number;
  mode: "deterministic-no-model";
  passed: number;
  total: number;
  checks: SystemCheckResult[];
  inventory: SystemInventory;
};

export function SystemClient({ initialLang, inventory }: { initialLang: Lang; inventory: SystemInventory }) {
  const [lang] = useLang(initialLang);
  const copy = SYSTEM_COPY[lang];
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const run = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/system/check", { cache: "no-store" });
      const body = (await response.json()) as Report & { error?: string };
      if (!Array.isArray(body.checks)) throw new Error(body.error || `HTTP ${response.status}`);
      setReport(body);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(false);
    }
  }, [busy]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, [run]);

  const checkMap = useMemo(() => new Map((report?.checks ?? []).map((check) => [check.id, check])), [report]);
  const inventoryCards = [
    { value: SYSTEM_CAPABILITIES.length, label: copy.inventory.capabilities },
    { value: inventory.agentTools, label: copy.inventory.tools },
    { value: inventory.conversionRoutes, label: copy.inventory.routes },
    { value: inventory.mcpTools, label: copy.inventory.mcp },
  ];

  return (
    <main className="zsy-page" lang={lang} dir={dirOf(lang)}>
      <header className="zsy-head">
        <p className="zsy-kicker">{copy.kicker}</p>
        <h1>{copy.title} <span>{copy.accent}</span></h1>
        <p className="zsy-lead">{copy.lead}</p>
      </header>

      <ul className="zsy-inventory" aria-label={copy.mapTitle}>
        {inventoryCards.map((card) => (
          <li key={card.label}><strong dir="ltr">{card.value}</strong><span>{card.label}</span></li>
        ))}
      </ul>

      <section className="zsy-run" aria-labelledby="zsy-run-title">
        <div className="zsy-run-head">
          <div>
            <h2 id="zsy-run-title">{copy.runTitle}</h2>
            <p>{copy.runNote}</p>
          </div>
          <button type="button" className="zsy-button" onClick={() => void run()} disabled={busy}>
            {busy ? copy.running : report ? copy.rerun : copy.run}
          </button>
        </div>
        {busy ? <div className="zsy-progress" aria-hidden="true"><span /></div> : null}
        <div className="zsy-run-summary" aria-live="polite">
          {report ? (
            <>
              <strong data-ok={report.ok}>{copy.passed.replace("{passed}", String(report.passed)).replace("{total}", String(report.total))}</strong>
              <span>{copy.duration}: <bdi dir="ltr">{report.ms} ms</bdi></span>
              <span>{copy.runId}: <code dir="ltr">{report.runId}</code></span>
              <span>{copy.deterministic}</span>
              <time dateTime={report.at}>{new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "medium" }).format(new Date(report.at))}</time>
            </>
          ) : <span>{busy ? copy.running : copy.waiting}</span>}
          {error ? <strong className="zsy-error" role="alert">{error}</strong> : null}
        </div>

        <div className="zsy-check-grid">
          {SYSTEM_CHECK_IDS.map((id) => {
            const result = checkMap.get(id);
            return (
              <article className="zsy-check" key={id} data-ok={result ? result.ok : undefined}>
                <div className="zsy-check-title">
                  <span className="zsy-check-mark" aria-hidden="true">{result ? result.ok ? "✓" : "×" : "·"}</span>
                  <h3>{copy.checks[id].title}</h3>
                  {result ? <bdi dir="ltr">{result.ms} ms</bdi> : null}
                </div>
                <p>{copy.checks[id].note}</p>
                {result ? <p className="zsy-evidence" dir="ltr"><span>{copy.evidence}:</span> {result.evidence}</p> : null}
              </article>
            );
          })}
        </div>
      </section>

      <section className="zsy-map" aria-labelledby="zsy-map-title">
        <div className="zsy-section-head">
          <h2 id="zsy-map-title">{copy.mapTitle}</h2>
          <p>{copy.mapNote}</p>
        </div>
        {SYSTEM_GROUPS.map((groupId) => {
          const group = copy.groups[groupId];
          return (
            <section className="zsy-group" key={groupId}>
              <header><h3>{group.title}</h3><p>{group.note}</p></header>
              <div className="zsy-card-grid">
                {SYSTEM_CAPABILITIES.filter((capability) => capability.group === groupId).map((capability) => {
                  const card = copy.capabilities[capability.id];
                  return (
                    <article className="zsy-card" key={capability.id} data-state={capability.state}>
                      <div className="zsy-card-top">
                        <span className="zsy-state">{copy.states[capability.state]}</span>
                        <Link href={capability.href}>{copy.open} ↗</Link>
                      </div>
                      <h4>{card.title}</h4>
                      <p>{card.body}</p>
                      <p className="zsy-limit">{card.limit}</p>
                      <div className="zsy-sources">
                        {capability.evidence.map((path) => <code dir="ltr" key={path}>{path}</code>)}
                      </div>
                      {capability.checks.length ? (
                        <div className="zsy-card-probes">
                          {capability.checks.map((id) => {
                            const result = checkMap.get(id);
                            return <span key={id} data-ok={result?.ok}>{result ? result.ok ? "✓" : "×" : "·"} {copy.checks[id].title}</span>;
                          })}
                        </div>
                      ) : <p className="zsy-no-probe">{copy.noPublicProbe}</p>}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </section>

      <section className="zsy-roadmap" aria-labelledby="zsy-roadmap-title">
        <h2 id="zsy-roadmap-title">{copy.roadmapTitle}</h2>
        <div className="zsy-phase-grid">
          {copy.phases.map((phase) => (
            <article key={phase.title}><span>{phase.state}</span><h3>{phase.title}</h3><p>{phase.body}</p></article>
          ))}
        </div>
      </section>

      <section className="zsy-limits" aria-labelledby="zsy-limits-title">
        <h2 id="zsy-limits-title">{copy.limitsTitle}</h2>
        <ul>{copy.limits.map((line) => <li key={line}>{line}</li>)}</ul>
      </section>
    </main>
  );
}
