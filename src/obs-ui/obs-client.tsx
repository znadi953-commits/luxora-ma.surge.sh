"use client";

/* /obs — the trace view.
 *
 * The waterfall is the whole point: a run is one horizontal track, each tool is a block whose width is
 * its real duration and whose colour says whether it worked; the grey remainder is the model thinking.
 * Beside it, what each step was charged and whether it came from the cache.
 *
 * The question box under it is the second half of the AWS idea — "augmented observability": ask in a
 * sentence, get an answer built from the rows on this screen, with the figures printed next to it so
 * the answer can be checked.
 */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Span = { tool: string; label: string; ok: boolean; ms: number; cost: number; cached: boolean; start: number };
type Run = {
  id: string;
  prompt: string;
  ms: number;
  model: string;
  verdict: string;
  grade?: { score: number; verdict: string; hedged: boolean } | null;
  at: string;
  steps: Span[];
  toolsMs: number;
  cost: number;
};
type Threats = { scanned: number; injections: number; secrets: number; exfiltrations: number; metadata: number; fenced: number };
type Payload = {
  cache: { entries: number; hits: number; misses: number; sets: number; evictions: number; hitRate: number };
  threats: Threats;
  models?: { model: string; n: number; grade: number; ms: number; why?: string }[];
  routeMode?: string;
  runs: Run[];
  result?: { intent: string; answer: string; figures: { label: string; value: string }[]; runs: string[] };
  error?: string;
};

const EXAMPLES = ["Qu’est-ce qui a échoué ?", "Qu’est-ce qui est lent ?", "Combien ça a coûté ?", "Quels outils ai-je utilisés ?", "Combien d’exécutions ?", "Combien de mauvaises réponses ?"];

const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);

