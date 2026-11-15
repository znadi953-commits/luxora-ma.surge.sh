import { PLACES } from "@/nav/sitemap";
import { SERVICES, priceLine } from "@/services/catalog";
import { TEAM_GROUPS } from "@/team-hub/agents";
import { CREW } from "@/equipe/crew";
import { ROLES } from "@/bureau/roles";
import { ROSTER } from "@/graph/loop";
import { AGENT_PRODUCTS } from "@/chat-simple/agent-products";
import { searchLibrary, libraryBrief } from "@/mind/library";
import { SOURCES as LEARN_SOURCES, library as learnLibrary } from "@/learn/sources";
import { matchOpenStax, matchReferenceBooks, searchGutenberg, type OpenBook } from "@/assistant/open-books";
import { USER_DOCS } from "@/assistant/user-docs";
import { CHAT_DOCS } from "@/router/chat-docs";
import { AGENCY_INVITED_TOTAL, SPECIALISTS_TOTAL, STUDIO_TOTAL } from "@/router/chat-agents48";
import { graphContext } from "@/router/knowledge-graph";

/* La connaissance PROPRE au chat des visiteurs (/chat) — intégrée ici, dans
   le chat, et nulle part ailleurs. Elle lit les catalogues du SITE
   directement (pages, offres, équipe, les 48 agents, bibliothèque, Learn,
   livres libres, documents du propriétaire) : l'assistant du coin n'est ni
   modifié ni utilisé. Pour chaque question, seuls les passages pertinents
   sont joints au système du chat. Recherche lexicale déterministe — pas
   d'embeddings, et on ne la vend pas comme telle. */

type Entry = { title: string; href?: string; text: string; words: Set<string> };

function words(text: string): Set<string> {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const out = new Set(base);
  for (const w of base) {
    if (/^\u0627\u0644/.test(w) && w.length > 4) out.add(w.slice(2));
  }
  return out;
}

let cache: Entry[] | null = null;

