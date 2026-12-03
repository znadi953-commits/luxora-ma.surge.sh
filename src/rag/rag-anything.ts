/**
 * src/rag/rag-anything.ts
 * Implémentation Serverless native (TypeScript / Next.js) de l'architecture
 * HKUDS/RAG-Anything (arXiv:2510.12323) + LightRAG :
 *
 *   Étage 1 — Parsing universel sans LibreOffice ni Python/MinerU :
 *             PDF (pdfjs-dist + NFKC arabe), XLSX/XLS/CSV (SheetJS tableur),
 *             DOCX/PPTX/DOC/PPT (office-oxide Rust/WASM), JSON/MD/TXT,
 *             et Images PNG/JPG/WEBP (sharp + analyseur visuel VLM).
 *   Étage 2 — Décomposition multimodale spécialisée :
 *             `text` (hiérarchie de sections) · `table` (stats numériques auto) ·
 *             `equation` (formules LaTeX & symboles) · `image` (caption VLM + dataUrl).
 *   Étage 3 — Graphe de Connaissances Multimodal (style LightRAG) :
 *             extraction d'entités typées (FR/AR/Darija/EN) + arêtes `belongs_to`,
 *             `co_occurs` et `cross_modal` (texte ↔ tableau ↔ équation ↔ image).
 *   Étage 4 — Recherche Hybride à 5 classements explicites :
 *             1. BM25 lexical · 2. Vecteur neuronal 768-d (Gemini/HF/n-gram) ·
 *             3. Traversée du Graphe LightRAG (1–2 sauts) · 4. Triple Fusion RRF ·
 *             5. Reranker sensible à la modalité de la question.
 *   Étage 5 — Synthèse VLM ancrée avec citations (`[Doc#Chunk]`) + injection directe
 *             des images pertinentes dans le modèle Vision (VLM-Enhanced Query).
 */

import path from "node:path";
import * as XLSX from "xlsx";

import { bm25, build, type Doc } from "./pipeline";
import {
  cosineSimilarity,
  deterministicEmbed768,
  embedMultilingual,
} from "./neural-embedder";
import { STOP_WORDS } from "./stop";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

export type Modality = "text" | "table" | "equation" | "image";

export type EntityKind =
  | "product"
  | "metric"
  | "formula"
  | "regulation"
  | "concept"
  | "visual";

export interface MultimodalUnit {
  id: string;
  docId: string;
  source: string;
  heading: string;
  modality: Modality;
  body: string;
  tokens: number;
  /** Statistiques automatiques pour les tableaux ou variables pour les équations */
  analysis?: string;
  /** Miniature data:image/... conservée pour VLM-Enhanced Query */
  imageDataUrl?: string;
  entities: string[];
}

export interface GraphNode {
  id: string;
  label: string;
  kind: EntityKind;
  modalities: Modality[];
  unitIds: string[];
  weight: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: "cross_modal" | "co_occurs" | "belongs_to";
  modalities: Modality[];
  weight: number;
  evidenceUnitId: string;
}

