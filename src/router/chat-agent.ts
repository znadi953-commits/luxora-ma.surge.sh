import { routeChatComplete, type ChatMessage } from "./engine";
import { retrieveChatKnowledge } from "./chat-knowledge";
import { gatherWeb } from "./web";
import { consultSpecialist, matchSpecialists, SPECIALISTS_TOTAL, type Specialist } from "./chat-agents48";

/* L'agent modulaire du chat des visiteurs — inspiré des patterns publics
   (Anthropic « Building Effective Agents » : routing + prompt chaining avec
   gate + evaluator ; LangGraph : nœuds à état partagé, déterminés ou pilotés
   par modèle ; AutoGen : agents spécialisés qui coopèrent — bibliothèque
   archivée, on applique le pattern, pas la dépendance).

   Quatre modules, chacun fait UNE chose, dans le chat et nulle part ailleurs
   (l'assistant du coin n'est ni touché ni utilisé) :

     Router    (règle déterministe)  : la question mérite-t-elle le pipeline ?
     Planner   (Brain, petit modèle) : découpe en étapes avec un outil nommé.
     Supervisor(règle déterministe)  : aiguille les sous-questions vers les
                                       48 agents spécialistes du studio
                                       (chat-agents48.ts, fiches réelles).
     Tools     (fonctions réelles)   : connaissance du site, web en direct,
                                       consultation réelle d'un spécialiste.
     Worker    (le chat lui-même)    : rédige depuis le plan + les résultats.
     Critic    (règle déterministe)  : recoupe prix et liens avec les sources,
                                       corrige en public si ça ne colle pas.

   Question simple → pas de pipeline : un seul appel, comme avant (le pattern
   le plus simple gagne, disent les trois sources). */

export const AGENT_TRIGGER =
  /(recherche|rechercher|cherche|chercher|research|search|sources|بحث|ابحث|مصادر|cherchi|compare|compar|différence|difference|explique|comment (faire|fonctionne|ça marche)|technique|problème|probleme|مشكل|تقنية|prix|coûte|coute|tarif|devis|agent|document|livre|cours|apprendre|learn|plan d'action|étapes|etapes|stratégie|strategie|أفضل طريقة)/i;

export type PlanStep = { tool: "site" | "web" | "agent" | "none"; query: string; label: string };
export type AgentRun = {
  plan: PlanStep[];
  planText: string;
  toolText: string;
  sources: { title: string; url: string }[];
  agents: { name: string; group: string; href: string }[];
  totalSpecialists: number;
  ground: string;
};

const PLANNER_SYSTEM = `You are the PLANNER module of a modular agent (Brain). You do NOT answer the user. You decompose their request into 1 to 4 steps, each with ONE tool:
- "site": the studio's own indexed knowledge — its pages, catalogue prices, agents, library, Learn resources, free books, and the owner's provided documents.
- "web": a live web search (news + Wikipedia + reading links) — for current facts, techniques, and anything outside the studio.
- "agent": delegate a sub-question to one of the studio's ${SPECIALISTS_TOTAL} specialist agents (researcher, copywriter, translator, fact-checker, SEO writer, data analyst, support, leads, email, posts, news, bug fixing, contracts, site audit…) — the Supervisor matches the best specialist from its documented card.
- "none": pure reasoning from the other steps' results.
Reply with ONLY a JSON object, no prose: {"steps":[{"tool":"site|web|agent|none","query":"the exact search/question for that tool","label":"short label of the step"}]}
Rules: keep the user's language in the queries; studio prices/agents/documents → at least one "site" step; a technique or "search/recherche/بحث" → at least one "web" step; a specialised craft (writing, translating, checking, analysing, prospecting, supporting) → at least one "agent" step; last step is often "none" (synthesize). Maximum 4 steps.`;

function parsePlan(raw: string, question: string): PlanStep[] {
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("no json");
    const data = JSON.parse(raw.slice(start, end + 1)) as { steps?: unknown };
    const steps = (Array.isArray(data.steps) ? data.steps : [])
      .map((s) => {
        const step = s as { tool?: unknown; query?: unknown; label?: unknown };
        const tool = step.tool === "web" || step.tool === "none" || step.tool === "agent" ? step.tool : "site";
        const query = typeof step.query === "string" && step.query.trim() ? step.query.trim().slice(0, 300) : question;
        const label = typeof step.label === "string" && step.label.trim() ? step.label.trim().slice(0, 80) : query;
        return { tool, query, label } as PlanStep;
      })
      .slice(0, 4);
    if (steps.length) return steps;
  } catch { /* plan illisible : le plan de repli ci-dessous prend le relais */ }
  const steps: PlanStep[] = [{ tool: "site", query: question, label: "Connaissance du studio" }];
  if (/(recherche|research|search|بحث|technique|actualité|news)/i.test(question)) steps.push({ tool: "web", query: question, label: "Web en direct" });
  steps.push({ tool: "none", query: question, label: "Synthèse" });
  return steps.slice(0, 4);
}