function index(): Entry[] {
  if (cache) return cache;
  const entries: Entry[] = [];
  for (const p of PLACES) {
    if (p.admin) continue;
    entries.push({ title: p.label, href: p.href, text: `${p.label} — ${p.desc}`, words: words(`${p.label} ${p.desc} ${(p.tags ?? []).join(" ")}`) });
  }
  for (const s of SERVICES) {
    const text = `${s.name} — ${s.line} Pour : ${s.whoFor}. Prix : ${priceLine(s)}. Délai : ${s.days}. Inclus : ${s.includes.join(" ; ")}. Non inclus : ${s.notIncluded.join(" ; ")}.`;
    entries.push({ title: s.name, href: "/services", text, words: words(text) });
  }
  for (const g of TEAM_GROUPS) {
    for (const a of g.agents) {
      const text = `${a.name} (équipe ${g.title}) — ${a.role}${a.auth ? " (compte requis)" : ""}`;
      entries.push({ title: a.name, href: a.href, text, words: words(text) });
    }
  }
  /* Les 48 agents du menu AGENT — compte calculé depuis les listes. */
  const TOTAL = 1 + 8 + CREW.length + ROLES.length + ROSTER.length + AGENT_PRODUCTS.length;
  const agentsText = `Combien d'agents a le studio ? ${TOTAL} agents au total, en six groupes : Zin Agent (l'agent principal qui exécute), l'équipe graphe (8 nœuds : Intake, Planner, Supervisor, Researcher, Worker, Critic, Approval, Writer), l'équipe de l'atelier (${CREW.length} agents : ${CREW.map((c) => c.name).join(", ")}), le bureau (${ROLES.length} rôles : ${ROLES.map((r) => r.name).join(", ")}), la boucle (${ROSTER.length} workers) et les agents produits (${AGENT_PRODUCTS.length}). En plus, l'équipe complète de 25 agents spécialisés est sur /team. Agents, combien, nombre d'agents, وكيل, وكلاء, شحال من وكيل, chhal mn agent, sh7al men agent, kam agent, ch7al d les agents, agent khdam m3ak, agence, how many agents work with you.`;
  entries.push({ title: "Les agents du studio — le compte", href: "/team", text: agentsText, words: words(agentsText) });
  const linkText = `Comment l'agent modulaire du chat travaille avec les 48 agents : quand une question mérite le pipeline (recherche, technique, prix, comparaison, problème…), le Planner découpe la tâche en étapes (connaissance du site, web en direct, raisonnement), et le Supervisor — une règle déterministe, pas un modèle — compare la question aux fiches documentées des 48 agents (1 Zin Agent + 8 nœuds du graphe + ${CREW.length} de l'atelier + ${ROLES.length} du bureau + ${ROSTER.length} de la boucle + ${AGENT_PRODUCTS.length} agents produits) et délègue la sous-question aux spécialistes les plus pertinents (au plus 2 par tâche : researcher, fact-checker, translator, copywriter, data analyst, support…). Chaque spécialiste consulté est réellement appelé, cadré par sa fiche (ce qu'il sait faire, ce qu'il ne fait pas), son avis est nommé dans le fil (« Agent X consulté »), puis le Worker rédige la réponse finale depuis le plan, les outils et ces avis, et le Critic déterministe recoupe prix et liens. Ce ne sont pas 48 modèles différents : ce sont 48 expertises réelles du studio, consultées pour de vrai. En plus, le Supervisor peut consulter les spécialistes invités de la carte « The Agency » (dépôt open source msitarzewski/agency-agents, licence MIT — 230+ agents sur l'affiche, 283 fiches réelles dans le dépôt) qui manquaient au studio : réseaux sociaux, vente, publicité payante, design de marque, finance, tests, jeux vidéo, santé, académique… — soit ${SPECIALISTS_TOTAL} spécialistes consultables au total, les invités étant étiquetés par leur source (« Carte Agency · département » ou « GitHub Copilot · agents ») avec le lien de leur fiche officielle ; ils donnent un avis borné par leur fiche et n'exécutent aucun outil du studio. Agent modulaire, pipeline, supervisor, délégation, spécialistes consultés, carte Agency, 230 agents, agents Copilot, كيفاش كيخدمو الوكلاء, الوكيل المعياري.`;
  entries.push({ title: "Agent modulaire × 48 agents — le branchement", href: "/agents", text: linkText, words: words(linkText) });
  const tradText = `Traduire un texte en gardant les chiffres intacts — la méthode complète : (1) décider d'abord ce que « intacts » veut dire : garder la VALEUR (1 234,56 devient 1,234.56 en anglais : même valeur, forme différente) ou garder la FORME caractère pour caractère (utile pour un numéro de compte, un code, un identifiant — là, aucun séparateur ne doit bouger) ; (2) isoler les nombres avant de traduire (placeholders [1], [2]… ou expressions régulières qui repèrent nombres, dates, pourcentages, devises, numéros de téléphone) puis les réinjecter tels quels ; (3) attention aux pièges : la virgule décimale française devient un point en anglais, l'espace des milliers devient une virgule, les dates 12/03 peuvent se lire 12 mars ou 3 décembre, « 1,5 milliard » ne se traduit pas mot à mot ; (4) vérifier à la fin : compter les nombres dans le texte source et dans la traduction — le compte doit être identique, chiffre par chiffre. Traduire traduction translate chiffres nombres conserver intacts anglais décimale virgule ترجمة أرقام الحفاظ.`;
  entries.push({ title: "Traduction — garder les chiffres intacts", text: tradText, words: words(tradText) });
  entries.push({ title: "Zin Agent", href: "/agent", text: "Zin Agent (l'agent principal) — l'agent qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé, rien de caché.", words: words("Zin Agent agent principal exécute outil exécution وكيل رئيسي") });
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
    entries.push({ title: name, href: "/agents", text, words: words(text) });
  }
  for (const c of CREW) {
    const text = `${c.name} (${c.role.fr}, équipe de l'atelier) — Peut : ${c.can.fr} Ne peut pas : ${c.cannot.fr}`;
    entries.push({ title: c.name, href: "/equipe", text, words: words(`${text} ${c.role.en} ${c.role.ar}`) });
  }
  for (const r of ROLES) {
    const text = `${r.name} (${r.title.fr}, le bureau) — Mission : ${r.mission.fr} Jamais : ${r.never.fr}`;
    entries.push({ title: r.name, href: "/bureau", text, words: words(`${text} ${r.title.en} ${r.title.ar}`) });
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
    entries.push({ title: w.name, href: "/agents", text, words: words(`${text} ${ROSTER_FR[w.id] ?? ""}`) });
  }
  for (const p of AGENT_PRODUCTS) {
    const text = `${p.name} (agent produit) — ${p.role}`;
    entries.push({ title: p.name, href: p.href, text, words: words(text) });
  }
  const learnText = "Learn — la page d'apprentissage du site : on donne un objectif (ex. apprendre Python, le backend, le design), un niveau (débutant, intermédiaire, avancé) et des minutes par jour ; le site construit un parcours par étapes depuis sept sources libres lues en direct, avec des leçons et des cartes mentales. Aucun contenu copié : chaque étape renvoie à la ressource d'origine. Apprendre, cours, formation, parcours, roadmap, tutoriel, تعلم, دروس, دراسة, كورسات, بغيت نتعلم.";
  entries.push({ title: "Learn — parcours d'apprentissage", href: "/learn", text: learnText, words: words(learnText) });
  for (const s of LEARN_SOURCES) {
    const text = `Source libre lue par la page Learn : ${s.label} (${s.repo}) — ${s.home}. Ses ressources (titres et liens) alimentent les parcours d'apprentissage du site.`;
    entries.push({ title: s.label, href: "/learn", text, words: words(`${text} learn apprendre cours تعلم`) });
  }
  for (const d of USER_DOCS) {
    const text = `Document de la bibliothèque du propriétaire : « ${d.title} » (${d.fileName}, ${d.pages} pages) — le chat peut répondre aux questions sur son contenu et citer la page.`;
    entries.push({ title: d.title, text, words: words(`${text} ${d.chunks.map((c) => c.text).join(" ").slice(0, 4000)}`) });
  }
  for (const d of CHAT_DOCS) {
    const text = `Document appris par le chat (cours/formation/document fourni par le propriétaire pour instruire le chat) : « ${d.title} » (${d.fileName}, ${d.pages} pages) — le chat peut répondre aux questions sur son contenu et citer la page.`;
    entries.push({ title: d.title, text, words: words(`${text} ${d.chunks.map((c) => c.text).join(" ").slice(0, 4000)}`) });
  }
  cache = entries;
  return entries;
}

