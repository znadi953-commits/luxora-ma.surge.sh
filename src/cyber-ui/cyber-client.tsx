"use client";

import { useState } from "react";

import { CYBER_AGENTS, CYBER_ATTACK_TYPES, CYBER_LAB_BLUEPRINT, CYBER_PARENT } from "@/cyber/agents";
import type { CyberReport } from "@/cyber/run";

type Phase = "idle" | "running" | "done" | "error";

const SEV_CLASS: Record<string, string> = {
  critical: "cy-sev--critical",
  high: "cy-sev--high",
  medium: "cy-sev--medium",
  low: "cy-sev--low",
  info: "cy-sev--info",
};

export function CyberClient() {
  const [url, setUrl] = useState("https://luxora-studio-blush.vercel.app");
  const [owned, setOwned] = useState(false);
  const [code, setCode] = useState("");
  const [forensics, setForensics] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [report, setReport] = useState<CyberReport | null>(null);

  async function run() {
    if (!owned) {
      setError("Confirmez d'abord que cet actif vous appartient — l'agent n'examine que les actifs du propriétaire.");
      setPhase("error");
      return;
    }
    setPhase("running");
    setError("");
    setReport(null);
    try {
      const res = await fetch("/api/cyber", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, confirmOwned: owned, code: code || undefined, forensicsText: forensics || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setReport(data as CyberReport);
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }

  function download() {
    if (!report) return;
    const blob = new Blob([report.text], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cyber-${report.host}-${report.ranAt.slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <main className="cy">
      <header className="cy-head">
        <p className="cy-kicker">CYBER BASICS · OWNER ONLY · #010</p>
        <h1>🛡️ {CYBER_PARENT.name}</h1>
        <p className="cy-sub">{CYBER_PARENT.task}</p>
        <p className="cy-limit">⚠️ {CYBER_PARENT.cannot}</p>
      </header>

      <section className="cy-panel">
        <label className="cy-field">
          <span>Actif à examiner (votre site / domaine)</span>
          <input className="cy-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://votre-site.com" inputMode="url" />
        </label>
        <label className="cy-field">
          <span>Code d'accès (si vous avez défini CYBER_ACCESS_CODE)</span>
          <input className="cy-input" type="password" value={code} onChange={(e) => setCode(e.target.value)} placeholder="••••••••" autoComplete="off" />
        </label>
        <label className="cy-field cy-field--full">
          <span>Texte forensique (optionnel) — journal, e-mail suspect, en-têtes : l'agent Forensics en extraira les indicateurs</span>
          <textarea className="cy-input cy-textarea" value={forensics} onChange={(e) => setForensics(e.target.value)} rows={4} placeholder="Collez ici un log ou un e-mail suspect…" />
        </label>
        <label className="cy-owned">
          <input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} />
          <span>Je déclare que cet actif m'appartient et que j'autorise cet examen défensif.</span>
        </label>
        <div className="cy-actions">
          <button className="cy-run" onClick={run} disabled={phase === "running"}>
            {phase === "running" ? "⏳ Les 8 agents travaillent…" : "▶ Lancer les 8 agents"}
          </button>
          {report && (
            <button className="cy-download" onClick={download}>⬇ Rapport (.md)</button>
          )}
        </div>
        {phase === "error" && <p className="cy-error">❌ {error}</p>}
      </section>

      {report && (
        <section className="cy-scorebar">
          <div className="cy-score">
            <strong>{report.globalScore}</strong><span>/100 · note {report.grade}</span>
          </div>
          <div className="cy-score-meta">
            <p>Actif : {report.target}</p>
            <p>Exécuté le {new Date(report.ranAt).toLocaleString("fr-FR")} · {report.agents.length} agents · feuille de route : {report.roadmap.reduce((n, r) => n + r.actions.length, 0)} action(s)</p>
          </div>
        </section>
      )}

      {report && report.doctrine.length > 0 && (
        <section className="cy-roadmap cy-doctrine">
          <h2>🧊 Doctrine d'analyse — décision froide · théorie des jeux · lecture des signes</h2>
          <ul>{report.doctrine.map((d, j) => <li key={j}>{d}</li>)}</ul>
        </section>
      )}

      <section className="cy-grid" aria-label="Les 8 agents">
        {(report?.agents ?? CYBER_AGENTS.map(() => null)).map((r, i) => {
          const def = CYBER_AGENTS[i];
          return (
            <article key={def.id} className={`cy-card ${r ? `cy-card--${r.status}` : ""}`}>
              <header className="cy-card-head">
                <span className="cy-card-n">{def.n}</span>
                <div>
                  <h2>{def.name}</h2>
                  <p className="cy-card-ar">{def.nameAr}</p>
                </div>
                {r && <span className="cy-badge">{r.status}{r.score !== null ? ` · ${r.score}/100` : ""}</span>}
              </header>
              <p className="cy-roles">{def.roles.join(" · ")}</p>
              <p className="cy-task">{r?.task ?? def.task}</p>
              <p className="cy-tools">🧰 {def.tools.join(" · ")}</p>
              {r && r.facts.length > 0 && (
                <ul className="cy-facts">{r.facts.slice(0, 8).map((f, j) => <li key={j}>{f}</li>)}</ul>
              )}
              {r && r.findings.length > 0 && (
                <ul className="cy-findings">
                  {r.findings.slice(0, 6).map((f, j) => (
                    <li key={j}><span className={`cy-sev ${SEV_CLASS[f.severity]}`}>{f.severity}</span> <strong>{f.title}</strong><br /><small>{f.evidence}</small></li>
                  ))}
                </ul>
              )}
              {r && r.passed.length > 0 && (
                <ul className="cy-passed">{r.passed.slice(0, 5).map((p, j) => <li key={j}>✔ {p}</li>)}</ul>
              )}
              {!r && <p className="cy-wait">En attente de lancement…</p>}
              <p className="cy-cannot">Limite : {def.cannot}</p>
            </article>
          );
        })}
      </section>

      {report && (
        <section className="cy-roadmap">
          <h2>🗺️ Feuille de route (Security Architecture)</h2>
          {report.roadmap.map((step) => (
            <div key={step.horizon} className="cy-road-step">
              <h3>{step.horizon}</h3>
              {step.actions.length ? (
                <ul>{step.actions.map((a, j) => <li key={j}>{a}</li>)}</ul>
              ) : (
                <p>Rien à ce horizon.</p>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="cy-roadmap cy-lab">
        <h2>🧪 Lab personnel isolé — entraînement légal</h2>
        <p className="cy-note">Vos machines virtuelles, votre réseau coupé du monde : le seul terrain d'entraînement autorisé.</p>
        {CYBER_LAB_BLUEPRINT.map((l) => (
          <div key={l.step} className="cy-attack">
            <strong>{l.step}</strong>
            <p>{l.detail}</p>
          </div>
        ))}
      </section>
      <section className="cy-roadmap cy-attack-types">
          <h2>🎯 Types d'attaques — les reconnaître (glossaire défensif)</h2>
          {CYBER_ATTACK_TYPES.map((a) => (
            <div key={a.name} className="cy-road-step">
              <h3>{a.name} · {a.ar}</h3>
              <p><strong>Signe :</strong> {a.sign}</p>
              <p><strong>Défense :</strong> {a.defense}</p>
            </div>
          ))}
        </section>

            <p className="cy-foot">
        Foundational skills (carte du propriétaire) : Networking · Linux · Programming · Cloud · Security Fundamentals ·
        Communication — progression : Learn → Practice → Build → Specialize → Experience → Advance.
        Cet outil applique la partie mesurable depuis l'extérieur ; il ne remplace ni un SIEM, ni un pentest humain autorisé.
      </p>
    </main>
  );
}