export interface MultimodalHit {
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

export type AnythingStage = "keyword" | "vector" | "graph" | "fused" | "reranked";

export interface RagAnythingOutput {
  ok: true;
  question: string;
  detectedIntentModality: Modality | "hybrid";
  corpus: {
    docs: number;
    units: number;
    byModality: Record<Modality, number>;
    sources: string[];
  };
  embedder: {
    provider: string;
    dimensions: 768;
  };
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
}

/* ── Corpus Multimodal de démonstration (Texte + Tableaux + LaTeX + Schéma Visuel) ── */

export const MULTIMODAL_DEMO_DOCS: {
  id: string;
  source: string;
  heading: string;
  text: string;
  forcedModality?: Modality;
}[] = [
  {
    id: "tarifs-packs",
    source: "luxora-packs-2026.xlsx · Feuille 1",
    heading: "Barème Vérifié Packs PME & Lead Catcher (2026)",
    text: `| Offre | Segment | Prix Mensuel | Setup | Délai Livraison | Taux Réponse | Plafond FinOps |
| --- | --- | --- | --- | --- | --- | --- |
| Pack Starter | TPE Maroc | 99 MAD | 0 MAD | 2 jours | 95% | 35 MAD |
| Pack Pro | PME Maroc | 199 MAD | 0 MAD | 3 jours | 98% | 75 MAD |
| Pack Scale | ETI Multi-agents | 299 MAD | 0 MAD | 5 jours | 99% | 120 MAD |
| Lead Catcher Starter | SaaS Global | 19 USD | 0 USD | 1 jour | 99% | 8 USD |
| Lead Catcher Business | Cliniques & Immo | 49 USD | 0 USD | 2 jours | 99.5% | 20 USD |
| Lead Catcher Premium | Multi-agences | 99 USD | 0 USD | 3 jours | 99.9% | 45 USD |`,
  },
  {
    id: "formules-rag-finops",
    source: "architecture-formules.tex",
    heading: "Équations Mathématiques : Fusion Vector-Graph & Garde-fou FinOps MAD",
    text: `Formule de Triple Fusion RRF (BM25 + Vecteur 768d + Graphe LightRAG) avec pondération multimodale :

$$\\text{Score}_{\\text{RRF}}(u) = \\alpha_{\\text{mod}}(u) \\cdot \\sum_{c \\in \\{\\text{BM25}, \\text{Vec}_{768}, \\text{Graph}\\}} \\frac{w_c}{60 + \\text{rang}_c(u)}$$

Formule de rentabilité PME à 90 jours (méthode 90 jours) :

$$\\text{ROI}_{90\\text{j}} = \\frac{\\text{Revenu}_{\\text{leads}} - (C_{\\text{setup}} + 3 \\times C_{\\text{mensuel}})}{C_{\\text{setup}} + 3 \\times C_{\\text{mensuel}}} \\times 100$$

Contrainte déterministe du Garde-fou FinOps MAD par locataire :

$$C_{\\text{requête}} = \\frac{T_{\\text{entrée}} \\cdot p_{\\text{in}} + T_{\\text{sortie}} \\cdot p_{\\text{out}}}{10^6} \\le \\text{Plafond}_{\\text{MAD}}$$`,
  },
  {
    id: "schema-architecture-vlm",
    source: "diagramme-pipeline-tier1.png (Schéma VLM)",
    heading: "Schéma Visuel : Architecture RAG-Anything & Gouvernance HITL",
    forcedModality: "image",
    text: `[Analyse Visuelle VLM du Schéma d'Architecture]
Diagramme de flux horizontal en 5 blocs reliés par flèches directionnelles :
1. Entrée Client (WhatsApp / Web / Vocal Darija) -> Passe par la barre de conformité UE AI Act Art. 50 & Loi 09-08 CNDP.
2. Parseur Multimodal (PDF pdfjs, Word/PPT office-oxide, Excel SheetJS, Image Gemini Vision) -> Découpe en unités Texte, Tableau, Équation LaTeX et Image.
3. Indexation Double LightRAG -> Stocke simultanément les Vecteurs 768-d (Gemini text-embedding-004 / pgvector) et le Graphe d'Entités Cross-Modal.
4. Contrôle SOP Manifest & FinOps MAD -> Vérifie les prix du Pack Starter (99 MAD) / Pack Pro (199 MAD) / Lead Catcher (19-99 USD) ; interdit toute invention hors barème.
5. Porte HITL Telegram HMAC & Relais WhatsApp 1-clic -> Si action sensible ou ESCALADE, envoie le dossier résumé au conseiller humain sans répétition client.`,
  },
  {
    id: "conformite-terrain",
    source: "guide-conformite-service-client-2026.pdf",
    heading: "Conformité Légale AI Act Art. 50, Jurisprudence Air Canada & Standard Qonto",
    text: `# Conformité et Retours d'Expérience Service Client (2026)

Depuis le 2 août 2026, l'Article 50 du Règlement européen sur l'IA (AI Act) et la Loi 09-08 (CNDP Maroc) imposent d'informer explicitement tout utilisateur qu'il échange avec un agent IA.

## Garde-fou Jurisprudence Air Canada & Cursor
Un tribunal a condamné Air Canada suite à un tarif inventé par son chatbot : l'entreprise est légalement engagée par chaque réponse de son agent. Dans Luxora Studio, le module SOP Manifest bloque toute remise inventée sur le Pack Starter, Pack Pro ou Lead Catcher et déclenche immédiatement l'action ESCALADE.

## Validation Humaine HITL (Standard Qonto & Bouygues Telecom)
87% des clients exigent un accès rapide à un conseiller humain (étude Gartner). Lors d'un transfert via le bouton WhatsApp 1-clic, le résumé structuré et les 6 derniers échanges sont transmis automatiquement afin d'éviter toute répétition.`,
  },
];

/* ── Analyseurs spécialisés par modalité (Tableaux, Équations, Texte) ── */

function analyzeMarkdownTable(tableText: string): string {
  const lines = tableText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|") && l.endsWith("|"));
  if (lines.length < 3) return "Tableau structuré";

  const parseRow = (line: string) =>
    line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim());

  const headers = parseRow(lines[0]);
  const dataRows = lines
    .slice(2)
    .filter((l) => !/^\|[\s\-:|]+\|$/.test(l))
    .map(parseRow);

  const colSummaries: string[] = [];
  headers.forEach((header, colIdx) => {
    if (!header) return;
    const nums: number[] = [];
    for (const row of dataRows) {
      const cell = row[colIdx] ?? "";
      const match = cell.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
      if (match) {
        const val = Number(match[0]);
        if (Number.isFinite(val)) nums.push(val);
      }
    }
    if (nums.length >= 2) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const sum = nums.reduce((a, b) => a + b, 0);
      const avg = sum / nums.length;
      colSummaries.push(`${header}: min=${min}, max=${max}, moy=${Number(avg.toFixed(1))}`);
    }
  });

  return `${dataRows.length} lignes × ${headers.length} colonnes${
    colSummaries.length ? ` · Stats: ${colSummaries.slice(0, 3).join(" | ")}` : ""
  }`;
}

function analyzeEquation(eqText: string): string {
  const symbols = new Set<string>();
  const textCommands = eqText.matchAll(/\\text\{([^}]{1,30})\}/g);
  for (const m of textCommands) symbols.add(m[1].trim());
  const vars = eqText.matchAll(/\b([A-Za-z]{1,4}_\{?[A-Za-z0-9\\]+\}?|\bROI\b|\bRRF\b|\bBM25\b)/g);
  for (const m of vars) symbols.add(m[1].replace(/[\\{}]/g, ""));
  const list = [...symbols].slice(0, 6);
  return `Formule mathématique LaTeX${list.length ? ` · Variables: ${list.join(", ")}` : ""}`;
}

