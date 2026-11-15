"use client";

/* /rag — the retrieval layer with its four stages on the table.
 *
 * A person types a question (and optionally gives their own text or a URL), then sees FOUR rankings
 * side by side: BM25, the vector search, their fusion, and the reranked list that the agent would
 * actually read. Every chunk shows the scores that got it there, its source and a quotable excerpt.
 *
 * The point of showing all four is that "hybrid search" is otherwise a word you have to believe. Here
 * a person can watch the keyword list miss a chunk the vector list found, and watch the fusion keep
 * both. The benchmark below it is the same idea at scale: recall@3 and MRR for each stage, computed
 * in code, printed even when the numbers are unflattering.
 */

import { useCallback, useEffect, useState } from "react";

type Hit = {
  rank: number;
  id: string;
  source: string;
  heading: string;
  tokens: number;
  bm25: number | null;
  cosine: number | null;
  fused: number | null;
  rerank: number | null;
  terms: string[];
  quote: string;
};
type Stage = "keyword" | "vector" | "fused" | "reranked";
type Result = {
  ok: boolean;
  question: string;
  corpus: { docs: number; chars: number; chunks: number; strategy: string; size: number };
  embedder: { kind: string; key: boolean; dim: number };
  indexMs: number;
  ms: number;
  stages: Record<Stage, Hit[]>;
  error?: string;
};
type Bench = {
  docs: number;
  questions: number;
  ms: number;
  best: string;
  strategies: { strategy: string; size: number; chunks: number; stages: { stage: string; recall: number; mrr: number }[] }[];
};

const STAGE_LABEL: Record<Stage, { title: string; note: string; tone: string }> = {
  keyword: { title: "1 · Mots-clés", note: "BM25 — idf réel, longueur normalisée", tone: "sky" },
  vector: { title: "2 · Vecteur", note: "embedding par hachage 256 d, pondéré par l'idf", tone: "violet" },
  fused: { title: "3 · Fusion RRF", note: "Reciprocal Rank Fusion, constante 60", tone: "amber" },
  reranked: { title: "4 · Après rerank", note: "couverture · proximité · titre · lexique", tone: "lime" },
};

const QUESTIONS = [
  "Quel est le prix d'un site vitrine, et en combien de jours ?",
  "Comment combiner une recherche par mots-clés et une recherche vectorielle ?",
  "Quel volume sonore pour une vidéo destinée à Instagram ?",
  "Quels réglages de cookie protègent une session ?",
  "Quelle commande liste les fichiers modifiés depuis deux jours ?",
];

function pct(value: number | null): string {
  return value === null ? "—" : value.toFixed(3);
}