/** Brain : un petit modèle épinglé découpe la tâche. Jamais d'autre modèle. */
export async function planSteps(question: string, signal?: AbortSignal): Promise<PlanStep[]> {
  try {
    const done = await routeChatComplete(
      "gemini-3.1-flash-lite",
      [
        { role: "system", content: PLANNER_SYSTEM },
        { role: "user", content: question },
      ],
      { strong: false, signal },
    );
    return parsePlan(done.content, question);
  } catch {
    return parsePlan("", question);
  }
}

/** Tools : chaque étape appelle la vraie fonction, et nomme ce qu'elle a fait.
    Les étapes « agent » délèguent aux 48 spécialistes du studio : le
    Supervisor déterministe (matchSpecialists) choisit la fiche, puis
    consultSpecialist l'appelle pour de vrai. Si le plan n'a prévu aucun
    spécialiste alors que la question recoupe fortement une fiche, le
    Supervisor en ajoute un lui-même — c'est le branchement demandé : les
    48 agents aident le pipeline même quand le Planner les oublie. */
export async function runAgentPipeline(
  question: string,
  signal: AbortSignal | undefined,
  onStatus: (text: string) => void,
): Promise<AgentRun> {
  onStatus("🧠 Planner — je découpe la tâche en étapes…");
  const plan = await planSteps(question, signal);
  /* Supervisor : au plus 2 consultations de spécialistes par tâche. */
  const matched = matchSpecialists(question, 2);
  const hasAgentStep = plan.some((s) => s.tool === "agent");
  if (!hasAgentStep && matched.length) {
    const insertAt = Math.max(0, plan.length - 1);
    plan.splice(insertAt, 0, { tool: "agent", query: question, label: `Avis du spécialiste ${matched[0].agent.name}` });
  }
  const planText = plan.map((s, i) => `${i + 1}. [${s.tool}] ${s.label} — « ${s.query} »`).join("\n");
  const parts: string[] = [];
  const sources: { title: string; url: string }[] = [];
  const agents: AgentRun["agents"] = [];
  const consulted = new Set<string>();
  const consultedNames = new Set<string>();
  let agentBudget = 2;
  const runSpecialist = async (stepQuery: string, label: string, index: number) => {
    const picks = matchSpecialists(stepQuery, 2).filter((p) => !consulted.has(p.agent.id) && !consultedNames.has(p.agent.name));
    const fallback = matched.filter((p) => !consulted.has(p.agent.id) && !consultedNames.has(p.agent.name));
    const pick = (picks[0] ?? fallback[0])?.agent as Specialist | undefined;
    if (!pick || agentBudget <= 0) {
      parts.push(`[ÉTAPE ${index + 1} — AGENT : ${label}]\n(aucun spécialiste libre au-dessus du seuil pour cette sous-question — le Worker répond sans avis de spécialiste)`);
      return;
    }
    agentBudget -= 1;
    consulted.add(pick.id);
    consultedNames.add(pick.name);
    agents.push({ name: pick.name, group: pick.group, href: pick.href });
    onStatus(`🤝 Agent ${pick.name} (${pick.group}) — ${label}`);
    const brief = await consultSpecialist(pick, stepQuery, parts.join("\n\n"), signal);
    parts.push(
      `[ÉTAPE ${index + 1} — AGENT SPÉCIALISTE ${pick.name} (${pick.group}, fiche ${pick.href}) : ${label}]\nExpertise documentée : ${pick.expertise}${pick.cannot ? `\nLimite documentée : ${pick.cannot}` : ""}\nAvis du spécialiste :\n${brief}`,
    );
  };
  for (const [i, step] of plan.entries()) {
    if (step.tool === "site") {
      onStatus(`🔎 Outil connaissance du site — ${step.label}`);
      const text = await retrieveChatKnowledge(step.query);
      parts.push(`[ÉTAPE ${i + 1} — OUTIL site : ${step.label}]\n${text.slice(0, 5_500)}`);
    } else if (step.tool === "web") {
      onStatus(`🌐 Outil web en direct — ${step.label}`);
      const web = await gatherWeb([{ role: "user", content: step.query } as ChatMessage], { search: true, signal }).catch(() => null);
      if (web) {
        for (const s of web.sources) sources.push({ title: s.title, url: s.url });
        parts.push(`[ÉTAPE ${i + 1} — OUTIL web : ${step.label}]\n${(web.context || "(la recherche web n'a rien ramené)").slice(0, 5_500)}`);
      } else {
        parts.push(`[ÉTAPE ${i + 1} — OUTIL web : ${step.label}]\n(la recherche web a échoué — le dire si c'est important)`);
      }
    } else if (step.tool === "agent") {
      await runSpecialist(step.query, step.label, i);
    } else {
      parts.push(`[ÉTAPE ${i + 1} — RAISONNEMENT : ${step.label}] (à partir des résultats ci-dessus)`);
    }
  }
  const toolText = parts.join("\n\n");
  return { plan, planText, toolText, sources, agents, totalSpecialists: SPECIALISTS_TOTAL, ground: `${planText}\n\n${toolText}` };
}

