"use client";

import { useCallback, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { ATELIER_COPY } from "@/atelier/copy";
import { KINDS, type AtelierRun, type Kind, type Mission } from "@/atelier/types";

import { AtelierBoard } from "./board";

import "./atelier.css";
import "./board.css";

/* Le client de l'atelier — un formulaire, sept étapes, et le rapport.
 *
 * Rien n'est simulé ici : le formulaire poste à /api/atelier, qui rend la course réelle (sources lues,
 * notes calculées, missions construites). Le mode « planifier » ne coûte rien ; « exécuter » demande
 * un compte, et la réponse porte le prix annoncé. Ce composant ne connaît ni clé ni modèle.
 */

type Reply = { mode: "plan" | "execute"; run: AtelierRun; estimate: { seconds: number; tokens: string } };

const STATE_GLYPH: Record<string, string> = {
  attente: "·",
  encours: "…",
  fait: "✓",
  rate: "✕",
  saute: "–",
  planifiee: "·",
  faite: "✓",
  ratee: "✕",
  passe: "→",
};

function MissionRow({ mission, copy }: { mission: Mission; copy: (typeof ATELIER_COPY)[Lang] }) {
  const where = mission.mode === "handoff" ? copy.result.handed : `${copy.result.tool} · ${mission.tool}`;
  return (
    <li className="zat-mission" data-state={mission.state}>
      <span className="zat-mission-state" aria-hidden="true">{STATE_GLYPH[mission.state] ?? "·"}</span>
      <div>
        <p className="zat-mission-id">
          <b>{mission.id}</b> <span className="zat-mission-kind">{copy.kinds[mission.kind]}</span>
        </p>
        <p className="zat-mission-meta">
          {where} · {copy.result.needs} {mission.needs} s
          {mission.costs.length ? ` · ${copy.result.costs} ${mission.costs.join(", ")}` : ""}
        </p>
        {mission.summary ? <p className="zat-mission-sum">{mission.summary}</p> : null}
        {mission.artifact?.url ? (
          <a className="zat-out" href={mission.artifact.url} target="_blank" rel="noreferrer">
            {mission.artifact.url}
          </a>
        ) : null}
        {mission.artifact?.html ? (
          <details className="zat-html">
            <summary>{`${Math.round(mission.artifact.html.length / 1024)} Ko de HTML`}</summary>
            <pre>{mission.artifact.html.slice(0, 1_200)}</pre>
          </details>
        ) : null}
      </div>
    </li>
  );
}

export function AtelierClient({ lang }: { lang: Lang }) {
  const copy = ATELIER_COPY[lang];
  const [topic, setTopic] = useState("");
  const [goal, setGoal] = useState("");
  const [kinds, setKinds] = useState<Kind[]>(["text", "site"]);
  const [minutes, setMinutes] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const [copied, setCopied] = useState(false);
  const reportRef = useRef<HTMLPreElement | null>(null);

  const toggle = (kind: Kind) =>
    setKinds((current) => (current.includes(kind) ? current.filter((entry) => entry !== kind) : [...current, kind]));

  const send = useCallback(
    async (execute: boolean) => {
      if (topic.trim().length < 3) {
        setError(`${copy.form.topic} : 3 ${lang === "fr" ? "caractères au moins" : lang === "ar" ? "أحرف على الأقل" : "characters at least"}`);
        return;
      }
      setBusy(true);
      setError("");
      try {
        const response = await fetch("/api/atelier", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ topic, goal, kinds, minutes, execute }),
        });
        const data = (await response.json()) as Reply & { error?: string };
        if (!response.ok || data.error) {
          /* a failed run never wipes the plan that worked: the person keeps the sources, the notes
             and the missions on screen while reading why the costly half said no */
          setError(data.error ?? `HTTP ${response.status}`);
        } else {
          setReply(data);
        }
      } catch (caught) {
        setError((caught as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [topic, goal, kinds, minutes, lang, copy.form.topic],
  );

  const copyReport = async () => {
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply.run.report);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    } catch {
      reportRef.current?.focus();
    }
  };

  const download = () => {
    if (!reply) return;
    const blob = new Blob([reply.run.report], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `atelier-${reply.run.id}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const run = reply?.run;

  return (
    <div className="zat-grid">
      <form
        className="zat-form"
        onSubmit={(event) => {
          event.preventDefault();
          void send(false);
        }}
      >
        <label className="zat-field">
          <span>{copy.form.topic}</span>
          <input
            id="zat-topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder={copy.form.topicPlaceholder}
            maxLength={300}
          />
        </label>

        <label className="zat-field">
          <span>{copy.form.goal}</span>
          <input
            id="zat-goal"
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            placeholder={copy.form.goalPlaceholder}
            maxLength={400}
          />
        </label>

        <fieldset className="zat-field zat-kinds">
          <legend>{copy.form.kinds}</legend>
          {KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="zat-kind"
              data-on={kinds.includes(kind) ? "1" : undefined}
              aria-pressed={kinds.includes(kind)}
              onClick={() => toggle(kind)}
            >
              {copy.kinds[kind]}
            </button>
          ))}
        </fieldset>

        <label className="zat-field zat-minutes">
          <span>{copy.form.minutes}</span>
          <input
            type="number"
            min={1}
            max={30}
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value) || 5)}
          />
        </label>

        <div className="zat-actions">
          <button className="zat-plan" type="submit" disabled={busy}>
            {busy ? copy.form.running : copy.form.plan}
          </button>
          <button className="zat-run" type="button" disabled={busy} onClick={() => void send(true)}>
            {copy.form.execute}
          </button>
        </div>
        <p className="zat-note">{copy.form.note}</p>
        {error ? <p className="zat-error">{error}</p> : null}

        {run ? (
          <p className="zat-estimate">
            <b>{copy.result.estimate}</b> · {run.missions.reduce((total, mission) => total + mission.needs, 0)} s
            {reply?.estimate.tokens ? ` · ${reply.estimate.tokens}` : ""}
          </p>
        ) : null}
      </form>

      <div className="zat-flow">
        {(run?.stages ?? []).map((stage) => (
          <section className="zat-stage" key={stage.id} data-state={stage.state}>
            <h3>
              <span className="zat-dot" aria-hidden="true">{STATE_GLYPH[stage.state] ?? "·"}</span>
              {copy.stages[stage.id]}
              <small>{copy.states[stage.state] ?? stage.state}</small>
            </h3>
            <p className="zat-stage-note">{stage.note}</p>
          </section>
        ))}
        {!run ? <p className="zat-empty">{copy.result.empty}</p> : null}
      </div>

      {/* Le tableau : la même course, dessinée. Il est là avant le rapport parce que c'est ce qu'on
          regarde d'abord — et il ne contient aucun chiffre qui ne soit déjà dans `run`. */}
      {run ? <AtelierBoard run={run} mode={reply?.mode ?? "plan"} /> : null}

      {run ? (
        <div className="zat-result">
          <section className="zat-block">
            <h2>{copy.result.picked}</h2>
            {run.picked ? (
              <p className="zat-picked">
                <b>{run.picked.title}</b> <span className="zat-score">{run.picked.score}/100</span>
                <span className="zat-angle">{run.picked.angle}</span>
              </p>
            ) : (
              <p className="zat-empty">—</p>
            )}
          </section>

          <section className="zat-block">
            <h2>{copy.result.sources}</h2>
            <ul className="zat-sources">
              {run.scored.slice(0, 6).map((entry) => (
                <li key={entry.source.url || entry.source.title}>
                  <a href={entry.source.url} target="_blank" rel="noreferrer">
                    {entry.source.title}
                  </a>
                  <span className="zat-score">{entry.score}/100</span>
                  <span className="zat-why">
                    {copy.result.why} : {entry.source.engine} · terme {entry.why.term} · profondeur {entry.why.depth} ·
                    moteur {entry.why.engine} · fraîcheur {entry.why.recency}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="zat-block">
            <h2>{copy.result.missions}</h2>
            <ul className="zat-missions">
              {run.missions.map((mission) => (
                <MissionRow key={mission.id} mission={mission} copy={copy} />
              ))}
            </ul>
          </section>

          <section className="zat-block">
            <h2>{copy.result.audits}</h2>
            {run.audits.length ? (
              <ul className="zat-audits">
                {run.audits.map((audit, index) => (
                  <li key={`${audit.target}-${index}`} data-ok={audit.ok ? "1" : undefined}>
                    <b>{audit.target}</b> · {audit.kind === "none" ? "—" : audit.tool} · {audit.note}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="zat-empty">—</p>
            )}
          </section>

          <section className="zat-block zat-report">
            <h2>
              {copy.result.report}
              <span className="zat-report-actions">
                <button type="button" onClick={() => void copyReport()}>
                  {copied ? copy.result.copied : copy.result.copy}
                </button>
                <button type="button" onClick={download}>
                  {copy.result.download}
                </button>
              </span>
            </h2>
            <pre ref={reportRef} tabIndex={-1}>
              {run.report}
            </pre>
          </section>
        </div>
      ) : null}
    </div>
  );
}