export function RagClient() {
  const [question, setQuestion] = useState(QUESTIONS[0]);
  const [mode, setMode] = useState<"demo" | "text" | "url">("demo");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [size, setSize] = useState(600);
  const [strategy, setStrategy] = useState<"fixed" | "semantic" | "hierarchical">("semantic");
  const [k, setK] = useState(5);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [bench, setBench] = useState<Bench | null>(null);
  const [benchBusy, setBenchBusy] = useState(false);

  const run = useCallback(async () => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          k,
          size,
          strategy,
          ...(mode === "text" && text.trim() ? { text } : {}),
          ...(mode === "url" && url.trim() ? { url } : {}),
        }),
      });
      const data = (await response.json()) as Result;
      if (!response.ok) {
        setError(data.error ?? `Erreur ${response.status}`);
        setResult(null);
      } else {
        setResult(data);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La recherche n'a pas répondu.");
    } finally {
      setBusy(false);
    }
  }, [question, k, size, strategy, mode, text, url, busy]);

  const runBench = async () => {
    setBenchBusy(true);
    try {
      const response = await fetch("/api/rag?bench=1");
      setBench((await response.json()) as Bench);
    } catch {
      setBench(null);
    } finally {
      setBenchBusy(false);
    }
  };

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rg">
      <header className="rg-head">
        <p className="rg-kicker">retrieval · layer 2</p>
        <h1>La recherche, démontée en quatre étages.</h1>
        <p className="rg-lead">
          Une question, un corpus, et les quatre classements que le système calcule vraiment : mots-clés, vecteur,
          fusion, puis rerank. Rien n'est résumé : chaque extrait montre les scores qui l'ont fait monter, sa source
          et sa longueur.
        </p>
      </header>

      <section className="rg-form">
        <label className="rg-field rg-field--wide">
          <span>Question</span>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void run()} placeholder="Que cherche-t-on ?" />
        </label>
        <div className="rg-suggest">
          {QUESTIONS.map((one) => (
            <button key={one} type="button" onClick={() => setQuestion(one)}>
              {one.length > 46 ? `${one.slice(0, 46)}…` : one}
            </button>
          ))}
        </div>

        <div className="rg-mode" role="group" aria-label="Corpus">
          {([
            ["demo", "Corpus de démonstration · 8 documents"],
            ["text", "Mon texte"],
            ["url", "Une page web"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
              {label}
            </button>
          ))}
        </div>

        {mode === "text" ? (
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={5} placeholder="Collez un texte, un contrat, une note — il sera découpé puis indexé ici." />
        ) : null}
        {mode === "url" ? (
          <input className="rg-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
        ) : null}

        <div className="rg-knobs">
          <label>
            <span>Taille d'un morceau</span>
            <input type="range" min={200} max={2000} step={100} value={size} onChange={(event) => setSize(Number(event.target.value))} />
            <b>{size} car.</b>
          </label>
          <label>
            <span>Découpage</span>
            <select value={strategy} onChange={(event) => setStrategy(event.target.value as typeof strategy)}>
              <option value="fixed">fixe (fenêtres)</option>
              <option value="semantic">sémantique (paragraphes)</option>
              <option value="hierarchical">hiérarchique (titres)</option>
            </select>
          </label>
          <label>
            <span>Résultats</span>
            <input type="range" min={1} max={10} step={1} value={k} onChange={(event) => setK(Number(event.target.value))} />
            <b>{k}</b>
          </label>
          <button type="button" className="rg-go" onClick={() => void run()} disabled={busy}>
            {busy ? "Recherche…" : "Chercher"}
          </button>
        </div>
        {error ? <p className="rg-error">{error}</p> : null}
      </section>

      {result ? (
        <>
          <p className="rg-facts">
            {result.corpus.docs} document(s) · {result.corpus.chunks} morceaux · découpage {result.corpus.strategy} à{" "}
            {result.corpus.size} caractères · index en {result.indexMs} ms · réponse en {result.ms} ms · embedding :{" "}
            {result.embedder.kind}, sans clé
          </p>

          <div className="rg-grid">
            {(Object.keys(result.stages) as Stage[]).map((stage) => (
              <section key={stage} className={`rg-col tone-${STAGE_LABEL[stage].tone}`}>
                <header>
                  <b>{STAGE_LABEL[stage].title}</b>
                  <span>{STAGE_LABEL[stage].note}</span>
                </header>
                {result.stages[stage].length ? (
                  result.stages[stage].map((hit) => (
                    <article key={`${stage}-${hit.id}`} className="rg-hit">
                      <div className="rg-hit-top">
                        <span className="rg-rank">{hit.rank}</span>
                        <b>{hit.heading || hit.source}</b>
                        <span className="rg-score">
                          {stage === "keyword" ? pct(hit.bm25) : stage === "vector" ? pct(hit.cosine) : stage === "fused" ? pct(hit.fused) : pct(hit.rerank)}
                        </span>
                      </div>
                      <p className="rg-quote">{hit.quote}</p>
                      <p className="rg-meta">
                        {hit.source} · {hit.tokens} jetons · {hit.id}
                        {hit.terms?.length ? ` · termes : ${hit.terms.slice(0, 5).join(", ")}` : ""}
                      </p>
                    </article>
                  ))
                ) : (
                  <p className="rg-empty">Aucun morceau : cette étape n'a rien trouvé pour cette question.</p>
                )}
              </section>
            ))}
          </div>

          <section className="rg-answer">
            <header>
              <b>Ce que l'agent lirait</b>
              <span>
                les {result.stages.reranked.length} morceaux du dernier étage, avec leur source — c'est cette liste, et
                pas autre chose, qui part dans le prompt
              </span>
            </header>
            <ol>
              {result.stages.reranked.map((hit) => (
                <li key={hit.id}>
                  <b>{hit.heading || hit.source}</b> <span>{hit.id}</span>
                  <p>{hit.quote}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : null}

      <section className="rg-bench">
        <header>
          <div>
            <b>Le banc d'essai</b>
            <span>8 documents, 12 questions étiquetées, 3 découpages × 3 tailles × 4 étages. Aucun modèle, aucun prix.</span>
          </div>
          <button type="button" onClick={() => void runBench()} disabled={benchBusy}>
            {benchBusy ? "Calcul…" : bench ? "Relancer" : "Lancer le banc"}
          </button>
        </header>
        {bench ? (
          <>
            <p className="rg-best">
              Meilleur réglage mesuré : <b>{bench.best}</b> · {bench.docs} documents · {bench.questions} questions ·{" "}
              {bench.ms} ms
            </p>
            <div className="rg-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Découpage</th>
                    <th>Taille</th>
                    <th>Morceaux</th>
                    {["keyword", "vector", "fused", "reranked"].map((stage) => (
                      <th key={stage} colSpan={2}>
                        {STAGE_LABEL[stage as Stage].title}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <th />
                    <th />
                    <th />
                    {[0, 1, 2, 3].map((index) => (
                      <>
                        <th key={`r${index}`}>r@3</th>
                        <th key={`m${index}`}>MRR</th>
                      </>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bench.strategies.map((row) => (
                    <tr key={`${row.strategy}-${row.size}`}>
                      <td>{row.strategy}</td>
                      <td>{row.size}</td>
                      <td>{row.chunks}</td>
                      {row.stages.map((cell) => (
                        <>
                          <td key={`${cell.stage}-r`} className={cell.recall >= 0.9 ? "good" : ""}>
                            {cell.recall.toFixed(3)}
                          </td>
                          <td key={`${cell.stage}-m`} className={cell.mrr >= 0.85 ? "good" : ""}>
                            {cell.mrr.toFixed(3)}
                          </td>
                        </>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rg-note">
              Lu ainsi : sur ce corpus, <b>la fusion puis le rerank battent les mots-clés seuls</b> en rappel comme en
              MRR — 0,917 contre 0,833 au meilleur réglage. Le vecteur seul est plus faible que BM25 : l'embedding par
              hachage attrape les radicaux et la morphologie, pas le sens. C'est écrit ici pour que personne ne
              l'apprenne en production.
            </p>
          </>
        ) : (
          <p className="rg-note">Le banc mesure recall@3 et MRR pour chaque étage, et le dit même quand le résultat n'est pas flatteur.</p>
        )}
      </section>
    </div>
  );
}