/* ── Extraction d'entités multilingues & construction du Graphe LightRAG ── */

const KNOWN_PATTERNS: { kind: EntityKind; rx: RegExp }[] = [
  {
    kind: "product",
    rx: /\b(Pack Starter|Pack Pro|Pack Scale|Lead Catcher(?:\s+(?:Starter|Business|Premium))?|SOP Manifest|FinOps MAD|LightRAG|RAG-Anything|Telegram HITL|Gemini(?:\s+Vision)?)\b/gi,
  },
  {
    kind: "regulation",
    rx: /\b(AI Act(?:\s+Art\.\s*50)?|Article 50|CNDP|Loi 09-08|Air Canada|Qonto|Bouygues Telecom|Gartner)\b/gi,
  },
  {
    kind: "formula",
    rx: /\b(RRF|BM25|ROI[_\s]?90j|Plafond[_\s]?MAD|text-embedding-004|pgvector|768-d)\b/gi,
  },
  {
    kind: "metric",
    rx: /\b(\d+(?:[.,]\d+)?\s*(?:MAD|DH|USD|\$|€|%|jours?|ms))\b/gi,
  },
];

function canonicalEntity(raw: string): { id: string; label: string } {
  const clean = raw.replace(/\s+/g, " ").trim();
  const lower = clean
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  // Regrouper variantes proches
  if (lower.includes("ai act") || lower === "article 50") {
    return { id: "ent:ai-act-art50", label: "AI Act Art. 50" };
  }
  if (lower.includes("cndp") || lower.includes("09-08")) {
    return { id: "ent:cndp-09-08", label: "Loi 09-08 CNDP" };
  }
  if (lower.startsWith("lead catcher")) {
    return { id: "ent:lead-catcher", label: "Lead Catcher" };
  }
  if (lower.includes("roi") && lower.includes("90")) {
    return { id: "ent:roi-90j", label: "ROI 90j" };
  }
  if (lower.includes("plafond") && lower.includes("mad")) {
    return { id: "ent:plafond-mad", label: "Plafond MAD" };
  }
  if (lower.includes("finops")) {
    return { id: "ent:finops-mad", label: "FinOps MAD" };
  }
  if (lower.includes("telegram") || lower.includes("hitl")) {
    return { id: "ent:telegram-hitl", label: "Telegram HITL" };
  }
  return {
    id: `ent:${lower.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}`,
    label: clean,
  };
}

export function extractEntities(text: string, heading = ""): { id: string; label: string; kind: EntityKind }[] {
  const combined = `${heading}\n${text}`;
  const found = new Map<string, { id: string; label: string; kind: EntityKind }>();

  for (const { kind, rx } of KNOWN_PATTERNS) {
    for (const match of combined.matchAll(rx)) {
      const { id, label } = canonicalEntity(match[0]);
      if (id.length > 5 && !found.has(id)) {
        found.set(id, { id, label, kind });
      }
    }
  }

  // Extraction générique de syntagmes capitalisés / termes techniques significatifs (pour documents uploadés)
  const capMatches = combined.matchAll(/\b([A-ZÀ-Ÿ][\p{L}\p{N}-]{2,}(?:\s+[A-ZÀ-Ÿ][\p{L}\p{N}-]{2,}){0,2})\b/gu);
  for (const m of capMatches) {
    const candidate = m[1].trim();
    if (STOP_WORDS.has(candidate.toLowerCase()) || candidate.length < 4) continue;
    const { id, label } = canonicalEntity(candidate);
    if (!found.has(id) && found.size < 18) {
      found.set(id, { id, label, kind: "concept" });
    }
  }

  // Termes arabes significatifs (2+ mots ou mots clés techniques)
  const arMatches = combined.matchAll(/([\u0600-\u06FF]{4,}(?:\s+[\u0600-\u06FF]{4,})?)/gu);
  for (const m of arMatches) {
    const candidate = m[1].trim();
    const { id, label } = canonicalEntity(candidate);
    if (!found.has(id) && found.size < 22) {
      found.set(id, { id, label, kind: "concept" });
    }
  }

  return [...found.values()].slice(0, 14);
}

/* ── Étape 2 : Décomposition d'un document en unités multimodales ── */