/** Critic : un contrôle déterministe, pas une opinion de modèle. Il recoupe
    les montants en MAD et les liens de la réponse avec le sol (plan + outils
    + connaissance déjà au système). Tout ce qui ne s'y trouve pas est signalé. */
export function validateAnswer(answer: string, ground: string): string[] {
  const issues: string[] = [];
  const digits = (s: string) => s.replace(/[^\d]/g, "");
  const groundDigits = digits(ground);
  const amounts = new Set<string>();
  for (const m of answer.matchAll(/(\d[\d\s.]{1,12})\s*(MAD|DH|درهم)/gi)) {
    const amount = digits(m[1]);
    if (amount.length >= 3) amounts.add(amount);
  }
  for (const amount of amounts) {
    if (!groundDigits.includes(amount)) issues.push(`montant « ${amount} MAD » absent des sources consultées`);
  }
  const hrefs = new Set<string>();
  for (const m of answer.matchAll(/\]\((\/[a-z0-9\-/]*)\)/gi)) hrefs.add(m[1].toLowerCase());
  for (const href of hrefs) {
    if (!ground.toLowerCase().includes(href)) issues.push(`lien interne « ${href} » absent des sources consultées`);
  }
  const urls = new Set<string>();
  for (const m of answer.matchAll(/https?:\/\/[^\s)"]+/gi)) urls.add(m[0].replace(/[.,;]$/, ""));
  for (const url of urls) {
    const host = url.replace(/^https?:\/\//, "").split("/")[0].toLowerCase();
    if (!ground.toLowerCase().includes(host)) issues.push(`lien externe « ${url} » absent des sources consultées`);
  }
  return issues.slice(0, 6);
}
