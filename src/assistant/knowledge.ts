import { PLACES } from "@/nav/sitemap";
import { SERVICES, priceLine } from "@/services/catalog";
import { TEAM_GROUPS } from "@/team-hub/agents";
import { FAQ } from "@/assistant/faq";
import { searchLibrary, libraryBrief } from "@/mind/library";
import { SOURCES as LEARN_SOURCES, library as learnLibrary } from "@/learn/sources";
import { matchOpenStax, matchReferenceBooks, searchGutenberg, type OpenBook } from "@/assistant/open-books";
import { USER_DOCS } from "@/assistant/user-docs";
import { CREW } from "@/equipe/crew";
import { ROLES } from "@/bureau/roles";
import { ROSTER } from "@/graph/loop";
import { AGENT_PRODUCTS } from "@/chat-simple/agent-products";

/* Niveau 2 de l'assistant : au lieu de verser tout le site dans le prompt,
   on INDEXE les sources (pages, offres, FAQ, équipe de 25 agents) en passages,
   puis pour chaque question on ne garde que les passages pertinents.
   La recherche est lexicale (mots en commun, accents ignorés) — déterministe,
   sans modèle, sans clé : ce n'est pas une recherche par embeddings et on ne
   la vend pas comme telle. Un passage hors sujet n'entre pas dans le prompt,
   donc l'assistant ne peut pas le citer. */

export type Entry = { kind: "page" | "offre" | "faq" | "equipe" | "learn"; title: string; href?: string; text: string; words: Set<string> };

function words(text: string): Set<string> {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const out = new Set(base);
  /* L'arabe colle l'article au mot (الصوتي, التسجيل) : on indexe aussi la forme
     sans « ال », sinon une question arabe ne retrouve pas une page taguée صوت. */
  for (const w of base) {
    if (/^\u0627\u0644/.test(w) && w.length > 4) out.add(w.slice(2));
  }
  return out;
}

let cache: Entry[] | null = null;

