"use client";

import { useEffect, useState } from "react";

import type { ExamCheck, ExamRun } from "@/router/chat-exams";
import type { QualityRow } from "@/router/chat-memory";
import type { RevisionCard } from "@/router/chat-revisions";

type Data = { runs: ExamRun[]; quality: QualityRow[] };

function regressions(prev: ExamRun | undefined, curr: ExamRun): string[] {
  if (!prev) return [];
  const before = new Map(prev.checks.map((c) => [c.id, c]));
  return curr.checks.filter((c) => before.get(c.id)?.pass && !c.pass).map((c) => c.id);
}

function Checks({ checks }: { checks: ExamCheck[] }) {
  return (
    <ul className="cq-checks">
      {checks.map((c) => (
        <li key={c.id} className={c.pass ? "cq-pass" : "cq-fail"}>
          <span>{c.pass ? "✅" : "❌"}</span>
          <div>
            <strong>{c.id}</strong> <em>({c.kind})</em> — {c.question}
            <br />
            <small>{c.detail}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function QualityClient() {
  const [data, setData] = useState<Data | null>(null);
  const [revisions, setRevisions] = useState<RevisionCard[]>([]);
  const [audit, setAudit] = useState<{ at: string; counts: { skills: number; specialists: number; commands: number }; score: { rouge: number; orange: number; vert: number }; findings: { severity: string; area: string; detail: string; fix: string }[] } | null>(null);
  const [revBusy, setRevBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<ExamRun | null>(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      const res = await fetch("/api/chat-exams");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    load();
    fetch("/api/chat-revisions").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.revisions) setRevisions(j.revisions); }).catch(() => undefined);
    fetch("/api/self-audit").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.audit) setAudit(j.audit); }).catch(() => undefined);
  }, []);

  async function revAction(action: string, id?: number) {
    setRevBusy(true);
    try {
      const res = await fetch("/api/chat-revisions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id }) });
      const j = await res.json();
      if (j?.revisions) setRevisions(j.revisions);
    } catch { /* le journal reste la source */ } finally { setRevBusy(false); }
  }

  async function run() {
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/chat-exams", { method: "POST" });
      const run = await res.json();
      if (!res.ok) throw new Error(run?.error || `HTTP ${res.status}`);
      setLastRun(run as ExamRun);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="cq">
      <header className="cq-head">
        <p className="cq-kicker">DESIGNED TO IMPROVE OVER TIME</p>
        <h1>📈 Le chat s'améliore — preuves datées</h1>
        <p>
          Trois mécanismes, aucun magique : la <strong>mémoire</strong> des visiteurs (ils apprennent au chat qui
          ils sont), le <strong>journal des corrections</strong> (Critic + visiteurs, matière des fiches de
          révision), et ces <strong>examens rejoués</strong> — la même batterie, relancée telle quelle, pour
          comparer le chat à lui-même dans le temps.
        </p>
        <button className="cq-run" onClick={run} disabled={running}>
          {running ? "⏳ Examen en cours (appels modèles réels)…" : "▶ Relancer l'examen maintenant"}
        </button>
        {error && <p className="cq-error">❌ {error}</p>}
      </header>

      {lastRun && (
        <section className="cq-panel">
          <h2>
            Dernier examen : {lastRun.score}/{lastRun.total}
          </h2>
          <Checks checks={lastRun.checks} />
        </section>
      )}

      <section className="cq-panel">
        <h2>Historique des examens</h2>
        {!data && <p>Chargement…</p>}
        {data && data.runs.length === 0 && <p>Aucun examen gardé pour l'instant — lancez le premier.</p>}
        {data?.runs.map((r, i) => (
          <details key={i} className="cq-run-row">
            <summary>
              <strong>
                {r.score}/{r.total}
              </strong>{" "}
              · {r.created_at ? new Date(r.created_at).toLocaleString("fr-FR") : ""}
              {i === 0 && regressions(data.runs[1], r).length > 0 && (
                <span className="cq-delta"> ⚠️ régressions vs passage précédent : {regressions(data.runs[1], r).join(", ")}</span>
              )}
              {i > 0 && data.runs[i - 1] && (
                <span className="cq-delta">
                  {" "}
                  ({r.score - data.runs[0].score >= 0 ? "" : ""}
                  {i === 0 ? "dernier" : `écart vs dernier : ${data.runs[0].score - r.score >= 0 ? "+" : ""}${data.runs[0].score - r.score}`})
                </span>
              )}
            </summary>
            <Checks checks={r.checks} />
          </details>
        ))}
      </section>

      {audit && (
        <section className="cq-panel">
          <h2>🔍 Auto-audit proactif — {new Date(audit.at).toLocaleString("fr-FR")}</h2>
          <p>
            Batterie déterministe (aucun modèle) : <strong>{audit.counts.skills} compétences · {audit.counts.specialists} spécialistes · {audit.counts.commands} commandes</strong> —{" "}
            <strong>{audit.score.rouge} rouge · {audit.score.orange} orange · {audit.score.vert} vert</strong>. Chaque constat propose un correctif ; rien ne se corrige tout seul.
            Le cron hebdomadaire joint ce score à son rapport.
          </p>
          <ul className="cq-quality">
            {audit.findings.map((f, i) => (
              <li key={i}>
                <span className="cq-kind">{f.severity === "rouge" ? "🔴" : f.severity === "orange" ? "🟠" : "🟢"} {f.area}</span>{" "}
                {f.detail}
                {f.fix !== "—" && <div>Correctif proposé : {f.fix}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="cq-panel">
        <h2>🧬 Boucle fermée N4 — fiches de révision</h2>
        <p>
          Le journal ci-dessous devient des fiches : <strong>générer</strong> regroupe les fautes par thème,{" "}
          <strong>appliquer</strong> transforme la fiche en leçon injectée aux chats suivants (effet réel et
          révocable), <strong>rejeter</strong> l'écarte. L'examen hebdomadaire automatique (cron du lundi
          06:00 UTC) relance la batterie et signale les régressions.
        </p>
        <button className="cq-run" onClick={() => revAction("generate")} disabled={revBusy}>
          {revBusy ? "⏳…" : "🧩 Générer les fiches depuis le journal"}
        </button>
        {revisions.length === 0 && <p>Aucune fiche pour l'instant — générez-en depuis le journal.</p>}
        <ul className="cq-quality">
          {revisions.map((r) => (
            <li key={r.id}>
              <span className="cq-kind">{r.status === "appliquée" ? "✅ Appliquée" : r.status === "rejetée" ? "🗑️ Rejetée" : "📝 Proposée"}</span>{" "}
              <strong>{r.title}</strong> <small>({r.theme})</small>
              <br />
              <small>{r.detail}</small>
              <br />
              <em>Leçon : {r.lesson}</em>
              {r.examples.length > 0 && (
                <>
                  <br />
                  <small>Exemples : {r.examples.join(" · ").slice(0, 400)}</small>
                </>
              )}
              {r.status === "proposée" && (
                <>
                  {" "}
                  <button onClick={() => revAction("apply", r.id)} disabled={revBusy}>✔ Appliquer</button>{" "}
                  <button onClick={() => revAction("reject", r.id)} disabled={revBusy}>Rejeter</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="cq-panel">
        <h2>Journal de qualité — ce que le propriétaire transforme en fiches</h2>
        {data && data.quality.length === 0 && <p>Rien au journal : aucune correction du Critic ni d'un visiteur pour l'instant.</p>}
        <ul className="cq-quality">
          {data?.quality.map((q) => (
            <li key={q.id}>
              <span className="cq-kind">{q.kind === "critic" ? "🛡️ Critic" : "✍️ Visiteur"}</span>{" "}
              <small>{new Date(q.created_at).toLocaleString("fr-FR")}</small>
              <br />
              <strong>Q :</strong> {q.question}
              <br />
              <small>{q.detail}</small>
            </li>
          ))}
        </ul>
        <p className="cq-note">
          La boucle complète : un échec ici devient une fiche de révision dans la bibliothèque du chat, puis
          l'examen suivant doit repasser au vert — c'est mesuré ci-dessus, pas raconté.
        </p>
      </section>
    </main>
  );
}