export function decomposeIntoMultimodalUnits(
  docs: { id: string; source: string; heading?: string; text: string; forcedModality?: Modality; imageDataUrl?: string }[],
  chunkSize = 700
): { units: MultimodalUnit[]; entityKindMap: Map<string, { label: string; kind: EntityKind }> } {
  const units: MultimodalUnit[] = [];
  const entityKindMap = new Map<string, { label: string; kind: EntityKind }>();

  const pushUnit = (
    docId: string,
    source: string,
    heading: string,
    modality: Modality,
    body: string,
    extra?: { analysis?: string; imageDataUrl?: string }
  ) => {
    const clean = body.trim();
    if (!clean) return;
    const id = `${docId}#u${(units.length + 1).toString().padStart(2, "0")}`;
    const ents = extractEntities(clean, heading);
    for (const e of ents) {
      if (!entityKindMap.has(e.id)) entityKindMap.set(e.id, { label: e.label, kind: e.kind });
    }
    units.push({
      id,
      docId,
      source,
      heading: heading || source,
      modality,
      body: clean,
      tokens: Math.max(1, Math.round(clean.length / 3.6)),
      analysis: extra?.analysis,
      imageDataUrl: extra?.imageDataUrl,
      entities: ents.map((e) => e.id),
    });
  };

  for (const doc of docs) {
    const raw = (doc.text ?? "").replace(/\r\n/g, "\n").trim();
    if (!raw) continue;

    if (doc.forcedModality === "image" || doc.imageDataUrl) {
      pushUnit(doc.id, doc.source, doc.heading ?? doc.source, "image", raw, {
        analysis: doc.imageDataUrl ? "Image analysée par VLM + prête pour VLM-Enhanced Query" : "Schéma visuel indexé",
        imageDataUrl: doc.imageDataUrl,
      });
      continue;
    }

    // Séparer les blocs d'équations LaTeX $$...$$ ou \[...\]
    let working = raw;
    const eqBlocks: string[] = [];
    working = working.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\begin\{equation\*?\}[\s\S]+?\\end\{equation\*?\})/g, (match) => {
      const idx = eqBlocks.length;
      eqBlocks.push(match.trim());
      return `\n\n@@EQUATION_BLOCK_${idx}@@\n\n`;
    });

    // Parcourir paragraphe par paragraphe / section par section
    let currentHeading = doc.heading ?? doc.source;
    const blocks = working.split(/\n\s*\n/);
    let textBuffer = "";

    const flushText = () => {
      if (!textBuffer.trim()) return;
      const body = textBuffer.trim();
      textBuffer = "";
      if (body.length <= chunkSize) {
        pushUnit(doc.id, doc.source, currentHeading, "text", body);
      } else {
        const step = Math.max(200, chunkSize - 100);
        for (let i = 0; i < body.length; i += step) {
          pushUnit(doc.id, doc.source, currentHeading, "text", body.slice(i, i + chunkSize));
          if (i + chunkSize >= body.length) break;
        }
      }
    };

    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;

      // Titre Markdown
      if (/^#{1,4}\s+\S/.test(trimmed) && !trimmed.includes("\n")) {
        flushText();
        currentHeading = trimmed.replace(/^#{1,4}\s+/, "").trim();
        continue;
      }

      // Bloc équation extrait
      const eqMatch = trimmed.match(/^@@EQUATION_BLOCK_(\d+)@@$/);
      if (eqMatch) {
        const contextBefore = textBuffer.trim().split("\n").slice(-1)[0] ?? "";
        flushText();
        const eqBody = eqBlocks[Number(eqMatch[1])] ?? "";
        const fullEq = contextBefore ? `${contextBefore}\n${eqBody}` : eqBody;
        pushUnit(doc.id, doc.source, currentHeading, "equation", fullEq, {
          analysis: analyzeEquation(fullEq),
        });
        continue;
      }

      // Tableau Markdown
      const lines = trimmed.split("\n").map((l) => l.trim());
      const pipeLines = lines.filter((l) => l.startsWith("|") && l.endsWith("|"));
      if (pipeLines.length >= 2 && pipeLines.length >= lines.length * 0.6) {
        flushText();
        pushUnit(doc.id, doc.source, currentHeading, "table", trimmed, {
          analysis: analyzeMarkdownTable(trimmed),
        });
        continue;
      }

      // Texte standard
      if ((textBuffer + "\n\n" + trimmed).length <= chunkSize) {
        textBuffer = textBuffer ? `${textBuffer}\n\n${trimmed}` : trimmed;
      } else {
        flushText();
        textBuffer = trimmed;
      }
    }
    flushText();
  }

  return { units, entityKindMap };
}

/* ── Étape 3 : Construction du Graphe de Connaissances Multimodal (LightRAG) ── */

export function buildMultimodalKnowledgeGraph(
  units: MultimodalUnit[],
  entityKindMap: Map<string, { label: string; kind: EntityKind }>
): { nodes: GraphNode[]; edges: GraphEdge[]; crossModalEdges: number } {
  const nodeMap = new Map<string, GraphNode>();

  for (const unit of units) {
    for (const entId of unit.entities) {
      const info = entityKindMap.get(entId) ?? { label: entId.replace(/^ent:/, ""), kind: "concept" as EntityKind };
      const existing = nodeMap.get(entId);
      if (!existing) {
        nodeMap.set(entId, {
          id: entId,
          label: info.label,
          kind: info.kind,
          modalities: [unit.modality],
          unitIds: [unit.id],
          weight: 1,
        });
      } else {
        existing.weight += 1;
        if (!existing.modalities.includes(unit.modality)) existing.modalities.push(unit.modality);
        if (!existing.unitIds.includes(unit.id)) existing.unitIds.push(unit.id);
      }
    }
  }

  const edgeMap = new Map<string, GraphEdge>();
  for (const unit of units) {
    const ents = unit.entities;
    for (let i = 0; i < ents.length; i++) {
      for (let j = i + 1; j < ents.length; j++) {
        const [a, b] = ents[i] < ents[j] ? [ents[i], ents[j]] : [ents[j], ents[i]];
        const key = `${a}__${b}`;
        const nodeA = nodeMap.get(a);
        const nodeB = nodeMap.get(b);
        const combinedModalities = [
          ...new Set([...(nodeA?.modalities ?? []), ...(nodeB?.modalities ?? []), unit.modality]),
        ];
        const isCrossModal = combinedModalities.length > 1;
        const cur = edgeMap.get(key);
        if (!cur) {
          edgeMap.set(key, {
            source: a,
            target: b,
            relation: isCrossModal ? "cross_modal" : "co_occurs",
            modalities: combinedModalities,
            weight: isCrossModal ? 1.5 : 1,
            evidenceUnitId: unit.id,
          });
        } else {
          cur.weight = Number((cur.weight + (isCrossModal ? 0.8 : 0.5)).toFixed(2));
          for (const m of combinedModalities) {
            if (!cur.modalities.includes(m)) cur.modalities.push(m);
          }
          if (cur.modalities.length > 1) cur.relation = "cross_modal";
        }
      }
    }
  }

  const nodes = [...nodeMap.values()].sort((a, b) => b.modalities.length - a.modalities.length || b.weight - a.weight);
  const edges = [...edgeMap.values()].sort((a, b) => b.weight - a.weight);
  const crossModalEdges = edges.filter((e) => e.relation === "cross_modal").length;

  return { nodes, edges, crossModalEdges };
}