/* Vecteurs TF-IDF de tous les passages documents, calculés une fois :
   tf = fréquence du terme dans le passage, idf = log(1 + N / df). */
let vectorCache: { idf: Map<string, number>; byDoc: Map<string, { vec: Map<string, number>; norm: number }> } | null = null;
function chunkVectors() {
  if (vectorCache) return vectorCache;
  const docs = [...USER_DOCS, ...CHAT_DOCS];
  const df = new Map<string, number>();
  const raw: { key: string; tf: Map<string, number> }[] = [];
  for (const d of docs) {
    d.chunks.forEach((c, ci) => {
      const tf = new Map<string, number>();
      for (const w of words(c.text)) tf.set(w, (tf.get(w) ?? 0) + 1);
      for (const w of tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
      raw.push({ key: `${d.title}#${ci}`, tf });
    });
  }
  const N = Math.max(1, raw.length);
  const idf = new Map<string, number>();
  for (const [w, n] of df) idf.set(w, Math.log(1 + N / n));
  const byDoc = new Map<string, { vec: Map<string, number>; norm: number }>();
  for (const { key, tf } of raw) {
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [w, n] of tf) {
      const v = n * (idf.get(w) ?? 1);
      vec.set(w, v);
      normSq += v * v;
    }
    byDoc.set(key, { vec, norm: Math.sqrt(normSq) });
  }
  vectorCache = { idf, byDoc };
  return vectorCache;
}

const CORE = `FONCTIONNEMENT DU SITE (toujours vrai) :
- L'entrée du site demande un compte : création gratuite sur /signup (7000 jetons de bienvenue) ou connexion sur /login, puis le chat /chat.
- Dans le chat : bouton AGENT = tous les agents ; icône « Tout le site » = toutes les pages ; bouton « Se déconnecter » en haut à droite du chat.
- Ce chat connaît les pages, les offres, l'équipe, les 48 agents, la bibliothèque, les ressources Learn et les documents fournis par le propriétaire du site.`;