export function index(): Entry[] {
  if (cache) return cache;
  const entries: Entry[] = [];
  for (const p of PLACES) {
    if (p.admin) continue;
    const text = `${p.label} — ${p.desc}`;
    entries.push({ kind: "page", title: p.label, href: p.href, text, words: words(`${p.label} ${p.desc} ${(p.tags ?? []).join(" ")}`) });
  }
  for (const s of SERVICES) {
    const text = `${s.name} — ${s.line} Pour : ${s.whoFor}. Prix : ${priceLine(s)}. Délai : ${s.days}. Inclus : ${s.includes.join(" ; ")}. Non inclus : ${s.notIncluded.join(" ; ")}.`;
    entries.push({ kind: "offre", title: s.name, href: "/services", text, words: words(text) });
  }
  for (const f of FAQ) {
    entries.push({ kind: "faq", title: f.q, text: `${f.q} → ${f.a}`, words: words(`${f.q} ${f.a} ${f.tags.join(" ")}`) });
  }
  /* La page Learn (/directory#learn → /learn) : un objectif + un niveau + des
     minutes par jour donnent un parcours réel bâti depuis sept curricula libres
     lus en direct. On indexe le système et ses sept sources ; les ressources
     elles-mêmes (titres + liens d'origine) arrivent par retrieveAsync. */
  const learnText = "Learn — la page d'apprentissage du site : on donne un objectif (ex. apprendre Python, le backend, le design), un niveau (débutant, intermédiaire, avancé) et des minutes par jour ; le site construit un parcours par étapes (voir la carte, lire le domaine, construire, penser à l'échelle, appliquer, prouver) depuis sept sources libres lues en direct, avec des leçons et des cartes mentales. Aucun contenu copié : chaque étape renvoie à la ressource d'origine. Apprendre, cours, formation, parcours, roadmap, tutoriel, تعلم, دروس, دراسة, كورسات, بغيت نتعلم.";
  entries.push({ kind: "learn", title: "Learn — parcours d'apprentissage", href: "/learn", text: learnText, words: words(learnText) });
  for (const s of LEARN_SOURCES) {
    const text = `Source libre lue par la page Learn : ${s.label} (${s.repo}) — ${s.home}. Ses ressources (titres et liens) alimentent les parcours d'apprentissage du site.`;
    entries.push({ kind: "learn", title: s.label, href: "/learn", text, words: words(`${text} learn apprendre cours تعلم`) });
  }
  for (const d of USER_DOCS) {
    const text = `Document de la bibliothèque du propriétaire : « ${d.title} » (${d.fileName}, ${d.pages} pages) — l'assistant peut répondre aux questions sur son contenu et citer la page.`;
    entries.push({ kind: "learn", title: d.title, text, words: words(`${text} ${d.chunks.map((c) => c.text).join(" ").slice(0, 4000)}`) });
  }
  for (const g of TEAM_GROUPS) {
    for (const a of g.agents) {
      const text = `${a.name} (équipe ${g.title}) — ${a.role}${a.auth ? " (compte requis)" : ""}`;
      entries.push({ kind: "equipe", title: a.name, href: a.href, text, words: words(text) });
    }
  }
  /* Les 48 agents du menu AGENT, lus dans leurs catalogues d'origine (la même
     liste que le visiteur voit) : Zin Agent + 8 nœuds du graphe + l'équipe
     (CREW) + le bureau (ROLES) + la boucle (ROSTER) + les agents produits.
     Le compte est CALCULÉ depuis les listes, jamais écrit à la main. */
  const AGENT_TOTAL = 1 + 8 + CREW.length + ROLES.length + ROSTER.length + AGENT_PRODUCTS.length;
  const agentsText = `Combien d'agents a le studio ? ${AGENT_TOTAL} agents au total, en six groupes : Zin Agent (l'agent principal qui exécute), l'équipe graphe (8 nœuds : Intake, Planner, Supervisor, Researcher, Worker, Critic, Approval, Writer), l'équipe de l'atelier (${CREW.length} agents : ${CREW.map((c) => c.name).join(", ")}), le bureau (${ROLES.length} rôles : ${ROLES.map((r) => r.name).join(", ")}), la boucle (${ROSTER.length} workers) et les agents produits (${AGENT_PRODUCTS.length}). En plus, l'équipe complète de 25 agents spécialisés est sur /team. Agents, combien, nombre d'agents, وكيل, وكلاء, شحال من وكيل.`;
  entries.push({ kind: "equipe", title: "Les agents du studio — le compte", href: "/team", text: agentsText, words: words(agentsText) });
  entries.push({ kind: "equipe", title: "Zin Agent", href: "/agent", text: "Zin Agent (l'agent principal) — l'agent qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé, rien de caché.", words: words("Zin Agent agent principal exécute outil exécution وكيل رئيسي") });
  const GRAPH_NODES: [string, string][] = [
    ["Intake", "reçoit la demande et la met en forme"],
    ["Planner", "découpe la demande en plan d'étapes"],
    ["Supervisor", "aiguille le travail entre les nœuds (une règle prévisible, pas un modèle)"],
    ["Researcher", "cherche les faits et garde la source"],
    ["Worker", "exécute : un appel d'outil, puis un brouillon (boucle ReAct)"],
    ["Critic", "relit le brouillon : livrer ou réviser"],
    ["Approval", "validation humaine : l'exécution attend ici l'accord d'une personne"],
    ["Writer", "rédige la sortie finale"],
  ];
  for (const [name, role] of GRAPH_NODES) {
    const text = `${name} (équipe graphe) — nœud du graphe d'agents, checkpointé : ${role}.`;
    entries.push({ kind: "equipe", title: name, href: "/agents", text, words: words(text) });
  }
  for (const c of CREW) {
    const text = `${c.name} (${c.role.fr}, équipe de l'atelier) — Peut : ${c.can.fr} Ne peut pas : ${c.cannot.fr}`;
    entries.push({ kind: "equipe", title: c.name, href: "/equipe", text, words: words(`${text} ${c.role.en} ${c.role.ar}`) });
  }
  for (const r of ROLES) {
    const text = `${r.name} (${r.title.fr}, le bureau) — Mission : ${r.mission.fr} Jamais : ${r.never.fr}`;
    entries.push({ kind: "equipe", title: r.name, href: "/bureau", text, words: words(`${text} ${r.title.en} ${r.title.ar}`) });
  }
  const ROSTER_FR: Record<string, string> = {
    researcher: "cherche des faits et garde la source recherche", "lead-finder": "trouve des prospects segments clients potentiels",
    summarizer: "résume compresse sans perdre les chiffres", copywriter: "écrit les accroches marketing textes publicitaires",
    "memory-keeper": "garde la mémoire de l'équipe apprentissages", "email-writer": "écrit des e-mails objet demande unique",
    "post-writer": "écrit des posts réseaux sociaux publication", "data-analyst": "analyse les données le chiffre qui décide",
    "fact-checker": "vérifie les faits affirmations sources", "support-agent": "support client cite la politique escalade",
    "data-runner": "exécute les requêtes rend les lignes données", outreach: "prospection premier message contact",
    "seo-writer": "écrit pour le SEO intention de recherche référencement", "news-scanner": "veille actualités ce qui a changé",
    translator: "traduit les textes traduction garde le sens et les chiffres",
  };
  for (const w of ROSTER) {
    const text = `${w.name} (la boucle, worker) — ${w.role}. Compétences : ${w.skills.join(", ")}. Outils : ${w.tools.length ? w.tools.join(", ") : "aucun outil direct"}.`;
    entries.push({ kind: "equipe", title: w.name, href: "/agents", text, words: words(`${text} ${ROSTER_FR[w.id] ?? ""}`) });
  }
  for (const p of AGENT_PRODUCTS) {
    const text = `${p.name} (agent produit) — ${p.role}`;
    entries.push({ kind: "equipe", title: p.name, href: p.href, text, words: words(text) });
  }
  cache = entries;
  return entries;
}