/* ── Détection de l'intention multimodale de la requête ── */

export function detectQueryModalityIntent(question: string): Modality | "hybrid" {
  const q = question.toLowerCase();
  if (/(tableau|table|excel|xlsx|csv|colonne|moyenne|comparatif|barème|tarif|prix|شحال|بشحال|جدول|ثمن|أثمنة)/i.test(q)) {
    return "table";
  }
  if (/(formule|équation|equation|latex|calcul|math|roi|rrf|معادلة|حساب|صيغة)/i.test(q)) {
    return "equation";
  }
  if (/(image|schéma|schema|diagramme|figure|graphe visuel|photo|صورة|رسم|مخطط)/i.test(q)) {
    return "image";
  }
  return "hybrid";
}

/* ── Étape 1 : Parsing de fichiers binaires uploadés (PDF, Office, Tableurs, Images) ── */

export async function parseUploadedMultimodalFile(
  name: string,
  mime: string,
  bytes: Uint8Array,
  options: { useVlm?: boolean; signal?: AbortSignal } = {}
): Promise<{
  id: string;
  source: string;
  heading: string;
  text: string;
  forcedModality?: Modality;
  imageDataUrl?: string;
}[]> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const baseId = name.replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 40) || "file";

  // 1. Images (PNG, JPG, WEBP) -> Sharp + VLM Visual Content Analyzer
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
    const sharpMod = (await import("sharp")).default;
    const meta = await sharpMod(Buffer.from(bytes)).metadata();
    const resized = await sharpMod(Buffer.from(bytes))
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    const dataUrl = `data:image/webp;base64,${resized.toString("base64")}`;

    let caption = `Image ${name} (${meta.width ?? "?"}×${meta.height ?? "?"} px).`;
    if (options.useVlm !== false) {
      try {
        const vlmPrompt =
          "Analyse cette image de manière exhaustive pour un index RAG-Anything : décris le texte visible mot pour mot (OCR), les tableaux/chiffres éventuels, les schémas/flèches et les entités clés. Sois précis et factuel.";
        const res = await routeChatComplete(
          "auto",
          [{ role: "user", content: vlmPrompt, images: [dataUrl] }],
          { maxTokens: 700, temperature: 0.1, signal: options.signal }
        );
        if (res.content.trim()) {
          caption = `[Analyse Visuelle VLM — ${res.model}]\n${res.content.trim()}`;
        }
      } catch {
        /* conserve la description géométrique si aucun modèle vision ne répond */
      }
    }

    return [
      {
        id: baseId,
        source: name,
        heading: `Image · ${name}`,
        text: caption,
        forcedModality: "image",
        imageDataUrl: dataUrl,
      },
    ];
  }

  // 2. Tableurs Excel / CSV -> Conversion en tableaux Markdown feuille par feuille
  if (["xlsx", "xls", "csv"].includes(ext) || mime.includes("spreadsheet") || mime.includes("excel") || mime === "text/csv") {
    const wb = XLSX.read(bytes, { type: "array" });
    const out: { id: string; source: string; heading: string; text: string }[] = [];
    for (const sheetName of wb.SheetNames.slice(0, 8)) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
      }) as unknown[][];
      if (!rows.length) continue;
      const capped = rows.slice(0, 80);
      const width = Math.max(...capped.map((r) => r.length), 1);
      const norm = capped.map((r) =>
        Array.from({ length: width }, (_, i) =>
          String(r[i] ?? "")
            .replace(/\|/g, "\\|")
            .replace(/\r?\n/g, " ")
            .trim()
        )
      );
      const sep = Array.from({ length: width }, () => "---");
      const mdTable = [norm[0], sep, ...norm.slice(1)].map((r) => `| ${r.join(" | ")} |`).join("\n");
      out.push({
        id: `${baseId}-${sheetName}`,
        source: `${name} · ${sheetName}`,
        heading: `${name} — ${sheetName}`,
        text: mdTable,
      });
    }
    if (out.length) return out;
  }

  // 3. PDF -> Extraction page par page avec normalisation NFKC arabe
  if (ext === "pdf" || mime === "application/pdf") {
    const canvasMod = await import("@napi-rs/canvas");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    Object.assign(globalThis, {
      DOMMatrix: canvasMod.DOMMatrix,
      ImageData: canvasMod.ImageData,
      Path2D: canvasMod.Path2D,
    });
    const pdfOptions = {
      data: new Uint8Array(bytes),
      disableWorker: true,
      isEvalSupported: false,
      cMapUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "cmaps")}${path.sep}`,
      cMapPacked: true,
      standardFontDataUrl: `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts")}${path.sep}`,
    } as unknown as Parameters<typeof getDocument>[0];
    const pdf = await getDocument(pdfOptions).promise;
    try {
      const maxPages = Math.min(pdf.numPages, 30);
      const out: { id: string; source: string; heading: string; text: string }[] = [];
      for (let p = 1; p <= maxPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        let txt = "";
        for (const rawItem of content.items) {
          const item = rawItem as { str?: string; hasEOL?: boolean };
          if (typeof item.str !== "string") continue;
          txt += item.str + (item.hasEOL ? "\n" : " ");
        }
        const cleaned = txt.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
        const normalized = /[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(cleaned) ? cleaned.normalize("NFKC") : cleaned;
        page.cleanup();
        if (normalized) {
          out.push({
            id: `${baseId}-p${p}`,
            source: `${name} · p.${p}`,
            heading: `${name} (Page ${p})`,
            text: normalized,
          });
        }
      }
      if (out.length) return out;
    } finally {
      await pdf.destroy();
    }
  }

  // 4. Documents Office (DOCX, PPTX, DOC, PPT) -> office-oxide natif sans LibreOffice
  if (["docx", "pptx", "doc", "ppt"].includes(ext)) {
    const { Document: OxideDocument } = await import("office-oxide");
    const doc = OxideDocument.fromBytes(bytes, ext as "docx" | "pptx" | "doc" | "ppt");
    try {
      const plain = doc.plainText().trim();
      if (plain) {
        return [{ id: baseId, source: name, heading: name, text: plain.slice(0, 150_000) }];
      }
    } finally {
      doc.close();
    }
  }

  // 5. Texte brut / Markdown / JSON
  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();
  return [
    {
      id: baseId,
      source: name,
      heading: name,
      text: decoded.slice(0, 150_000),
    },
  ];
}