const LEARN_INTENT = /(apprend|learn|cours|course|roadmap|parcours|étud|etud|formation|tutoriel|tutorial|lesson|leçon|lecon|تعلم|دروس|دراسة|كورس|نتعلم|nt3alam|ntaalam|livre|livres|book|books|كتاب|كتب|ktab|kitab)/i;
const BOOK_INTENT = /(livre|livres|book|books|كتاب|كتب|ktab|kitab)/i;

/* Les passages du chat pour CETTE question, toutes sources du site confondues. */
/* Intention « combien d'agents » — déterministe, dans les 4 écritures du
   visiteur (français, english, arabe, arabizi). Cas réel corrigé : à
   « chhal mn agent khdam m3ak » le chat répondait vaguement « 1 assistant +
   une équipe d'experts » parce que la question en arabizi ne recoupait pas
   les fiches en français. Désormais, cette intention force les DEUX passages
   du compte en tête des résultats : le modèle répond depuis eux, avec les
   deux nombres — jamais un résumé flou. */
export const AGENT_COUNT_INTENT =
  /((combien|chhal|ch7al|sh7al|kam|how\s+many|number\s+of|شحال|كم|شحال من)[\s\S]{0,60}(agent|agents|وكيل|وكلاء))|((agent|agents|وكيل|وكلاء)[\s\S]{0,60}(combien|chhal|ch7al|sh7al|how\s+many|شحال|كم|khdam|khadam|khdamin|m3ak|m3aya|معاك|تعمل|working|work|travaille|travaillent))/i;

