import { CREW } from "@/equipe/crew";
import { ROLES } from "@/bureau/roles";
import { ROSTER } from "@/graph/loop";
import { AGENT_PRODUCTS } from "@/chat-simple/agent-products";
import { AGENCY_AGENTS } from "./agency-agents.generated";
import { COPILOT_AGENTS } from "./copilot-agents.generated";
import { routeChatComplete } from "./engine";

/* Les 48 agents du studio, branchés sur l'agent modulaire du chat.
 *
 * Le compte n'est pas tapé à la main : il est calculé depuis les listes
 * réelles du dépôt — la même arithmétique que chat-knowledge.ts :
 *   1 (Zin Agent) + 8 (nœuds du graphe) + CREW (atelier) + ROLES (bureau)
 *   + ROSTER (boucle) + AGENT_PRODUCTS (produits) = 48.
 *
 * Ce que « branché » veut dire ici, honnêtement :
 *   - Supervisor (règle déterministe, pas un modèle) : à chaque tâche du
 *     pipeline, il note les 48 fiches par recouvrement lexical avec la
 *     question (même normalisation que la connaissance du chat) et retient
 *     les spécialistes au-dessus du seuil.
 *   - Consultation (fonction réelle) : chaque spécialiste retenu est
 *     réellement appelé — un appel modèle épinglé, cadré par SA fiche
 *     (ce qu'il sait faire, ce qu'il ne fait pas) — et rend un avis court.
 *   - Le Worker du pipeline rédige ensuite depuis ces avis, nommés.
 * Ce n'est ni 48 modèles distincts, ni 48 processus : ce sont 48 fiches
 * d'expertise réelles du dépôt, consultées pour de vrai, une par besoin. */

export type Specialist = {
  id: string;
  name: string;
  group: string;
  expertise: string;
  cannot?: string;
  href: string;
  words: Set<string>;
};

function words(text: string): Set<string> {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9؀-ۿ ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const out = new Set(base);
  for (const w of base) {
    if (/^ال/.test(w) && w.length > 4) out.add(w.slice(2));
    /* pluriel français -> singulier : « taxes » doit recouper « taxe »,
       « clients » doit recouper « client » (fiches souvent au singulier) */
    if (/[sx]$/.test(w) && w.length > 4) out.add(w.slice(0, -1));
  }
  return out;
}

function mk(id: string, name: string, group: string, expertise: string, href: string, cannot?: string, synonyms = ""): Specialist {
  return {
    id,
    name,
    group,
    expertise,
    cannot,
    href,
    words: words(`${name} ${group} ${expertise} ${cannot ?? ""} ${synonyms}`),
  };
}

/* مرادفات FR/AR pour les fiches anglaises de la boucle — le visiteur écrit
   en français ou en arabe, la fiche doit le reconnaître dans sa langue. */
const ROSTER_SYNONYMS: Record<string, string> = {
  researcher: "cherche chercher recherche faits informations source sources récents actualité ابحث بحث مصادر معلومات",
  "lead-finder": "prospects clients potentiels segments prospection تجار زبناء محتملين",
  summarizer: "résume résumer résumé compresse texte chiffres لخص تلخيص ملخص",
  copywriter: "écris écrire rédige rédaction accroche accroches marketing publicitaire textes produit اكتب تسويق إعلان",
  "memory-keeper": "mémoire rappelle souvenir apprentissages équipe ذاكرة تذكر",
  "email-writer": "écris écrire email e-mail courrier objet prospection demande message اكتب بريد رسالة",
  "post-writer": "écris écrire post posts publication réseaux sociaux اكتب منشور سوشيال",
  "data-analyst": "analyse analyser données chiffre chiffres métrique décide mesure حلل بيانات أرقام",
  "fact-checker": "vérifie vérifier fait faits affirmation affirmations source fiable fiabilité vérification تحقق حقائق مصدر",
  "support-agent": "support client aide politique escalade ticket مساعدة دعم زبون",
  "data-runner": "requête requêtes données lignes exécute base استعلام بيانات تنفيذ",
  outreach: "prospection premier message contact opener تواصل أول رسالة",
  "seo-writer": "écris écrire seo référencement intention recherche google اكتب سيو بحث",
  "news-scanner": "veille actualités actualité nouvelles changé scan أخبار مستجدات",
  translator: "traduis traduire traduit traduction texte anglais français arabe darija chiffres sens ترجم ترجمة نص إنجليزية",
};