/* ── Pipeline complet RAG-Anything (5 étages + Synthèse VLM optionnelle) ── */

export async function runRagAnything(params: {
  question: string;
  docs?: {
    id: string;
    source: string;
    heading?: string;
    text: string;
    forcedModality?: Modality;
    imageDataUrl?: string;
  }[];
  k?: number;
  chunkSize?: number;
  modalityFilter?: Modality | "all";
  dryRunEmbeddings?: boolean;
  synthesize?: boolean;
  signal?: AbortSignal;
}): Promise<RagAnythingOutput> {
  const started = Date.now();
  const k = Math.max(1, Math.min(15, params.k ?? 5));
  const inputDocs = params.docs && params.docs.length > 0 ? params.docs : MULTIMODAL_DEMO_DOCS;

  // Étage 2 : Décomposition multimodale
  const { units, entityKindMap } = decomposeIntoMultimodalUnits(inputDocs, params.chunkSize ?? 700);

  // Étage 3 : Graphe de Connaissances LightRAG
  const kg = buildMultimodalKnowledgeGraph(units, entityKindMap);

  const byModality: Record<Modality, number> = { text: 0, table: 0, equation: 0, image: 0 };
  for (const u of units) byModality[u.modality] += 1;

  // Filtrage optionnel par modalité
  const candidateUnits =
    params.modalityFilter && params.modalityFilter !== "all"
      ? units.filter((u) => u.modality === params.modalityFilter)
      : units;

  const detectedIntent = detectQueryModalityIntent(params.question);

  // 1) Classement BM25 lexical (réutilise l'index BM25 exact de pipeline.ts)
  const asDocs: Doc[] = candidateUnits.map((u) => ({
    id: u.id,
    source: u.source,
    heading: u.heading,
    text: `${u.body}${u.analysis ? `\n${u.analysis}` : ""}`,
  }));
  const lexicalIndex = build(asDocs, { strategy: "fixed", size: 4000, overlap: 0 });
  const bm25ByUnit = new Map<string, number>();
  for (const ch of lexicalIndex.chunks) {
    const unitId = ch.docId;
    const score = bm25(lexicalIndex, params.question, ch);
    bm25ByUnit.set(unitId, Math.max(bm25ByUnit.get(unitId) ?? 0, score));
  }

  // 2) Classement Vecteur 768-d (Gemini text-embedding-004 / HF / n-gram déterministe)
  const queryEmb = await embedMultilingual(params.question, {
    dryRun: params.dryRunEmbeddings,
    taskType: "RETRIEVAL_QUERY",
  });
  const useNeuralDocs = !params.dryRunEmbeddings && queryEmb.provider !== "deterministic-ngram-768" && candidateUnits.length <= 24;
  const vecByUnit = new Map<string, number>();
  await Promise.all(
    candidateUnits.map(async (u) => {
      const docEmb = useNeuralDocs
        ? await embedMultilingual(`${u.heading}\n${u.body}`, { taskType: "RETRIEVAL_DOCUMENT" })
        : deterministicEmbed768(`${u.heading}\n${u.body}`);
      const qVec = docEmb.provider === queryEmb.provider ? queryEmb.vector : deterministicEmbed768(params.question).vector;
      vecByUnit.set(u.id, cosineSimilarity(qVec, docEmb.vector));
    })
  );

  // 3) Classement Traversée du Graphe LightRAG (1-hop & 2-hop cross-modal)
  const qLower = params.question.toLowerCase().normalize("NFKC");
  const qEntities = new Set<string>(extractEntities(params.question).map((e) => e.id));
  for (const node of kg.nodes) {
    if (qLower.includes(node.label.toLowerCase())) {
      qEntities.add(node.id);
    } else {
      const tokens = node.label
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 4);
      if (tokens.some((tok) => qLower.includes(tok))) qEntities.add(node.id);
    }
  }

  // Propagation à 1 saut sur les arêtes du graphe (bonus si cross_modal)
  const entityActivation = new Map<string, number>();
  for (const eid of qEntities) entityActivation.set(eid, 1.0);
  for (const edge of kg.edges) {
    const hopFactor = edge.relation === "cross_modal" ? 0.65 : 0.4;
    if (qEntities.has(edge.source) && !entityActivation.has(edge.target)) {
      entityActivation.set(edge.target, hopFactor * Math.min(1.5, edge.weight));
    } else if (qEntities.has(edge.target) && !entityActivation.has(edge.source)) {
      entityActivation.set(edge.source, hopFactor * Math.min(1.5, edge.weight));
    }
  }

  const graphByUnit = new Map<string, number>();
  for (const u of candidateUnits) {
    let gScore = 0;
    for (const eid of u.entities) {
      gScore += entityActivation.get(eid) ?? 0;
    }
    if (gScore > 0 && u.modality !== "text") {
      // Bonus cross-modal quand une entité relie du texte à un tableau / équation / schéma
      gScore *= 1.15;
    }
    graphByUnit.set(u.id, Number(gScore.toFixed(4)));
  }

  // Construction des listes triées par étage
  const keywordRanked = [...candidateUnits]
    .filter((u) => (bm25ByUnit.get(u.id) ?? 0) > 0)
    .sort((a, b) => (bm25ByUnit.get(b.id) ?? 0) - (bm25ByUnit.get(a.id) ?? 0));

  const vectorRanked = [...candidateUnits].sort(
    (a, b) => (vecByUnit.get(b.id) ?? 0) - (vecByUnit.get(a.id) ?? 0)
  );

  const graphRanked = [...candidateUnits]
    .filter((u) => (graphByUnit.get(u.id) ?? 0) > 0)
    .sort((a, b) => (graphByUnit.get(b.id) ?? 0) - (graphByUnit.get(a.id) ?? 0));

  // 4) Triple Fusion RRF (Keyword + Vecteur 768d + Graphe LightRAG)
  const RRF_K = 60;
  const rrfScores = new Map<string, number>();
  keywordRanked.forEach((u, idx) => {
    rrfScores.set(u.id, (rrfScores.get(u.id) ?? 0) + 1.0 / (RRF_K + idx + 1));
  });
  vectorRanked.forEach((u, idx) => {
    rrfScores.set(u.id, (rrfScores.get(u.id) ?? 0) + 0.95 / (RRF_K + idx + 1));
  });
  graphRanked.forEach((u, idx) => {
    rrfScores.set(u.id, (rrfScores.get(u.id) ?? 0) + 1.05 / (RRF_K + idx + 1));
  });

  const fusedRanked = [...candidateUnits]
    .filter((u) => (rrfScores.get(u.id) ?? 0) > 0)
    .sort((a, b) => (rrfScores.get(b.id) ?? 0) - (rrfScores.get(a.id) ?? 0));

  // 5) Reranker sensible à la modalité (Modality-Aware Reranking de RAG-Anything)
  const topBm25 = Math.max(1e-6, ...candidateUnits.map((u) => bm25ByUnit.get(u.id) ?? 0));
  const topRrf = Math.max(1e-6, ...candidateUnits.map((u) => rrfScores.get(u.id) ?? 0));
  const topGraph = Math.max(1e-6, ...candidateUnits.map((u) => graphByUnit.get(u.id) ?? 0));

  const rerankScores = new Map<string, number>();
  for (const u of fusedRanked) {
    const normRrf = (rrfScores.get(u.id) ?? 0) / topRrf;
    const normLex = (bm25ByUnit.get(u.id) ?? 0) / topBm25;
    const normVec = Math.max(0, vecByUnit.get(u.id) ?? 0);
    const normGraph = (graphByUnit.get(u.id) ?? 0) / topGraph;
    const modalityBoost =
      detectedIntent !== "hybrid" && u.modality === detectedIntent
        ? 1.28
        : u.modality !== "text"
          ? 1.06
          : 1.0;
    const combined = (0.4 * normRrf + 0.25 * normLex + 0.2 * normVec + 0.15 * normGraph) * modalityBoost;
    rerankScores.set(u.id, Number(combined.toFixed(4)));
  }

  const reranked = [...fusedRanked].sort(
    (a, b) => (rerankScores.get(b.id) ?? 0) - (rerankScores.get(a.id) ?? 0)
  );

  const formatHits = (list: MultimodalUnit[]): MultimodalHit[] =>
    list.slice(0, k).map((u, idx) => {
      const cleanQuote = u.body.replace(/\s+/g, " ").trim();
      return {
        rank: idx + 1,
        id: u.id,
        source: u.source,
        heading: u.heading,
        modality: u.modality,
        tokens: u.tokens,
        bm25: bm25ByUnit.get(u.id) !== undefined ? Number((bm25ByUnit.get(u.id) ?? 0).toFixed(3)) : null,
        vector768: vecByUnit.get(u.id) !== undefined ? Number((vecByUnit.get(u.id) ?? 0).toFixed(3)) : null,
        graphScore: graphByUnit.get(u.id) !== undefined ? Number((graphByUnit.get(u.id) ?? 0).toFixed(3)) : null,
        fused:
          rrfScores.get(u.id) !== undefined
            ? Number(((rrfScores.get(u.id) ?? 0) * 1000).toFixed(3))
            : null,
        rerank: rerankScores.get(u.id) ?? null,
        analysis: u.analysis,
        entities: u.entities.map((eid) => entityKindMap.get(eid)?.label ?? eid.replace(/^ent:/, "")),
        hasImage: Boolean(u.imageDataUrl),
        quote: cleanQuote.length > 420 ? `${cleanQuote.slice(0, 417)}…` : cleanQuote,
      };
    });

  // Étage 5 (optionnel) : VLM-Enhanced Grounded Synthesis avec citations
  let synthesis: RagAnythingOutput["synthesis"];
  if (params.synthesize && reranked.length > 0) {
    const topUnits = reranked.slice(0, Math.min(5, k));
    const vlmImages = topUnits
      .map((u) => u.imageDataUrl)
      .filter((img): img is string => Boolean(img))
      .slice(0, 3);

    const contextBlocks = topUnits
      .map(
        (u) =>
          `[${u.id} | Modalité: ${u.modality.toUpperCase()} | Source: ${u.source} | Section: ${u.heading}]${
            u.analysis ? `\nAnalyse structurelle : ${u.analysis}` : ""
          }\n${u.body}`
      )
      .join("\n\n---\n\n");

    const graphEdgesText = kg.edges
      .slice(0, 8)
      .map((e) => {
        const s = entityKindMap.get(e.source)?.label ?? e.source;
        const t = entityKindMap.get(e.target)?.label ?? e.target;
        return `${s} --(${e.relation}: ${e.modalities.join("+")})--> ${t}`;
      })
      .join("\n");

    const sysPrompt =
      "Tu es le moteur de synthèse RAG-Anything de Luxora Studio. Réponds dans la langue exacte de la question (Darija, Arabe, Français ou Anglais) UNIQUEMENT à partir des unités multimodales fournies (texte, tableaux, équations, images) et du graphe de connaissances. Cite obligatoirement chaque fait avec son identifiant entre crochets ex. [tarifs-packs#u01]. N'invente jamais de prix ni de chiffre absent du contexte.";

    const messages: ChatMessage[] = [
      { role: "system", content: sysPrompt },
      {
        role: "user",
        content: `Question : ${params.question}\n\nGraphe Cross-Modal :\n${graphEdgesText || "(aucune arête)"}\n\nContexte Multimodal :\n${contextBlocks}`,
        ...(vlmImages.length > 0 ? { images: vlmImages } : {}),
      },
    ];

    try {
      const done = await routeChatComplete("auto", messages, {
        maxTokens: 700,
        temperature: 0.15,
        signal: params.signal,
      });
      if (done.content.trim()) {
        synthesis = {
          answer: done.content.trim(),
          model: done.model,
          vlmImagesUsed: vlmImages.length,
          citations: topUnits.map((u) => u.id),
        };
      }
    } catch {
      /* si aucun fournisseur LLM n'est actif en hors-ligne, les 5 classements restent intacts */
    }
  }

  return {
    ok: true,
    question: params.question,
    detectedIntentModality: detectedIntent,
    corpus: {
      docs: inputDocs.length,
      units: units.length,
      byModality,
      sources: [...new Set(inputDocs.map((d) => d.source))],
    },
    embedder: {
      provider: useNeuralDocs ? queryEmb.provider : "deterministic-ngram-768",
      dimensions: 768,
    },
    knowledgeGraph: {
      nodeCount: kg.nodes.length,
      edgeCount: kg.edges.length,
      crossModalEdges: kg.crossModalEdges,
      nodes: kg.nodes.slice(0, 18),
      edges: kg.edges.slice(0, 20),
    },
    stages: {
      keyword: formatHits(keywordRanked),
      vector: formatHits(vectorRanked),
      graph: formatHits(graphRanked),
      fused: formatHits(fusedRanked),
      reranked: formatHits(reranked),
    },
    synthesis,
    architectureNote: {
      engine: "Luxora RAG-Anything Serverless (LightRAG Graph + 768d Vector + VLM)",
      serverlessNative: [
        "PDF (pdfjs-dist + normalisation arabe NFKC)",
        "Excel / CSV (SheetJS + statistiques numériques par colonne)",
        "Word / PowerPoint (office-oxide Rust/WASM sans LibreOffice)",
        "Équations LaTeX (parseur symbolique $$…$$)",
        "Images & Schémas (sharp + Gemini/OpenAI VLM-Enhanced Query)",
      ],
      pythonDifference:
        "Le dépôt Python HKUDS/RAG-Anything requiert MinerU 3.x (PyTorch/OpenCV libgl1) et LibreOffice (~600 Mo), incompatibles avec la limite 250 Mo de Vercel Serverless. Cette implémentation porte les 5 étages nativement en TypeScript/WASM.",
    },
    ms: Date.now() - started,
  };
}