export async function retrieveChatKnowledge(question: string, limit = 9): Promise<string> {
  const q = words(question);
  const scored = index()
    .map((e) => {
      let score = 0;
      for (const w of q) if (e.words.has(w)) score += 1;
      for (const w of q) if (words(e.title).has(w)) score += 2;
      return { e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  if (AGENT_COUNT_INTENT.test(question)) {
    const forced = index().filter(
      (e) => e.title === "Les agents du studio — le compte" || e.title === "Agent modulaire × 48 agents — le branchement",
    );
    for (const e of forced.reverse()) {
      const at = scored.findIndex((x) => x.e === e);
      if (at >= 0) scored.splice(at, 1);
      scored.unshift({ e, score: 999 });
    }
    scored.splice(limit);
  }
  const lines = scored.map(({ e }) => `- ${e.text}${e.href ? ` (adresse : ${e.href})` : ""}`);

  let extra = "";
  try {
    const brief = libraryBrief(searchLibrary(question, 6), 3_500);
    if (brief) extra += `\n\nBIBLIOTHÈQUE DU STUDIO (méthodes et outils — passages trouvés pour cette question) :\n${brief}`;
  } catch { /* bibliothèque indisponible : les autres sources suffisent */ }

  /* Les documents du propriétaire : passages exacts, cités par page. */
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
  /* Recherche vectorielle TF-IDF sur les passages des documents : chaque
     passage est un vecteur de termes pondérés (fréquence × rareté dans le
     corpus), la question aussi, et le cosinus mesure leur proximité. C'est
     le modèle d'espace vectoriel classique — déterministe, sans clé API —
     combiné au comptage lexical historique. Étiqueté honnêtement : des
     vecteurs TF-IDF du dépôt, pas des embeddings neuronaux d'un fournisseur. */
  const vectors = chunkVectors();
  const qVec = new Map<string, number>();
  for (const w of qDoc) qVec.set(w, (qVec.get(w) ?? 0) + 1);
  for (const [w, n] of qVec) qVec.set(w, n * (vectors.idf.get(w) ?? 1));
  const qNorm = Math.sqrt([...qVec.values()].reduce((sum, v) => sum + v * v, 0)) || 1;
  let docBlock = "";
  for (const d of [...USER_DOCS, ...CHAT_DOCS]) {
    const chunks = d.chunks
      .map((c, ci) => {
        const cw = words(c.text);
        let lexical = 0;
        for (const w of qDoc) if (cw.has(w)) lexical += 1;
        const v = vectors.byDoc.get(`${d.title}#${ci}`);
        let cosine = 0;
        if (v && v.norm) {
          let dot = 0;
          for (const [w, qv] of qVec) {
            const cv = v.vec.get(w);
            if (cv) dot += qv * cv;
          }
          cosine = dot / (qNorm * v.norm);
        }
        return { c, score: lexical + cosine * 8, lexical, cosine };
      })
      .filter((x) => x.lexical >= 2 || x.cosine >= 0.08)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    for (const { c } of chunks) docBlock += `\n- [${d.title}, page ${c.page}] ${c.text}`;
  }
  try {
    const graph = graphContext(question);
    if (graph) extra += graph;
  } catch { /* graphe indisponible : le reste du retrieval suffit */ }
  if (docBlock) extra += `\n\nDOCUMENTS DU PROPRIÉTAIRE (passages exacts — réponds depuis eux et cite le document et la page) :${docBlock}`;

  /* Livres libres et catalogue Learn vivant, lus en direct. */
  const wantsBook = BOOK_INTENT.test(question);
  let openBlock = "";
  if (wantsBook) {
    try {
      const gutenberg = await Promise.race([
        searchGutenberg(question).catch(() => [] as OpenBook[]),
        new Promise<OpenBook[]>((resolve) => setTimeout(() => resolve([]), 25_000)),
      ]);
      const open = [...gutenberg, ...matchOpenStax(question), ...matchReferenceBooks(question)];
      if (open.length) openBlock = `\n\nLIVRES LIBRES ET LÉGAUX (Project Gutenberg = domaine public, OpenStax = CC BY — réponds d'abord avec ceux-ci : titre, auteur quand il est là, lien direct) :\n${open.map((b) => `- [${b.source}] ${b.title}${b.detail ? ` — ${b.detail}` : ""} — ${b.url}`).join("\n")}`;
    } catch { /* livres libres injoignables : la suite prend le relais */ }
  }
  if (!openBlock && LEARN_INTENT.test(question)) {
    const local = [...matchOpenStax(question), ...matchReferenceBooks(question)];
    if (local.length) openBlock = `\n\nLIVRES LIBRES ET LÉGAUX (réponds d'abord avec ceux-ci : titre, auteur quand il est là, lien direct) :\n${local.map((b) => `- [${b.source}] ${b.title}${b.detail ? ` — ${b.detail}` : ""} — ${b.url}`).join("\n")}`;
  }
  extra += openBlock;

  if (LEARN_INTENT.test(question)) {
    try {
      const shelf = await Promise.race([
        learnLibrary(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6_000)),
      ]);
      if (shelf?.items.length) {
        const labelOf = new Map(LEARN_SOURCES.map((s) => [s.id, s.label]));
        const items = shelf.items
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
        if (items.length) {
          extra += `\n\nRESSOURCES D'APPRENTISSAGE (catalogue vivant de la page Learn, lu en direct — propose ces liens et renvoie vers [Learn](/learn) pour le parcours complet) :\n${items.map(({ item }) => `- [${labelOf.get(item.source) ?? item.source}] ${item.title} — ${item.url}${item.note ? ` (${item.note})` : ""}`).join("\n")}`;
        }
      }
    } catch { /* sources Learn injoignables : le chat garde les autres passages */ }
  }

  const countDirective = AGENT_COUNT_INTENT.test(question)
    ? `\n\nCOMPTE DES AGENTS — LA RÉPONSE CHIFFRÉE À DONNER (dans la langue du visiteur, en darija s'il écrit en darija) : « ${SPECIALISTS_TOTAL} spécialistes peuvent être consultés : ${STUDIO_TOTAL} agents du studio (1 Zin Agent + 8 nœuds du graphe + 4 de l'atelier + 8 du bureau + 15 de la boucle + 12 agents produits) + ${AGENCY_INVITED_TOTAL} spécialistes invités (cartes The Agency et agents GitHub Copilot, open source MIT). » Ne dis JAMAIS « 1 assistant » ni « une équipe d'experts » sans ces deux chiffres (${STUDIO_TOTAL} + ${AGENCY_INVITED_TOTAL} = ${SPECIALISTS_TOTAL}) : ce serait faux et incomplet.`
    : "";
  return `${CORE}${countDirective}\n\nPASSAGES DU SITE PERTINENTS POUR CETTE QUESTION :\n${lines.length ? lines.join("\n") : "(aucun passage ne correspond — dis que tu ne le vois pas sur le site et propose le plus proche, sans inventer)"}${extra}`;
}