const GRAPH_NODES: [string, string][] = [
  ["Intake", "reçoit la demande du visiteur et la met en forme structurée"],
  ["Planner", "découpe la demande en plan d'étapes ordonnées"],
  ["Supervisor", "aiguille le travail entre les nœuds spécialistes (règle prévisible)"],
  ["Researcher", "cherche les faits et garde la source de chaque affirmation"],
  ["Worker", "exécute la tâche : un appel d'outil, puis un brouillon (boucle ReAct)"],
  ["Critic", "relit le brouillon : livrer ou réviser, prix et liens recoupés"],
  ["Approval", "validation humaine : l'exécution attend l'accord d'une personne"],
  ["Writer", "rédige la sortie finale, claire et dans la langue du visiteur"],
];

function build(): Specialist[] {
  const list: Specialist[] = [];
  list.push(
    mk(
      "zin-agent",
      "Zin Agent",
      "Agent principal",
      "l'agent principal qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé, rien de caché",
      "/agent",
    ),
  );
  for (const [name, role] of GRAPH_NODES) {
    list.push(mk(`graph-${name.toLowerCase()}`, name, "Équipe graphe", `nœud du graphe d'agents, checkpointé : ${role}`, "/agents"));
  }
  for (const c of CREW) {
    list.push(mk(`crew-${c.id}`, c.name, "Équipe de l'atelier", `${c.role.fr} — Peut : ${c.can.fr}`, "/equipe", c.cannot.fr));
  }
  for (const r of ROLES) {
    list.push(mk(`bureau-${r.id}`, r.name, "Le bureau", `${r.title.fr} — Mission : ${r.mission.fr}`, "/bureau", `Jamais : ${r.never.fr}`));
  }
  for (const w of ROSTER) {
    list.push(
      mk(`loop-${w.id}`, w.name, "La boucle", `${w.role}. Compétences : ${w.skills.join(", ")}. Consigne : ${w.prompt}`, "/agents", w.tools.length ? undefined : "aucun outil direct : il rédige, il n'exécute pas", ROSTER_SYNONYMS[w.id] ?? ""),
    );
  }
  for (const p of AGENT_PRODUCTS) {
    list.push(mk(`product-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, p.name, "Agents produits", p.role, p.href));
  }
  /* Les spécialistes de la carte « 230+ Agents » (The Agency, MIT) que le
     studio n'avait pas : les 283 fiches réelles du dépôt officiel, moins
     celles dont le nom recoupe déjà un de nos 48. Elles sont consultées
     exactement comme les nôtres (avis borné par leur fiche), mais étiquetées
     externes : ce sont des expertises invitées, pas des agents du studio. */
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const ours = new Set(list.map((a) => norm(a.name)));
  for (const a of AGENCY_AGENTS) {
    if (ours.has(norm(a.name))) continue;
    list.push(
      mk(
        `agency-${a.file.replace(/[^a-z0-9]+/gi, "-")}`,
        a.name,
        `Carte Agency · ${a.dept}`,
        a.desc || a.name,
        `https://github.com/msitarzewski/agency-agents/blob/main/${a.file}`,
        "spécialiste externe invité (carte The Agency, MIT) : il donne un avis dans le chat, il n'exécute aucun outil et ne remplace pas les agents du studio",
        DEPT_SYNONYMS[a.dept] ?? "",
      ),
    );
  }
  /* Les agents personnalisés GitHub Copilot (github/awesome-copilot, MIT) :
     deuxièmes invités, même statut que la carte Agency — une fiche réelle
     lue dans son fichier .agent.md officiel, un avis borné, aucun outil. */
  for (const a of COPILOT_AGENTS) {
    if (ours.has(norm(a.name))) continue;
    list.push(
      mk(
        `copilot-${a.file.replace(/[^a-z0-9]+/gi, "-")}`,
        a.name,
        "GitHub Copilot · agents",
        `${a.desc}${a.tools ? ` Outils déclarés : ${a.tools}.` : ""}`,
        `https://github.com/github/awesome-copilot/blob/main/agents/${a.file}`,
        "spécialiste externe invité (agents Copilot communautaires, MIT) : il donne un avis dans le chat, il n'exécute aucun outil et ne remplace pas les agents du studio",
        `copilot github code développement programmation logiciel ${copilotSynonyms(a.name, a.desc)}`,
      ),
    );
  }
  return list;
}

/* Ponts FR pour les fiches Copilot les plus demandées : la description est
   en anglais, la question souvent en français (« accessibilité » ne recoupe
   pas « accessibility » sans ce pont). */
function copilotSynonyms(name: string, desc: string): string {
  const low = `${name} ${desc}`.toLowerCase();
  const extras: string[] = [];
  if (/accessib|a11y/.test(low)) extras.push("accessibilité handicap clavier navigation lecteur écran malvoyant");
  if (/test|qa|quality/.test(low)) extras.push("test qualité vérification bug");
  if (/security|secure/.test(low)) extras.push("sécurité protection vulnérabilité");
  if (/readme|documentation|docs/.test(low)) extras.push("documentation readme doc rédaction technique");
  if (/debug|troubleshoot/.test(low)) extras.push("débogage erreur bug corriger problème");
  if (/review/.test(low)) extras.push("revue relecture code qualité");
  if (/azure|aws|cloud|devops/.test(low)) extras.push("cloud déploiement infrastructure serveur");
  if (/data|sql|database/.test(low)) extras.push("données base sql requêtes");
  return extras.join(" ");
}

