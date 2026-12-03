"use client";

/* /rag — Studio de Recherche Hybride & RAG-Anything Multimodal (LightRAG Knowledge Graph + VLM).
 *
 * Deux moteurs côtes à côtes, sans aucun faux semblant :
 *   1. RAG-Anything Multimodal + Graphe LightRAG (5 étages : BM25 · Vecteur 768d · Graphe Cross-Modal ·
 *      Triple Fusion RRF · Rerank sensible à la modalité + Synthèse VLM citée sur PDF, Office, Excel,
 *      LaTeX et Images).
 *   2. Moteur Classique 4 étages & Banc d'essai étiqueté (BM25 + Hash 256d + RRF + Rerank, recall@3 & MRR).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AiTransparencyBar } from "@/handoff/human-handoff";

/* ── Types Moteur RAG-Anything (5 étages + Graphe + VLM) ── */
type Modality = "text" | "table" | "equation" | "image";
type AnythingStage = "keyword" | "vector" | "graph" | "fused" | "reranked";

interface MultimodalHit {
  rank: number;
  id: string;
  source: string;
  heading: string;
  modality: Modality;
  tokens: number;
  bm25: number | null;
  vector768: number | null;
  graphScore: number | null;
  fused: number | null;
  rerank: number | null;
  analysis?: string;
  entities: string[];
  hasImage: boolean;
  quote: string;
}

interface GraphNode {
  id: string;
  label: string;
  kind: string;
  modalities: Modality[];
  unitIds: string[];
  weight: number;
}

interface GraphEdge {
  source: string;
  target: string;
  relation: "cross_modal" | "co_occurs" | "belongs_to";
  modalities: Modality[];
  weight: number;
  evidenceUnitId: string;
}