const CORE = `FONCTIONNEMENT DU SITE (toujours vrai) :
- L'entrée du site demande un compte : création gratuite sur /signup (7000 jetons de bienvenue) ou connexion sur /login, puis le chat /chat.
- Dans le chat : bouton AGENT = tous les agents ; icône « Tout le site » = toutes les pages ; bouton « Se déconnecter » en haut à droite du chat.
- L'assistant du coin (celui-ci) connaît les pages, les offres, la FAQ, l'équipe, la bibliothèque du studio, les ressources Learn (sept curricula libres + Gutenberg/OpenStax) et les documents fournis par le propriétaire.`;

/* Les passages retenus pour CETTE question, du plus pertinent au moins. */
export function retrieve(question: string, limit = 9): { context: string; hits: string[] } {
  const q = words(question);
  const scored = index()
    .map((e) => {
      let score = 0;
      for (const w of q) if (e.words.has(w)) score += 1;
      // le titre compte double : "drone" doit d'abord trouver DroneInsight
      for (const w of q) if (words(e.title).has(w)) score += 2;
      return { e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  const lines = scored.map(({ e }) => `- [${e.kind}] ${e.text}${e.href ? ` (adresse : ${e.href})` : ""}`);
  /* La bibliothèque du studio : méthodes (les « livres ») et outils, cherchés par
     le moteur de la bibliothèque elle-même (BM25-lite, pont arabe/darija → anglais). */
  /* Les documents du propriétaire (sa bibliothèque personnelle) : passages
     cherchés mot à mot, cités avec leur page — c'est LA source qui permet de
     répondre aux questions « depuis les livres », pas seulement à propos d'eux. */
  let docBlock = "";
  const docTitles: string[] = [];
  /* Le document fourni est en anglais, les questions arrivent en FR/AR/darija :
     petit pont lexical pour que « défis » retrouve « challenges ». */
  const DOC_BRIDGE: Record<string, string[]> = {
    defis: ["challenges", "limitations"], limites: ["limitations", "challenges"], avantages: ["benefits", "advantages"],
    securite: ["security", "privacy"], confidentialite: ["privacy", "security"], evaluation: ["evaluation"],
    latence: ["latency", "scalability"], qualite: ["quality"], recuperation: ["retrieval"], recherche: ["retrieval", "search"],
    hallucinations: ["hallucinations"], modeles: ["model", "models"], modele: ["model"], donnees: ["data"],
    reponses: ["responses", "answers"], reponse: ["response"], risques: ["risks"], risque: ["risk"],
    multimodal: ["multimodal"], avance: ["advanced"], avances: ["advanced"], introduction: ["introduction"],
    conclusion: ["conclusion"], alignement: ["alignment"], problemes: ["challenges", "issues"], cout: ["cost"],
    ameliorer: ["improve", "improvement"], precision: ["accuracy", "precision"], sources: ["sources", "source"],
  };
  const qDoc = new Set(q);
  for (const w of q) for (const en of DOC_BRIDGE[w] ?? []) qDoc.add(en);
  for (const d of USER_DOCS) {
    const scoredChunks = d.chunks
      .map((c) => {
        const cw = words(c.text);
        let score = 0;
        for (const w of qDoc) if (cw.has(w)) score += 1;
        return { c, score };
      })
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    for (const { c } of scoredChunks) {
      docBlock += `\n- [${d.title}, page ${c.page}] ${c.text}`;
      docTitles.push(`${d.title} p.${c.page}`);
    }
  }
  if (docBlock) docBlock = `\n\nDOCUMENTS DU PROPRIÉTAIRE (passages exacts — réponds depuis eux et cite le document et la page) :${docBlock}`;
  let libBlock = "";
  let libTitles: string[] = [];
  try {
    const hits = searchLibrary(question, 6);
    libTitles = hits.map((h) => h.doc.title);
    const brief = libraryBrief(hits, 3_500);
    if (brief) libBlock = `\n\nBIBLIOTHÈQUE DU STUDIO (méthodes et outils — passages trouvés pour cette question) :\n${brief}`;
  } catch { /* bibliothèque indisponible : les autres sources suffisent */ }
  return {
    context: `${CORE}\n\nPASSAGES DU SITE PERTINENTS POUR CETTE QUESTION :\n${lines.length ? lines.join("\n") : "(aucun passage ne correspond — dis que tu ne le vois pas sur le site et propose le plus proche, sans inventer)"}${libBlock}${docBlock}`,
    hits: [...scored.map(({ e }) => e.title), ...libTitles, ...docTitles],
  };
}

/* Les questions d'apprentissage ouvrent en plus le catalogue VIVANT de la page
   Learn : les sept sources sont lues depuis GitHub (cache 6 h dans le module),
   on ne garde que les ressources dont le titre/les mots-clés recoupent la
   question — titre, source et lien d'origine, aucun texte copié. */
const LEARN_INTENT = /(apprend|learn|cours|course|roadmap|parcours|étud|etud|formation|tutoriel|tutorial|lesson|leçon|lecon|تعلم|دروس|دراسة|كورس|نتعلم|nt3alam|ntaalam|livre|livres|book|books|كتاب|كتب|ktab|kitab)/i;
/* « Un livre pour… ? » : on va droit aux livres de la source Free programming
   books (titres réels + liens), avant les listes de tutoriels. */
const BOOK_INTENT = /(livre|livres|book|books|كتاب|كتب|ktab|kitab)/i;

export async function retrieveAsync(question: string, limit = 9): Promise<{ context: string; hits: string[] }> {
  const base = retrieve(question, limit);
  const wantsBook = BOOK_INTENT.test(question);
  let openBlock = "";
  let openTitles: string[] = [];
  /* Les bibliothèques libres (domaine public + CC BY) : dès qu'on parle de
     livres, on interroge Gutenberg en direct et OpenStax en local, et ces
     livres passent AVANT tout le reste — titres, auteurs, liens d'origine. */
  if (wantsBook) {
    try {
      const gutenberg = await Promise.race([
        searchGutenberg(question).catch(() => [] as OpenBook[]),
        new Promise<OpenBook[]>((resolve) => setTimeout(() => resolve([]), 25_000)),
      ]);
      const open = [...gutenberg, ...matchOpenStax(question), ...matchReferenceBooks(question)];
      if (open.length) {
        const lines = open.map((b) => `- [${b.source}] ${b.title}${b.detail ? ` — ${b.detail}` : ""} — ${b.url}`);
        openBlock = `\n\nLIVRES LIBRES ET LÉGAUX (Project Gutenberg = domaine public, OpenStax = CC BY — réponds d'abord avec ceux-ci : titre, auteur quand il est là, lien direct) :\n${lines.join("\n")}`;
        openTitles = open.map((b) => b.title);
      }
    } catch { /* bibliothèque libre injoignable : la suite prend le relais */ }
  }
  if (!openBlock && LEARN_INTENT.test(question)) {
    const local = [...matchOpenStax(question), ...matchReferenceBooks(question)];
    if (local.length) {
      openBlock = `\n\nLIVRES LIBRES ET LÉGAUX (réponds d'abord avec ceux-ci : titre, auteur quand il est là, lien direct) :\n${local.map((b) => `- [${b.source}] ${b.title}${b.detail ? ` — ${b.detail}` : ""} — ${b.url}`).join("\n")}`;
      openTitles = local.map((b) => b.title);
    }
  }
  if (!LEARN_INTENT.test(question))
    return openBlock ? { context: `${base.context}${openBlock}`, hits: [...base.hits, ...openTitles] } : base;
  try {
    const shelf = await Promise.race([
      learnLibrary(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6_000)),
    ]);
    if (!shelf || !shelf.items.length) return base;
    const q = words(question);
    const labelOf = new Map(LEARN_SOURCES.map((s) => [s.id, s.label]));
    const scored = shelf.items
      .map((item) => {
        const itemWords = words(`${item.title} ${item.tags.join(" ")} ${item.group ?? ""}`);
        let score = 0;
        for (const w of q) if (itemWords.has(w)) score += 1;
        const titleWords = words(item.title);
        for (const w of q) if (titleWords.has(w)) score += 2;
        if (wantsBook && item.source === "books") score += 3;
        return { item, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    if (!scored.length) return base;
    const lines = scored.map(({ item }) => `- [${labelOf.get(item.source) ?? item.source}] ${item.title} — ${item.url}${item.note ? ` (${item.note})` : ""}`);
    return {
      context: `${base.context}${openBlock}\n\nRESSOURCES D'APPRENTISSAGE (catalogue vivant de la page Learn, lu en direct — propose ces liens et renvoie vers [Learn](/learn) pour le parcours complet) :\n${lines.join("\n")}`,
      hits: [...base.hits, ...openTitles, ...scored.map(({ item }) => item.title)],
    };
  } catch { /* sources injoignables : l'assistant garde les autres passages */ }
  return openBlock ? { context: `${base.context}${openBlock}`, hits: [...base.hits, ...openTitles] } : base;
}