/* Synonymes FR par département de la carte : les fiches sont en anglais,
   le visiteur écrit souvent en français ou en arabe. */
const DEPT_SYNONYMS: Record<string, string> = {
  engineering: "code développement logiciel développeur programme bug architecture technique",
  marketing: "marketing réseaux sociaux contenu publicité marque audience تسويق محتوى",
  sales: "vente ventes prospect prospection client commercial offre devis بيع زبون",
  "paid-media": "publicité ads google annonces campagne budget média إعلان",
  design: "design graphisme logo identité visuel marque image تصميم شعار",
  product: "produit fonctionnalité besoin utilisateur roadmap منتج",
  "project-management": "projet planning délai équipe tâche suivi مشروع مهام",
  support: "support aide client service assistance مساعدة دعم",
  finance: "finance finances argent budget budgets taxe taxes impôt impôts comptabilité comptable investissement réduire dépenses économies فلوس ميزانية ضرائب",
  specialized: "spécialisé expert conseil متخصص",
  security: "sécurité cybersécurité protection risque أمن حماية",
  testing: "test qualité bug vérification اختبار جودة",
  "game-development": "jeu jeux vidéo game gaming لعبة ألعاب",
  gis: "carte géographie satellite géospatial خريطة قمر صناعي",
  healthcare: "santé médical médecin patient صحة طبيب",
  academic: "recherche étude histoire science بحث دراسة",
  "spatial-computing": "réalité virtuelle augmentée 3d virtuel واقع افتراضي",
  research: "recherche étude analyse بحث تحليل",
};

export const SPECIALISTS_48: Specialist[] = build();
export const SPECIALISTS_TOTAL = SPECIALISTS_48.length;
export const AGENCY_INVITED_TOTAL = SPECIALISTS_48.filter((a) => a.group.startsWith("Carte Agency") || a.group.startsWith("GitHub Copilot")).length;
export const STUDIO_TOTAL = SPECIALISTS_TOTAL - AGENCY_INVITED_TOTAL;

/** Supervisor déterministe : les spécialistes dont la fiche recoupe le plus
    la question. Aucun modèle ne choisit — une règle lisible et rejouable. */
export function matchSpecialists(question: string, limit = 2): { agent: Specialist; score: number }[] {
  const q = words(question);
  if (!q.size) return [];
  const nameWords = (a: Specialist) => words(a.name);
  return SPECIALISTS_48.map((agent) => {
    let score = 0;
    for (const w of q) if (agent.words.has(w)) score += 1;
    for (const w of q) if (nameWords(agent).has(w)) score += 3;
    return { agent, score };
  })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** La consultation réelle d'un spécialiste : un appel modèle épinglé, cadré
    par la fiche de l'agent. L'avis est court, signé, et borné par ce que
    l'agent ne sait pas faire. En cas d'échec, on le dit — jamais d'avis
    inventé à sa place. */
export async function consultSpecialist(
  agent: Specialist,
  question: string,
  context: string,
  signal?: AbortSignal,
): Promise<string> {
  const system = `You are "${agent.name}", a specialist agent of the Zin studio (group: ${agent.group}).
Your documented expertise: ${agent.expertise}
${agent.cannot ? `Your documented limit: ${agent.cannot}\n` : ""}You are being consulted by the modular agent of the visitor chat, as one step of its pipeline. You do NOT address the visitor. You return a short specialist brief that the Worker module will use to write the final answer.
Rules:
- Stay strictly inside your expertise; if the question is outside it, say so in one line and give the closest useful pointer.
- Brief only: 60 to 160 words, in the user's language, concrete (facts, steps, the one number that matters).
- Never invent a price, a figure, a link or a capability. Studio prices come only from the context if present.
- Name your limit when it matters for this question.`;
  const user = `QUESTION DU VISITEUR :\n${question}\n\nCONTEXTE DÉJÀ RÉCUPÉRÉ PAR LES AUTRES ÉTAPES DU PIPELINE (extraits, peut être vide) :\n${context.slice(0, 4_500) || "(aucun)"}\n\nTon avis de spécialiste (${agent.name}) :`;
  try {
    const done = await routeChatComplete(
      "gemini-3.1-flash-lite",
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { strong: false, signal },
    );
    const text = done.content.trim().slice(0, 2_200);
    return text || "(le spécialiste n'a rien retourné)";
  } catch {
    return "(consultation du spécialiste indisponible — le Worker répond sans son avis, sans l'inventer)";
  }
}
