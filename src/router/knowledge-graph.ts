import { SPECIALISTS_48 } from "./chat-agents48";
import { CHAT_DOCS } from "./chat-docs";

/* Le « Knowledge Graph » du chat — construit, pas dessiné :
 *
 * Nœuds (entités réelles du dépôt) :
 *   - les spécialistes consultables (48 studio + invités Agency),
 *   - les documents de la bibliothèque du chat,
 *   - les concepts techniques extraits des titres de documents (F#, Python…).
 * Arêtes (relations observées, jamais inventées) :
 *   - « mentionne » : l'entité A apparaît dans le texte du document B
 *     (ou deux entités co-occurrent dans le même passage),
 *   - « appartient-à » : un spécialiste appartient à son groupe,
 *   - « documente » : un document parle d'un spécialiste ou d'un concept.
 * Le graphe est calculé une fois, mis en cache, et sert au retrieval :
 * quand une question nomme une entité, le contexte du chat reçoit ses
 * voisines vérifiées (« Giraffe — relié à : F#, ASP.NET Core, dotnet… »),
 * ce qui permet les questions de relation que le mot-à-mot seul rate. */

export type GraphNode = { id: string; label: string; kind: "spécialiste" | "document" | "concept" };
export type GraphEdge = { from: string; to: string; rel: string; weight: number };

const CONCEPTS = [
  "F#", "ASP.NET Core", ".NET", "NuGet", "dotnet", "Python", "PyTorch", "QGIS", "satellite", "géospatial",
  "MIT", "Apache-2.0", "open source", "dataset", "traduction", "chiffres", "Instagram", "TikTok", "SEO",
  "cybersécurité", "DNS", "DMARC", "forensique", "agent", "mémoire", "embeddings", "TF-IDF",
];

let cache: { nodes: Map<string, GraphNode>; edges: GraphEdge[]; adjacency: Map<string, { to: string; rel: string; weight: number }[]> } | null = null;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function knowledgeGraph() {
  if (cache) return cache;
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const addNode = (id: string, label: string, kind: GraphNode["kind"]) => {
    if (!nodes.has(id)) nodes.set(id, { id, label, kind });
  };
  const addEdge = (from: string, to: string, rel: string, weight = 1) => {
    if (from === to) return;
    const found = edges.find((e) => e.from === from && e.to === to && e.rel === rel);
    if (found) found.weight += weight;
    else edges.push({ from, to, rel, weight });
  };

  for (const a of SPECIALISTS_48) {
    const id = `spec:${a.id}`;
    addNode(id, a.name, "spécialiste");
    const groupId = `group:${norm(a.group)}`;
    addNode(groupId, a.group, "concept");
    addEdge(id, groupId, "appartient-à");
  }
  for (const c of CONCEPTS) addNode(`concept:${norm(c)}`, c, "concept");

  for (const d of CHAT_DOCS) {
    const docId = `doc:${d.id ?? norm(d.title).slice(0, 40)}`;
    const shortTitle = d.title.split("—")[0].trim().slice(0, 60) || d.title.slice(0, 60);
    addNode(docId, shortTitle, "document");
    const fullText = norm(`${d.title} ${d.chunks.map((c) => c.text).join(" ")}`);
    for (const a of SPECIALISTS_48) {
      if (a.name.length >= 4 && fullText.includes(norm(a.name))) addEdge(docId, `spec:${a.id}`, "documente");
    }
    for (const c of CONCEPTS) {
      if (fullText.includes(norm(c))) addEdge(docId, `concept:${norm(c)}`, "mentionne");
    }
    /* co-occurrence entre concepts dans le même document = relation faible */
    const present = CONCEPTS.filter((c) => fullText.includes(norm(c)));
    for (let i = 0; i < present.length; i++) {
      for (let j = i + 1; j < present.length; j++) {
        addEdge(`concept:${norm(present[i])}`, `concept:${norm(present[j])}`, "co-occurrence");
      }
    }
  }

  const adjacency = new Map<string, { to: string; rel: string; weight: number }[]>();
  const link = (from: string, to: string, rel: string, weight: number) => {
    const list = adjacency.get(from) ?? [];
    const found = list.find((x) => x.to === to && x.rel === rel);
    if (found) found.weight += weight;
    else list.push({ to, rel, weight });
    adjacency.set(from, list);
  };
  for (const e of edges) {
    link(e.from, e.to, e.rel, e.weight);
    link(e.to, e.from, e.rel, e.weight);
  }
  cache = { nodes, edges, adjacency };
  return cache;
}

export function graphStats(): { nodes: number; edges: number; specialists: number; documents: number; concepts: number } {
  const g = knowledgeGraph();
  const kinds = [...g.nodes.values()];
  return {
    nodes: g.nodes.size,
    edges: g.edges.length,
    specialists: kinds.filter((n) => n.kind === "spécialiste").length,
    documents: kinds.filter((n) => n.kind === "document").length,
    concepts: kinds.filter((n) => n.kind === "concept").length,
  };
}

/** Les entités nommées dans un texte (question ou passage). */
export function entitiesIn(text: string): GraphNode[] {
  const g = knowledgeGraph();
  const low = norm(text);
  const found: GraphNode[] = [];
  for (const node of g.nodes.values()) {
    const label = norm(node.label);
    if (label.length >= 3 && low.includes(label)) found.push(node);
  }
  return found.slice(0, 6);
}

/** Le bloc graphe pour une question : chaque entité nommée avec ses
    voisines les plus fortes — des relations vérifiées à donner au modèle. */
export function graphContext(question: string): string {
  const g = knowledgeGraph();
  const entities = entitiesIn(question);
  if (!entities.length) return "";
  const lines: string[] = [];
  for (const node of entities) {
    const neighbors = (g.adjacency.get(node.id) ?? [])
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6)
      .map((n) => `${g.nodes.get(n.to)?.label ?? n.to} (${n.rel})`);
    if (neighbors.length) lines.push(`- ${node.label} [${node.kind}] est relié à : ${neighbors.join(" · ")}`);
  }
  if (!lines.length) return "";
  return `\n\nGRAPHE DE CONNAISSANCES DU STUDIO (relations vérifiées dans la bibliothèque, les fiches et les groupes — sers-t'en pour les questions de relation « relié à quoi, qui travaille avec qui », sans inventer d'autres liens) :\n${lines.join("\n")}`;
}