export function ObsClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (q = "") => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/obs${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      const payload = (await response.json()) as Payload;
      if (!response.ok || payload.error) {
        setError(payload.error ?? "Could not read the traces.");
        return;
      }
      setData(payload);
      setAsked(Boolean(q));
    } catch {
      setError("The network refused the request.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runs = data?.runs ?? [];
  const widest = runs.reduce((max, run) => Math.max(max, run.ms), 1);

  return (
    <main className="ob" dir="rtl" lang="ar">
      <header className="ob-hero">
        <p className="ob-kicker">observabilité · observability</p>
        <h1>
          Chaque exécution, <em>découpée</em> : combien de temps, combien d’argent, et où ça a bloqué.
        </h1>
        <p>
          C’est la deuxième tranche du diagramme : pas des logs — <b>un waterfall</b> par exécution, avec
          chaque outil à sa durée réelle et à son prix, et en gris le temps du modèle. En dessous, une boîte
          où l’on demande en langage courant, et la réponse se calcule sur ces lignes-là — pas sur une
          intuition.
        </p>
        <div className="ob-stats">
          <div>
            <b>{runs.length}</b>
            <span>exécutions enregistrées</span>
          </div>
          <div>
            <b>{runs.reduce((sum, run) => sum + run.steps.length, 0)}</b>
            <span>étapes</span>
          </div>
          <div>
            <b>{data ? `${data.cache.hitRate}%` : "—"}</b>
            <span>cache hit rate</span>
          </div>
          <div>
            <b>{data ? data.cache.entries : "—"}</b>
            <span>entrées servies par le cache</span>
          </div>
          <div>
            <b>{data ? data.threats.injections + data.threats.secrets : "—"}</b>
            <span>texte suspect venu de l’extérieur (consignes / secret)</span>
          </div>
          <div>
            <b>{data ? data.threats.exfiltrations + data.threats.metadata : "—"}</b>
            <span>appels bloqués avant de sortir</span>
          </div>
        </div>
      </header>

      <section className="ob-ask">
        <div className="ob-ask-row">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && question.trim()) void load(question.trim());
            }}
            dir="auto"
            placeholder="Interrogez votre télémétrie : qu’est-ce qui a échoué ? · qu’est-ce qui est lent ? · combien ça a coûté ?"
            aria-label="Ask your own telemetry"
          />
          <button type="button" onClick={() => void load(question.trim())} disabled={busy || !question.trim()}>
            demander
          </button>
        </div>
        <div className="ob-examples">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuestion(example);
                void load(example);
              }}
            >
              {example}
            </button>
          ))}
        </div>
        {asked && data?.result ? (
          <div className={`ob-answer ob-${data.result.intent}`}>
            <p>{data.result.answer}</p>
            {data.result.figures.length ? (
              <ul>
                {data.result.figures.map((figure) => (
                  <li key={`${figure.label}-${figure.value}`}>
                    <span>{figure.label}</span>
                    <b>{figure.value}</b>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {error ? <p className="ob-error">{error}</p> : null}
      </section>

      {data?.models?.length ? (
        <section className="ob-models">
          <h2>
            Les modèles, avec les chiffres — mode : <b>{data.routeMode ?? "balanced"}</b>
          </h2>
          <ul>
            {data.models.map((model) => (
              <li key={model.model}>
                <span className="ob-model-name" dir="ltr">
                  {model.model}
                </span>
                <span className="ob-bar-wrap">
                  <i style={{ width: `${Math.max(3, Math.min(100, model.grade))}%` }} className={model.grade >= 80 ? "ok" : model.grade >= 60 ? "warn" : "bad"} />
                </span>
                <b dir="ltr">{model.grade}</b>
                <span className="ob-model-meta" dir="ltr" title={model.why ?? ""}>
                  {model.n} run(s) · {model.ms >= 1000 ? `${(model.ms / 1000).toFixed(1)}s` : `${model.ms}ms`} · {model.why?.includes("proven") ? "proven" : model.why?.includes("failing") ? "failing" : "exploring"}
                </span>
              </li>
            ))}
          </ul>
          <p className="ob-hint">
            Celui qui tient ≥ 80 sur 3 exécutions remonte dans la chaîne, celui qui passe sous 60 recule, et
            celui qui a moins de 3 exécutions reste en place pour apprendre. Aucun modèle n’est retiré.
          </p>
        </section>
      ) : null}

      <section className="ob-list">
        {runs.map((run) => (
          <article className="ob-run" key={run.id}>
            <header>
              <p className="ob-prompt" dir="auto">{run.prompt || "(no prompt)"}</p>
              <span className="ob-meta" dir="auto">
                {new Date(run.at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })} · {fmt(run.ms)}
                {run.model ? ` · ${run.model}` : ""}
                {run.verdict ? ` · ${run.verdict}` : ""}
                {run.grade ? ` · mizan ${run.grade.score}` : ""}
              </span>
            </header>
            <div className="ob-track" dir="ltr" title={`${fmt(run.ms)} total`}>
              {run.steps.map((step, index) => (
                <span
                  key={`${run.id}-${index}`}
                  className={`ob-span ${step.ok ? "ok" : "bad"} ${step.cached ? "cached" : ""}`}
                  style={{ width: `${Math.max(2, (step.ms / widest) * 100)}%` }}
                  title={`${step.tool} · ${fmt(step.ms)}${step.cost ? ` · ${step.cost} pts` : ""}${step.cached ? " · cache" : ""}`}
                />
              ))}
              <span
                className="ob-model"
                style={{ width: `${Math.max(2, (Math.max(0, run.ms - run.toolsMs) / widest) * 100)}%` }}
                title={`model + overhead · ${fmt(Math.max(0, run.ms - run.toolsMs))}`}
              />
            </div>
            <div className="ob-legend" dir="ltr">
              {run.steps.length ? (
                run.steps.map((step, index) => (
                  <span key={`${run.id}-l-${index}`} className={step.ok ? "" : "bad"}>
                    {step.tool} <b>{fmt(step.ms)}</b>
                    {step.cost ? ` · ${step.cost}p` : ""}
                    {step.cached ? " · cache" : ""}
                  </span>
                ))
              ) : (
                <span>sans outil — réponse directe du modèle</span>
              )}
            </div>
            <p className="ob-cost">
              <span>
                Outils <b dir="ltr">{fmt(run.toolsMs)}</b>
              </span>
              <span>
                Modèle <b dir="ltr">{fmt(Math.max(0, run.ms - run.toolsMs))}</b>
              </span>
              <span>
                Coût <b dir="ltr">{run.cost}</b> points
              </span>
            </p>
          </article>
        ))}
        {!runs.length && !busy ? (
          <p className="ob-none">
            Aucune exécution encore. Lancez une tâche dans <Link href="/chat#agent">le chat</Link>, puis
            revenez — chaque étape apparaîtra avec son temps et son prix.
          </p>
        ) : null}
      </section>

      <p className="ob-note ob-export">
        <b>L’export :</b> les mêmes chiffres sont sur <code>/api/metrics</code> au format Prometheus (une
        métrique par ligne, <code># HELP</code>, <code># TYPE</code>, la valeur). Aucun texte, aucun e-mail,
        aucun compte — seulement les compteurs. On y accède avec <code>METRICS_TOKEN</code>, ou avec une
        session admin quand le jeton n’est pas posé. C’est la boucle : une page pour regarder, un endpoint
        que le monitor lit.
      </p>
      <p className="ob-note">
        <b>Pour être franc :</b> le cache vit dans la mémoire du processus — sur Vercel chaque instance
        démarre vide, donc il gagne sur une instance chaude (deux questions d’affilée, un serveur de dev),
        pas sur du gros trafic. C’est écrit ici parce que qui dit « cache » sans le dire ment. Les spans
        sont rangés dans la même base que les exécutions (<code>agent_runs</code>), dans une forme proche
        d’OpenTelemetry, donc exportables vers n’importe quel collector sans réécrire quoi que ce soit.
      </p>
    </main>
  );
}
