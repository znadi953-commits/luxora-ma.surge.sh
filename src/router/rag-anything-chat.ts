/* src/router/rag-anything-chat.ts
 * Pont serveur entre /chat (`/api/router/chat`) et le moteur natif RAG-Anything
 * (`src/rag/rag-anything.ts` : 5 étages BM25 + Vecteur 768d + Graphe LightRAG + Triple RRF + Rerank Multimodal).
 */

import { runRagAnything, type Modality } from "@/rag/rag-anything";

export const RAG_ANYTHING_TRIGGER =
  /(?:\brag[-\s]?anything\b|\blightrag\b|\bgraphe\s+multimodal\b|\bcross[-\s]?modal\s+rag\b|بحث\s+متعدد\s+الوسائط)/i;

export async function runRagAnythingForChat(
  userMessage: string,
  assistantName: string,
  attachedImages?: string[],
  signal?: AbortSignal
): Promise<{
  executed: boolean;
  statusLabel?: string;
  notice?: string;
  evidenceBlock?: string;
}> {
  const isDedicatedAssistant = /rag[-\s]?anything|lightrag/i.test(assistantName);
  const isExplicitTrigger = RAG_ANYTHING_TRIGGER.test(userMessage);

  if (!isDedicatedAssistant && !isExplicitTrigger) {
    return { executed: false };
  }

  // Si l'utilisateur a collé un long texte / tableau / formules (> 260 car.) ou joint des images,
  // on indexe directement ses pièces + son contexte ; sinon on interroge le corpus multimodal vérifié du studio.
  const customDocs: {
    id: string;
    source: string;
    heading: string;
    text: string;
    forcedModality?: Modality;
    imageDataUrl?: string;
  }[] = [];

  if (userMessage.length > 260 || userMessage.includes("| ---") || userMessage.includes("$$")) {
    customDocs.push({
      id: "chat-doc",
      source: "Contenu fourni dans /chat",
      heading: "Document / Tableau / Formule du message",
      text: userMessage.slice(0, 80_000),
    });
  }

  if (attachedImages && attachedImages.length > 0) {
    attachedImages.slice(0, 3).forEach((dataUrl, i) => {
      customDocs.push({
        id: `chat-img-${i + 1}`,
        source: `Image jointe #${i + 1}`,
        heading: `Image jointe #${i + 1} (VLM-Enhanced)`,
        text: `Pièce visuelle #${i + 1} jointe directement dans /chat pour analyse VLM-Enhanced Query.`,
        forcedModality: "image",
        imageDataUrl: dataUrl,
      });
    });
  }

  const out = await runRagAnything({
    question: userMessage.slice(0, 1200),
    docs: customDocs.length > 0 ? customDocs : undefined,
    k: 5,
    synthesize: false,
    signal,
  });

  const topHits = out.stages.reranked
    .map(
      (h) =>
        `- [${h.id}] (${h.modality.toUpperCase()} · ${h.source} · rerank=${h.rerank ?? "—"} · graphe=${
          h.graphScore ?? "—"
        })${h.analysis ? ` | ${h.analysis}` : ""}\n  Extrait : ${h.quote}`
    )
    .join("\n");

  const topEdges = out.knowledgeGraph.edges
    .slice(0, 8)
    .map((e) => `${e.source} --[${e.relation}: ${e.modalities.join("+")}]--> ${e.target}`)
    .join("\n");

  const evidenceBlock = [
    "PREUVES MULTIMODALES & GRAPHE LIGHTRAG (exécutées sur le serveur par `runRagAnything`) :",
    `- Intention multimodale détectée : ${out.detectedIntentModality}`,
    `- Corpus indexé : ${out.corpus.docs} source(s), ${out.corpus.units} unités (Texte=${out.corpus.byModality.text}, Tableaux=${out.corpus.byModality.table}, Équations=${out.corpus.byModality.equation}, Images=${out.corpus.byModality.image})`,
    `- Embedder 768-d : ${out.embedder.provider}`,
    `- Graphe Cross-Modal : ${out.knowledgeGraph.nodeCount} entités, ${out.knowledgeGraph.crossModalEdges} ponts inter-modalités`,
    topEdges ? `\nRelations du Graphe :\n${topEdges}` : "",
    `\nUnités classées (Étage 5 · Rerank Multimodal) :\n${topHits || "(aucune unité)"}`,
    "\nCONSIGNE STRICTE : Appuie ta réponse sur ces preuves et cite chaque identifiant entre crochets ex. `[tarifs-packs#u01]`. Pour importer des fichiers complets PDF/DOCX/XLSX/PPTX/Images jusqu'à 10 Mo, mentionne aussi le studio dédié `/rag`.",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    executed: true,
    statusLabel: "🧠 RAG-Anything — indexation multimodale & graphe LightRAG…",
    notice: `🧠 Moteur RAG-Anything + LightRAG exécuté (${out.ms} ms) : ${out.corpus.units} unités multimodales, ${out.knowledgeGraph.crossModalEdges} ponts cross-modaux, Triple Fusion RRF (${out.embedder.provider}).`,
    evidenceBlock,
  };
}