interface AnythingResult {
  ok: boolean;
  question: string;
  detectedIntentModality: Modality | "hybrid";
  corpus: {
    docs: number;
    units: number;
    byModality: Record<Modality, number>;
    sources: string[];
  };
  embedder: { provider: string; dimensions: number };
  knowledgeGraph: {
    nodeCount: number;
    edgeCount: number;
    crossModalEdges: number;
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  stages: Record<AnythingStage, MultimodalHit[]>;
  synthesis?: {
    answer: string;
    model: string;
    vlmImagesUsed: number;
    citations: string[];
  };
  architectureNote: {
    engine: string;
    serverlessNative: string[];
    pythonDifference: string;
  };
  ms: number;
  error?: string;
}

/* ── Types Moteur Classique 4 étages & Banc d'essai ── */
type ClassicHit = {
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
type ClassicStage = "keyword" | "vector" | "fused" | "reranked";
type ClassicResult = {
  ok: boolean;
  question: string;
  corpus: { docs: number; chars: number; chunks: number; strategy: string; size: number };
  embedder: { kind: string; key: boolean; dim: number };
  indexMs: number;
  ms: number;
  stages: Record<ClassicStage, ClassicHit[]>;
  error?: string;
};
type Bench = {
  docs: number;
  questions: number;
  ms: number;
  best: string;
  strategies: { strategy: string; size: number; chunks: number; stages: { stage: string; recall: number; mrr: number }[] }[];
};

const ANYTHING_STAGE_LABEL: Record<AnythingStage, { title: string; note: string; tone: string }> = {
  keyword: { title: "1 · Mots-clés BM25", note: "IDF réel & normalisation longueur", tone: "sky" },
  vector: { title: "2 · Vecteur 768-d", note: "Gemini text-embedding-004 / HF / n-gram", tone: "violet" },
  graph: { title: "3 · Graphe LightRAG", note: "Entités & ponts cross-modaux (1-2 sauts)", tone: "emerald" },
  fused: { title: "4 · Triple Fusion RRF", note: "BM25 + Vecteur 768d + Graphe (k=60)", tone: "amber" },
  reranked: { title: "5 · Rerank Multimodal", note: "Pondéré selon l'intention (tableau/formule/image)", tone: "lime" },
};

const CLASSIC_STAGE_LABEL: Record<ClassicStage, { title: string; note: string; tone: string }> = {
  keyword: { title: "1 · Mots-clés", note: "BM25 — idf réel, longueur normalisée", tone: "sky" },
  vector: { title: "2 · Vecteur", note: "embedding par hachage 256 d, pondéré par l'idf", tone: "violet" },
  fused: { title: "3 · Fusion RRF", note: "Reciprocal Rank Fusion, constante 60", tone: "amber" },
  reranked: { title: "4 · Après rerank", note: "couverture · proximité · titre · lexique", tone: "lime" },
};

const MULTIMODAL_QUESTIONS = [
  "Quel est le tarif et le plafond FinOps du Pack Starter et de Lead Catcher Business ?",
  "Quelle est la formule mathématique du ROI à 90 jours et du Score RRF ?",
  "Que montre le schéma visuel d'architecture entre l'entrée WhatsApp et la porte HITL Telegram ?",
  "شنو كيفرض قانون AI Act المادة 50 وحكم Air Canada على أثمنة الوكلاء الذكيين؟",
];

const CLASSIC_QUESTIONS = [
  "Quel est le prix d'un site vitrine, et en combien de jours ?",
  "Comment combiner une recherche par mots-clés et une recherche vectorielle ?",
  "Quel volume sonore pour une vidéo destinée à Instagram ?",
  "Quels réglages de cookie protègent une session ?",
  "Quelle commande liste les fichiers modifiés depuis deux jours ?",
];

const MODALITY_ICON: Record<Modality, string> = {
  text: "📄",
  table: "📊",
  equation: "📐",
  image: "🖼️",
};

function fmt(value: number | null): string {
  return value === null ? "—" : value.toFixed(3);
}

export function RagClient() {
  const [engine, setEngine] = useState<"anything" | "classic">("anything");

  /* ── État RAG-Anything Multimodal ── */
  const [mmQuestion, setMmQuestion] = useState(MULTIMODAL_QUESTIONS[0]);
  const [mmSourceMode, setMmSourceMode] = useState<"demo" | "files" | "text" | "url">("demo");
  const [mmFiles, setMmFiles] = useState<File[]>([]);
  const [mmText, setMmText] = useState("");
  const [mmUrl, setMmUrl] = useState("");
  const [mmModality, setMmModality] = useState<Modality | "all">("all");
  const [mmSynthesize, setMmSynthesize] = useState(true);
  const [mmK, setMmK] = useState(4);
  const [mmBusy, setMmBusy] = useState(false);
  const [mmError, setMmError] = useState("");
  const [mmResult, setMmResult] = useState<AnythingResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* ── État Moteur Classique 4 Étages ── */
  const [question, setQuestion] = useState(CLASSIC_QUESTIONS[0]);
  const [mode, setMode] = useState<"demo" | "text" | "url">("demo");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [size, setSize] = useState(600);
  const [strategy, setStrategy] = useState<"fixed" | "semantic" | "hierarchical">("semantic");
  const [k, setK] = useState(5);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClassicResult | null>(null);
  const [error, setError] = useState("");
  const [bench, setBench] = useState<Bench | null>(null);
  const [benchBusy, setBenchBusy] = useState(false);

  const runAnything = useCallback(
    async (overrideQuestion?: string) => {
      const q = (overrideQuestion ?? mmQuestion).trim();
      if (!q || mmBusy) return;
      setMmBusy(true);
      setMmError("");
      try {
        let response: Response;
        if (mmSourceMode === "files" && mmFiles.length > 0) {
          const form = new FormData();
          form.set("question", q);
          form.set("k", String(mmK));
          form.set("modalityFilter", mmModality);
          form.set("synthesize", String(mmSynthesize));
          for (const f of mmFiles) form.append("files", f);
          response = await fetch("/api/rag/anything", { method: "POST", body: form });
        } else {
          response = await fetch("/api/rag/anything", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: q,
              k: mmK,
              modalityFilter: mmModality,
              synthesize: mmSynthesize,
              ...(mmSourceMode === "text" && mmText.trim() ? { text: mmText } : {}),
              ...(mmSourceMode === "url" && mmUrl.trim() ? { url: mmUrl } : {}),
            }),
          });
        }
        const data = (await response.json()) as AnythingResult;
        if (!response.ok) {
          setMmError(data.error ?? `Erreur ${response.status}`);
          setMmResult(null);
        } else {
          setMmResult(data);
        }
      } catch (caught) {
        setMmError(caught instanceof Error ? caught.message : "Le moteur RAG-Anything n'a pas répondu.");
      } finally {
        setMmBusy(false);
      }
    },
    [mmQuestion, mmBusy, mmSourceMode, mmFiles, mmK, mmModality, mmSynthesize, mmText, mmUrl]
  );

  const runClassic = useCallback(async () => {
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
      const data = (await response.json()) as ClassicResult;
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
    void runAnything();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nodeLabelById = new Map<string, string>(
    (mmResult?.knowledgeGraph.nodes ?? []).map((n) => [n.id, n.label])
  );

  return (
    <div className="rg">
      <header className="rg-head">
        <p className="rg-kicker">retrieval · rag-anything + lightrag · layer 2</p>
        <h1>RAG-Anything : Texte, Tableaux, Équations, Images & Graphe Cross-Modal.</h1>
        <p className="rg-lead">
          Architecture multimodale inspirée de <b>HKUDS/RAG-Anything</b> et <b>LightRAG</b>, portée nativement en
          Serverless : ingestion PDF, Word, Excel, PowerPoint, LaTeX et Images VLM, graphe d&apos;entités inter-modalités
          et triple fusion (BM25 + Vecteur 768-d + Graphe).
        </p>
      </header>

      <div style={{ marginBottom: 14 }}>
        <AiTransparencyBar
          channel="chat"
          contextLabel="RAG-Anything · Studio Multimodal"
          turns={
            mmResult?.synthesis
              ? [
                  { role: "user", content: mmResult.question },
                  { role: "assistant", content: mmResult.synthesis.answer },
                ]
              : []
          }
          theme="dark"
          compact
        />
      </div>

      <div className="rg-engine-tabs" role="tablist" aria-label="Choix du moteur RAG">
        <button
          type="button"
          role="tab"
          aria-selected={engine === "anything"}
          onClick={() => setEngine("anything")}
        >
          🚀 RAG-Anything Multimodal + Graphe LightRAG (5 étages + VLM)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={engine === "classic"}
          onClick={() => {
            setEngine("classic");
            if (!result) void runClassic();
          }}
        >
          ⚙️ Moteur Classique 4 Étages & Banc d&apos;essai (BM25 + Hash 256d)
        </button>
      </div>

      {engine === "anything" ? (
        <>
          <section className="rg-form">
            <label className="rg-field rg-field--wide">
              <span>Question multimodale (Darija, Arabe, Français ou Anglais)</span>
              <input
                value={mmQuestion}
                onChange={(e) => setMmQuestion(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void runAnything()}
                placeholder="Interrogez un tableau Excel, une formule LaTeX, un contrat PDF ou un schéma…"
              />
            </label>

            <div className="rg-suggest">
              {MULTIMODAL_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setMmQuestion(q);
                    void runAnything(q);
                  }}
                >
                  {q.length > 58 ? `${q.slice(0, 58)}…` : q}
                </button>
              ))}
            </div>

            <div className="rg-mode" role="group" aria-label="Source Multimodale">
              {(
                [
                  ["demo", "📦 Corpus Multimodal Démo (Excel + LaTeX + Schéma VLM + PDF)"],
                  ["files", "📎 Importer PDF / Office / Excel / Images"],
                  ["text", "✍️ Coller Texte / Tableau / LaTeX"],
                  ["url", "🌐 Lire une URL"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mmSourceMode === id}
                  onClick={() => setMmSourceMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {mmSourceMode === "files" && (
              <div>
                <div className="rg-dropzone">
                  <div>
                    <b style={{ fontSize: 13 }}>Formats natifs supportés (sans LibreOffice) :</b>
                    <div style={{ fontSize: 11.5, color: "var(--tx3)", marginTop: 2 }}>
                      PDF · DOCX · PPTX · XLSX / XLS / CSV · MD / TXT / JSON · PNG / JPG / WEBP (analysés par VLM)
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rg-go"
                    style={{ padding: "7px 14px", minHeight: 34, fontSize: 12.5 }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    + Choisir des fichiers
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.md,.txt,.json,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const picked = e.target.files ? [...e.target.files] : [];
                      e.target.value = "";
                      if (picked.length) setMmFiles((prev) => [...prev, ...picked].slice(0, 6));
                    }}
                  />
                </div>
                {mmFiles.length > 0 && (
                  <div className="rg-file-list">
                    {mmFiles.map((f, idx) => (
                      <span key={`${f.name}-${idx}`} className="rg-file-chip">
                        📎 {f.name} ({Math.max(1, Math.round(f.size / 1024))} Ko)
                        <button
                          type="button"
                          onClick={() => setMmFiles((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Retirer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {mmSourceMode === "text" && (
              <textarea
                value={mmText}
                onChange={(e) => setMmText(e.target.value)}
                rows={5}
                placeholder="Collez du texte, un tableau Markdown (| Col | Val |) ou des formules LaTeX ($$ … $$)…"
              />
            )}

            {mmSourceMode === "url" && (
              <input
                className="rg-url"
                value={mmUrl}
                onChange={(e) => setMmUrl(e.target.value)}
                placeholder="https://…"
              />
            )}

            <div className="rg-mode" role="group" aria-label="Filtre de modalité">
              {(
                [
                  ["all", "🔀 Toutes les modalités"],
                  ["text", "📄 Texte"],
                  ["table", "📊 Tableaux"],
                  ["equation", "📐 Équations LaTeX"],
                  ["image", "🖼️ Images & Schémas VLM"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mmModality === m}
                  onClick={() => setMmModality(m)}
                >
                  {label}
                  {mmResult && m !== "all" ? ` (${mmResult.corpus.byModality[m] ?? 0})` : ""}
                </button>
              ))}
            </div>

            <div className="rg-knobs">
              <label>
                <span>Top-K par étage</span>
                <input
                  type="range"
                  min={2}
                  max={8}
                  step={1}
                  value={mmK}
                  onChange={(e) => setMmK(Number(e.target.value))}
                />
                <b>{mmK} unités</b>
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={mmSynthesize}
                  onChange={(e) => setMmSynthesize(e.target.checked)}
                />
                <span style={{ color: "var(--tx)", fontSize: 12.5 }}>
                  ✨ Synthèse VLM citée (VLM-Enhanced Query)
                </span>
              </label>
              <div />
              <button type="button" className="rg-go" onClick={() => void runAnything()} disabled={mmBusy}>
                {mmBusy ? "Analyse multimodale…" : "Lancer RAG-Anything"}
              </button>
            </div>
            {mmError ? <p className="rg-error">{mmError}</p> : null}
          </section>

          {mmResult ? (
            <>
              <p className="rg-facts">
                {mmResult.corpus.docs} source(s) · {mmResult.corpus.units} unités multimodales (📄{" "}
                {mmResult.corpus.byModality.text} · 📊 {mmResult.corpus.byModality.table} · 📐{" "}
                {mmResult.corpus.byModality.equation} · 🖼️ {mmResult.corpus.byModality.image}) · intention détectée :{" "}
                <b>{mmResult.detectedIntentModality}</b> · graphe : {mmResult.knowledgeGraph.nodeCount} entités &{" "}
                {mmResult.knowledgeGraph.crossModalEdges} ponts cross-modaux · vecteur : {mmResult.embedder.provider} (
                {mmResult.embedder.dimensions}d) · {mmResult.ms} ms
              </p>

              {mmResult.synthesis ? (
                <section className="rg-synth">
                  <header>
                    <b>✨ Réponse VLM-Enhanced Ancrée & Citée</b>
                    <span>
                      modèle : {mmResult.synthesis.model} · images VLM : {mmResult.synthesis.vlmImagesUsed} · sources :{" "}
                      {mmResult.synthesis.citations.join(", ")}
                    </span>
                  </header>
                  <p className="rg-synth-body">{mmResult.synthesis.answer}</p>
                </section>
              ) : null}

              <div className="rg-grid rg-grid--five">
                {(Object.keys(mmResult.stages) as AnythingStage[]).map((stage) => (
                  <section key={stage} className={`rg-col tone-${ANYTHING_STAGE_LABEL[stage].tone}`}>
                    <header>
                      <b>{ANYTHING_STAGE_LABEL[stage].title}</b>
                      <span>{ANYTHING_STAGE_LABEL[stage].note}</span>
                    </header>
                    {mmResult.stages[stage].length ? (
                      mmResult.stages[stage].map((hit) => (
                        <article key={`${stage}-${hit.id}`} className="rg-hit">
                          <div className="rg-hit-top">
                            <span className="rg-rank">{hit.rank}</span>
                            <span className={`rg-mod-badge rg-mod-badge--${hit.modality}`}>
                              {MODALITY_ICON[hit.modality]} {hit.modality}
                            </span>
                            <span className="rg-score">
                              {stage === "keyword"
                                ? fmt(hit.bm25)
                                : stage === "vector"
                                  ? fmt(hit.vector768)
                                  : stage === "graph"
                                    ? fmt(hit.graphScore)
                                    : stage === "fused"
                                      ? fmt(hit.fused)
                                      : fmt(hit.rerank)}
                            </span>
                          </div>
                          <b style={{ display: "block", fontSize: 11.8, marginTop: 4 }}>{hit.heading}</b>
                          {hit.analysis ? <div className="rg-analysis-line">{hit.analysis}</div> : null}
                          <p className="rg-quote">{hit.quote}</p>
                          <p className="rg-meta">
                            {hit.id} · {hit.source}
                            {hit.entities.length ? ` · 🔗 ${hit.entities.slice(0, 4).join(", ")}` : ""}
                          </p>
                        </article>
                      ))
                    ) : (
                      <p className="rg-empty">Aucune unité activée à cet étage.</p>
                    )}
                  </section>
                ))}
              </div>

              {/* Graphe de Connaissances Multimodal LightRAG */}
              <section className="rg-kg">
                <header>
                  <b>🕸️ Graphe de Connaissances Multimodal (LightRAG Cross-Modal Index)</b>
                  <span>
                    {mmResult.knowledgeGraph.nodeCount} entités extraites · {mmResult.knowledgeGraph.edgeCount} relations
                    dont <b>{mmResult.knowledgeGraph.crossModalEdges} ponts inter-modalités</b> (Texte ↔ Tableau ↔
                    Équation ↔ Image)
                  </span>
                </header>
                <div className="rg-kg-nodes">
                  {mmResult.knowledgeGraph.nodes.map((node) => (
                    <span key={node.id} className="rg-kg-node">
                      <b>{node.label}</b>
                      <small>
                        {node.modalities.map((m) => MODALITY_ICON[m]).join("")} ×{node.weight}
                      </small>
                    </span>
                  ))}
                </div>
                {mmResult.knowledgeGraph.edges.length > 0 && (
                  <div className="rg-kg-edges">
                    {mmResult.knowledgeGraph.edges.slice(0, 12).map((edge, i) => (
                      <div
                        key={`${edge.source}-${edge.target}-${i}`}
                        className={`rg-kg-edge ${edge.relation === "cross_modal" ? "rg-kg-edge--cross" : ""}`}
                      >
                        {nodeLabelById.get(edge.source) ?? edge.source}{" "}
                        <span style={{ color: "var(--accent)" }}>
                          ⟷ [{edge.relation === "cross_modal" ? "cross-modal" : "co-occ"}:{" "}
                          {edge.modalities.map((m) => MODALITY_ICON[m]).join("+")}]
                        </span>{" "}
                        {nodeLabelById.get(edge.target) ?? edge.target}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Transparence architecturale Serverless vs Python */}
              <section className="rg-arch-box">
                <b style={{ color: "var(--tx)", fontSize: 13 }}>
                  🏗️ Architecture & Adaptation Serverless ({mmResult.architectureNote.engine})
                </b>
                <div className="rg-arch-pills">
                  {mmResult.architectureNote.serverlessNative.map((item) => (
                    <span key={item}>✓ {item}</span>
                  ))}
                </div>
                <p style={{ margin: 0 }}>{mmResult.architectureNote.pythonDifference}</p>
              </section>
            </>
          ) : null}
        </>
      ) : (
        /* ── MOTEUR CLASSIQUE 4 ÉTAGES & BANC D'ESSAI ÉTIQUETÉ ── */
        <>
          <section className="rg-form">
            <label className="rg-field rg-field--wide">
              <span>Question</span>
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void runClassic()}
                placeholder="Que cherche-t-on ?"
              />
            </label>
            <div className="rg-suggest">
              {CLASSIC_QUESTIONS.map((one) => (
                <button key={one} type="button" onClick={() => setQuestion(one)}>
                  {one.length > 46 ? `${one.slice(0, 46)}…` : one}
                </button>
              ))}
            </div>

            <div className="rg-mode" role="group" aria-label="Corpus">
              {(
                [
                  ["demo", "Corpus de démonstration · 8 documents"],
                  ["text", "Mon texte"],
                  ["url", "Une page web"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
                  {label}
                </button>
              ))}
            </div>

            {mode === "text" ? (
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={5}
                placeholder="Collez un texte, un contrat, une note — il sera découpé puis indexé ici."
              />
            ) : null}
            {mode === "url" ? (
              <input
                className="rg-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://…"
              />
            ) : null}

            <div className="rg-knobs">
              <label>
                <span>Taille d&apos;un morceau</span>
                <input
                  type="range"
                  min={200}
                  max={2000}
                  step={100}
                  value={size}
                  onChange={(event) => setSize(Number(event.target.value))}
                />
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
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={k}
                  onChange={(event) => setK(Number(event.target.value))}
                />
                <b>{k}</b>
              </label>
              <button type="button" className="rg-go" onClick={() => void runClassic()} disabled={busy}>
                {busy ? "Recherche…" : "Chercher"}
              </button>
            </div>
            {error ? <p className="rg-error">{error}</p> : null}
          </section>

          {result ? (
            <>
              <p className="rg-facts">
                {result.corpus.docs} document(s) · {result.corpus.chunks} morceaux · découpage {result.corpus.strategy}{" "}
                à {result.corpus.size} caractères · index en {result.indexMs} ms · réponse en {result.ms} ms · embedding
                : {result.embedder.kind}, sans clé
              </p>

              <div className="rg-grid">
                {(Object.keys(result.stages) as ClassicStage[]).map((stage) => (
                  <section key={stage} className={`rg-col tone-${CLASSIC_STAGE_LABEL[stage].tone}`}>
                    <header>
                      <b>{CLASSIC_STAGE_LABEL[stage].title}</b>
                      <span>{CLASSIC_STAGE_LABEL[stage].note}</span>
                    </header>
                    {result.stages[stage].length ? (
                      result.stages[stage].map((hit) => (
                        <article key={`${stage}-${hit.id}`} className="rg-hit">
                          <div className="rg-hit-top">
                            <span className="rg-rank">{hit.rank}</span>
                            <b>{hit.heading || hit.source}</b>
                            <span className="rg-score">
                              {stage === "keyword"
                                ? fmt(hit.bm25)
                                : stage === "vector"
                                  ? fmt(hit.cosine)
                                  : stage === "fused"
                                    ? fmt(hit.fused)
                                    : fmt(hit.rerank)}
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
                      <p className="rg-empty">Aucun morceau : cette étape n&apos;a rien trouvé pour cette question.</p>
                    )}
                  </section>
                ))}
              </div>

              <section className="rg-answer">
                <header>
                  <b>Ce que l&apos;agent lirait</b>
                  <span>
                    les {result.stages.reranked.length} morceaux du dernier étage, avec leur source — c&apos;est cette
                    liste, et pas autre chose, qui part dans le prompt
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
                <b>Le banc d&apos;essai</b>
                <span>
                  8 documents, 12 questions étiquetées, 3 découpages × 3 tailles × 4 étages. Aucun modèle, aucun prix.
                </span>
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
                            {CLASSIC_STAGE_LABEL[stage as ClassicStage].title}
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
              </>
            ) : (
              <p className="rg-note">
                Le banc mesure recall@3 et MRR pour chaque étage, et le dit même quand le résultat n&apos;est pas
                flatteur.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
