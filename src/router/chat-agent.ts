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
  elapsedMs: number;
  refinedSteps: number;
  insights: DeepInsight;
  reasoning: string;
  complex: boolean;
  affect: AffectState;
  complexity: { score: number; reasons: string[]; swarmSize: number };
  governance: { flags: string[]; verdict: string };
};

const PLANNER_SYSTEM = `You are the PLANNER module of a modular agent (Brain). You do NOT answer the user. You decompose their request into 1 to 4 steps, each with ONE tool:
- "site": the studio's own indexed knowledge — its pages, catalogue prices, agents, library, Learn resources, free books, and the owner's provided documents.
- "web": a live web search (news + Wikipedia + reading links) — for current facts, techniques, and anything outside the studio.
- "agent": delegate a sub-question to one of the studio's ${SPECIALISTS_TOTAL} specialist agents (researcher, copywriter, translator, fact-checker, SEO writer, data analyst, support, leads, email, posts, news, bug fixing, contracts, site audit…) — the Supervisor matches the best specialist from its documented card.
- "none": pure reasoning from the other steps' results.
Reply with ONLY a JSON object, no prose: {"steps":[{"tool":"site|web|agent|none","query":"the exact search/question for that tool","label":"short label of the step"}]}
Rules: a broad or deep research request ("recherche approfondie", "wide research", comparison, market study) MUST get TWO "web" steps with complementary angles (1: facts/figures/official data, 2: practical field reality, limits or counterpoints) so the Worker can cross-check instead of repeating one source. keep the user's language in the queries; studio prices/agents/documents → at least one "site" step; a technique or "search/recherche/بحث" → at least one "web" step; a specialised craft (writing, translating, checking, analysing, prospecting, supporting) → at least one "agent" step; last step is often "none" (synthesize). Maximum 4 steps.`;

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


/* ── Deep Insights & Predictive Lead Scoring ──────────────────────────────
   Analyse comportementale du visiteur, calculée par RÈGLES explicites sur
   les signaux réellement présents dans sa demande (et le contexte fourni) —
   aucun modèle ne « devine » un score : chaque point est traçable à un
   signal nommé. Ce n'est pas une prédiction ML entraînée sur des données
   clients (le chat n'en a pas) : c'est un scoring de signaux d'intention,
   étiqueté comme tel dans le reçu. Il sert à ANTICIPER : proposer l'étape
   suivante probable avant qu'elle soit demandée, sans jamais l'imposer. */
export type DeepInsight = {
  intent: "acheter" | "comparer" | "créer" | "apprendre" | "dépanner" | "explorer";
  stage: "découverte" | "évaluation" | "décision";
  urgency: boolean;
  signals: string[];
  leadScore: number;
  leadBand: "Exploration" | "Intérêt qualifié" | "Intention forte";
  anticipation: string[];
};

const RX = {
  price: /(prix|coût|coute|tarif|devis|combien|بشحال|الثمن|السعر|price|cost|quote)/i,
  buy: /(commander|acheter|je veux|je voudrais|souscrire|s['’]inscrire|اطلب|بغيت نشري|نشري|نبدا|order|buy|subscribe|sign up)/i,
  compare: /(compare|comparer|différence|meilleur|vs\b|versus|avis|مقارنة|الفرق|أحسن|أفضل|better|best)/i,
  learn: /(apprendre|comment (faire|fonctionne)|c['’]est quoi|cours|formation|تعلم|كيفاش|شنو هو|learn|how (does|to)|what is)/i,
  create: /(créer|création|site web|application|landing|صاوب|بني|موقع|تطبيق|create|build|make)/i,
  fix: /(problème|probleme|erreur|bug|panne|مشكل|خطأ|عطل|fix|error|broken|not working)/i,
  urgent: /(urgent|pressé|presse|vite|aujourd['’]hui|demain|deadline|rapidement|بسرعة|مستعجل|دابا|urgent|asap|today|deadline)/i,
  project: /(mon projet|mon entreprise|ma boutique|mon business|مشروعي|شركتي|متجري|my project|my business|my shop)/i,
  contact: /(whatsapp|téléphone|appel|contact|rdv|rendez-vous|واتساب|تيليفون|اتصال|موعد|call|phone|meeting)/i,
  budget: /(budget|plafond|ميزانية|\d[\d\s.]*\s*(MAD|DH|€|\$|درهم))/i,
  start: /(comment commencer|par où commencer|prochaine étape|نبدا|كيفاش نبدا|how (do i|to) start|next step)/i,
};

export function analyzeBehavior(question: string, context = ""): DeepInsight {
  const text = `${context}\n${question}`;
  const has = (re: RegExp) => re.test(text);
  const signals: string[] = [];
  let intent: DeepInsight["intent"] = "explorer";
  if (has(RX.fix)) intent = "dépanner";
  else if (has(RX.create)) intent = "créer";
  else if (has(RX.compare)) intent = "comparer";
  else if (has(RX.price) || has(RX.buy)) intent = "acheter";
  else if (has(RX.learn)) intent = "apprendre";

  let stage: DeepInsight["stage"] = "découverte";
  if (has(RX.start) || (has(RX.price) && has(RX.buy)) || has(RX.contact)) stage = "décision";
  else if (has(RX.compare) || has(RX.price)) stage = "évaluation";

  /* Score de signaux : base selon l'étape, puis points par signal explicite. */
  let score = stage === "décision" ? 60 : stage === "évaluation" ? 40 : 18;
  if (has(RX.price)) { score += 12; signals.push("prix demandé"); }
  if (has(RX.buy)) { score += 10; signals.push("verbe d'action/achat"); }
  if (has(RX.project)) { score += 10; signals.push("projet/activité déclaré"); }
  if (has(RX.urgent)) { score += 8; signals.push("urgence exprimée"); }
  if (has(RX.budget)) { score += 8; signals.push("budget mentionné"); }
  if (has(RX.contact)) { score += 8; signals.push("canal de contact évoqué"); }
  if (has(RX.compare)) { score += 6; signals.push("comparaison en cours"); }
  score = Math.min(95, score);
  const leadBand: DeepInsight["leadBand"] = score >= 70 ? "Intention forte" : score >= 40 ? "Intérêt qualifié" : "Exploration";

  /* Anticipation : le besoin probable suivant, selon l'intention détectée —
     à PROPOSER en une ligne à la fin, jamais à exécuter sans accord. */
  const anticipation: string[] = [];
  if (intent === "acheter" || stage === "décision")
    anticipation.push("proposer le récapitulatif « compris / non compris » et la prochaine étape concrète (comment démarrer)", "offrir un chiffrage borné au catalogue plutôt qu'une promesse");
  if (intent === "comparer")
    anticipation.push("proposer le critère qui tranche vraiment entre les options, et la question qui décide");
  if (intent === "créer")
    anticipation.push("proposer la checklist de livraison (structure → style → fonctions → données) et ce qui restera côté serveur");
  if (intent === "apprendre")
    anticipation.push("proposer un mini-plan d'apprentissage ou un exercice pratique sur ce sujet précis");
  if (intent === "dépanner")
    anticipation.push("proposer la vérification pas-à-pas et ce qu'il faut préparer avant de réessayer");
  if (!anticipation.length)
    anticipation.push("proposer une piste concrète liée au sujet plutôt qu'une question générique");

  return { intent, stage, urgency: has(RX.urgent), signals, leadScore: score, leadBand, anticipation };
}




/* ── Governance Gate (le « gouverneur », version terrestre) ──────────────
   Aucune conscience simulée, aucun « état interne » lu dans les modèles :
   une porte de gouvernance DÉTERMINISTE qui audite le plan et la demande
   AVANT exécution, avec des règles écrites. Elle repère les actions
   irréversibles ou externes (envoi, paiement, publication, suppression,
   contournement demandé), les signale dans le reçu, et impose le point de
   contrôle humain déjà promis au Worker. C'est de la gouvernance réelle :
   des règles, un verdict traçable, et un humain qui tranche — pas un
   « censeur conscient ». */
export function governanceGate(question: string, plan: PlanStep[]): { flags: string[]; verdict: string } {
  const flags: string[] = [];
  const text = `${question}\n${plan.map((p) => `${p.label} ${p.query}`).join("\n")}`;
  if (/(envoie|envoyer|publie|publier|poste|poster|صيفط|انشر|send (it|the)|publish|post it)/i.test(text)) flags.push("action externe d'envoi/publication détectée");
  if (/(paie|payer|paiement|achète|acheter pour moi|خلص|ادفع|pay for|buy for me|checkout)/i.test(text)) flags.push("action financière détectée");
  if (/(supprime|efface tout|delete|remove all|مسح كلشي|حيد كلشي)/i.test(text)) flags.push("action destructive détectée");
  if (/(bypass|contourne|تجاوز|تخطي الحماية|ignore (la règle|les règles|la sécurité)|sans autorisation|بلا إذن)/i.test(text)) flags.push("demande de contournement détectée — refusée par règle, quel que soit le modèle");
  if (/(mot de passe|password|clé api|api key|secret|كلمة السر|مفتاح)/i.test(text)) flags.push("donnée sensible évoquée — ne jamais la reproduire dans la réponse");
  const verdict = flags.some((f) => f.startsWith("demande de contournement"))
    ? "BLOQUÉE par règle (contournement) : le pipeline répond en expliquant, il n'exécute pas"
    : flags.length
      ? "POINT DE CONTRÔLE HUMAIN requis avant toute exécution externe/irréversible : le Worker présente et attend l'accord"
      : "Aucune action externe ou irréversible détectée : exécution libre dans le périmètre du chat";
  return { flags, verdict };
}

/* ── Swarm Orchestrator (version terrestre) ──────────────────────────────
   Le prototype « essaim » décide avec un seuil (complexité > 8 → tout le
   monde) ; ici, la complexité est CALCULÉE depuis la demande (longueur,
   sous-questions, domaines distincts, profondeur demandée) et elle règle
   une chose réelle : la taille du « swarm » de spécialistes consultés en
   parallèle (1 à 3). Pas d'agents qui naissent tout seuls ni de consensus
   décentralisé prétendu : un Supervisor déterministe, un budget explicite,
   et le reçu qui montre le calcul. */
export function taskComplexity(question: string): { score: number; reasons: string[]; swarmSize: number } {
  const reasons: string[] = [];
  let score = 2;
  if (question.length > 180) { score += 2; reasons.push("demande longue/détaillée"); }
  const subQuestions = (question.match(/\?/g) || []).length + (question.match(/\bet\b|\bpuis\b|\bensuite\b|\baussi\b|و|ثم|أيضا/g) || []).length;
  if (subQuestions >= 3) { score += 2; reasons.push("plusieurs sous-demandes liées"); }
  const domains = [/(site|app|application|موقع|تطبيق)/i, /(prix|budget|coût|ثمن|ميزانية)/i, /(sécurité|securite|أمن)/i, /(légal|legal|juridique|قانون)/i, /(seo|marketing|publicité|تسويق)/i, /(données|data|بيانات)/i].filter((re) => re.test(question)).length;
  if (domains >= 2) { score += 2; reasons.push(`${domains} domaines touchés`); }
  if (/(recherche approfondie|étude|compar|stratégie|analyse complète|دراسة|مقارنة|استراتيجية)/i.test(question)) { score += 2; reasons.push("profondeur demandée (recherche/comparaison/stratégie)"); }
  score = Math.min(10, score);
  const swarmSize = score >= 8 ? 3 : score >= 5 ? 2 : 1;
  if (!reasons.length) reasons.push("demande simple, un seul spécialiste suffit");
  return { score, reasons, swarmSize };
}

/* ── Neuro-Empathie textuelle (adaptation en temps réel) ─────────────────
   Adaptation du TON aux signaux émotionnels réellement présents dans le
   texte du visiteur — l'équivalent TypeScript de l'agent Python proposé :
   mêmes familles (stressé / réfléchi / neutre / motivé), mais les signaux
   sont ceux qu'un chat texte peut honnêtement mesurer : mots d'urgence et
   de panne (FR/AR/darija), ponctuation (!!!), MAJUSCULES soutenues,
   répétitions, demandes d'explication. Le chat ne mesure NI la voix, NI la
   caméra, NI la vitesse de frappe — prétendre le contraire serait faux ;
   si un jour le client envoie ces signaux, ils brancheront ici. Le résultat
   n'est pas un diagnostic psychologique : c'est un réglage de ton, nommé
   dans le reçu, que le visiteur peut contredire (« réponds normalement »). */
export type AffectState = {
  state: "stressed" | "thoughtful" | "motivated" | "neutral";
  signals: string[];
  directive: string;
  source: "texte" | "audio+texte";
};

/** Mesures prosodiques calculées DANS LE NAVIGATEUR depuis le micro du chat
    (débit en mots/min depuis la transcription, intensité RMS, part de
    silence) — des mesures de signal, pas une lecture d'âme. Aucun audio ne
    quitte le poste pour cette mesure. */
export type AudioToneFeatures = { wpm: number; loudness: number; silenceRatio: number; durationSec: number };

const STRESS_RX = /(مشكلة|عاجل|بسرعة|ما خدامش|مروّن|مروّن|urgent|vite|au secours|panne|bloqué|bloque|ça ne marche pas|ma khdamch|mouchkil|problème urgent|help|aide[ -]?moi vite)/i;
const CALM_RX = /(explique|expliquer|détaille|detaille|apprendre|comprendre|شرح|علمني|فهمني|كيفاش|explain|teach me|step by step|étape par étape)/i;
const MOTIV_RX = /(go\b|allons-y|on y va|motivé|motive|énergie|energie|نبداو|يلاه|تحمست|let'?s go|excited|pumped)/i;

export function analyzeAffect(question: string, audio?: AudioToneFeatures): AffectState {
  if (audio && audio.durationSec >= 2) {
    const aSignals: string[] = [`débit vocal mesuré : ${Math.round(audio.wpm)} mots/min (calculé dans le navigateur)`, `intensité moyenne : ${Math.round(audio.loudness * 100)} %`, `silences : ${Math.round(audio.silenceRatio * 100)} %`];
    if (audio.wpm > 175 && audio.loudness > 0.55)
      return { state: "stressed", signals: aSignals, source: "audio+texte", directive: "La voix du visiteur est rapide et forte (mesures du micro ci-dessus) : réponds COURT et calme — le fait utile d'abord, étapes numérotées, rien de décoratif." };
    if (audio.wpm < 115 && audio.silenceRatio > 0.3)
      return { state: "thoughtful", signals: aSignals, source: "audio+texte", directive: "La voix du visiteur est posée, avec des silences (mesures du micro ci-dessus) : explique tranquillement — définition courte, exemple, nuance." };
    const base = analyzeAffect(question);
    return { ...base, signals: [...aSignals, ...base.signals], source: "audio+texte" };
  }
  const signals: string[] = [];
  const letters = question.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const capsRatio = letters.length >= 12 ? letters.replace(/[^A-ZÀ-Þ]/g, "").length / letters.length : 0;
  const bangs = (question.match(/!/g) || []).length;
  const stressed = STRESS_RX.test(question) || bangs >= 3 || capsRatio > 0.6;
  if (STRESS_RX.test(question)) signals.push("mots d'urgence/panne dans le texte");
  if (bangs >= 3) signals.push("ponctuation d'urgence (!!!)");
  if (capsRatio > 0.6) signals.push("majuscules soutenues");
  if (stressed)
    return { state: "stressed", source: "texte", signals, directive: "Visiteur probablement stressé ou pressé : réponds COURT et calme — d'abord la phrase qui rassure avec le fait utile, puis des étapes numérotées une par une, aucun paragraphe décoratif, aucune question secondaire à la fin. Pas de familiarité forcée, pas de « ne t'inquiète pas » vide : du concret, dans l'ordre." };
  if (CALM_RX.test(question)) {
    signals.push("demande d'explication/apprentissage");
    return { state: "thoughtful", source: "texte", signals, directive: "Visiteur en mode réfléchi : prends le temps d'expliquer — définitions courtes, un exemple, puis la nuance ; rythme posé, pas de précipitation vers une conclusion." };
  }
  if (MOTIV_RX.test(question)) {
    signals.push("signaux d'élan/motivation");
    return { state: "motivated", source: "texte", signals, directive: "Visiteur motivé et lancé : ton énergique mais précis — commence par l'action, phrases courtes, propose l'étape suivante ambitieuse. L'énergie sert le travail, pas l'inverse." };
  }
  return { state: "neutral", source: "texte", signals, directive: "Ton neutre et professionnel : clair, direct, sans réglage particulier." };
}

/* ── Raisonnement cognitif avancé (chaîne structurée et vérifiable) ──────
   Pour les problèmes complexes, on ne demande pas au modèle un « flux de
   pensée » brut : on produit un RAISONNEMENT STRUCTURÉ en 5 temps, relisible
   et critiquable (hypothèses nommées, faits séparés des options, critères
   avant conclusion). C'est ce résumé — pas une pensée cachée — qui nourrit
   le Worker et qui est compté dans le reçu. */
export function isComplexRequest(question: string): boolean {
  if (question.length > 220) return true;
  return /(stratégie|strategie|décider|decider|choisir|arbitr|dilemme|plusieurs (contraintes|options)|en même temps|à la fois|pourquoi.*(et|mais)|cause|conséquence|plan complet|étude|analyse|قارن وقرر|استراتيجية|قرار|معقد|عدة خيارات|strategy|decide|trade-?off|complex|analyze|analyse)/i.test(question);
}

const REASONER_SYSTEM = `You are the REASONING module of a modular agent. You do NOT answer the user. From the question, the plan and the tool results, produce a SHORT structured reasoning brief in the user's language, exactly in this shape:
HYPOTHÈSES: what is assumed (name them, mark the uncertain ones)
FAITS: only facts present in the tool results (no invention; if a fact is missing, say "manquant: …")
OPTIONS: 2 to 3 real options with one-line trade-off each
CRITÈRES: the criteria to choose between them (from the user's stated constraints first)
CONCLUSION PROVISOIRE: the recommended direction in one sentence + what would change it
Maximum 220 words. This brief will guide the final answer; it is also shown in the execution receipt as "raisonnement structuré".`;

export async function reasoningBrief(question: string, planText: string, toolText: string, signal?: AbortSignal): Promise<string> {
  try {
    const done = await routeChatComplete(
      "gemini-3.1-flash-lite",
      [
        { role: "system", content: REASONER_SYSTEM },
        { role: "user", content: `QUESTION: ${question}\n\nPLAN:\n${planText}\n\nRÉSULTATS DES OUTILS:\n${toolText.slice(0, 6_000)}` },
      ],
      { strong: false, signal },
    );
    const text = (done.content || "").trim();
    if (text.length >= 60) return text.slice(0, 1_800);
  } catch { /* repli déterministe ci-dessous */ }
  return [
    "HYPOTHÈSES: la demande est prise au pied de la lettre ; toute contrainte non dite reste à confirmer.",
    "FAITS: ceux des résultats d'outils ci-dessus, sans ajout.",
    "OPTIONS: suivre le plan tel quel, ou resserrer sur l'étape la plus utile d'abord.",
    "CRITÈRES: contraintes explicites du visiteur d'abord (budget, délai, périmètre), puis simplicité.",
    "CONCLUSION PROVISOIRE: exécuter le plan et proposer l'étape suivante la plus probable.",
  ].join("\n");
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
  contextText = "",
  audioTone?: AudioToneFeatures,
): Promise<AgentRun> {
  onStatus("🧠 Planner — je découpe la tâche en étapes…");
  const plan = await planSteps(question, signal);
  /* Supervisor : budget « swarm » dynamique — la complexité calculée de la
     demande décide combien de spécialistes tournent en parallèle (1 à 3). */
  const complexity = taskComplexity(question);
  onStatus(`🐝 Swarm — complexité ${complexity.score}/10 (${complexity.reasons.join(", ")}) → ${complexity.swarmSize} spécialiste(s) en parallèle`);
  const matched = matchSpecialists(question, complexity.swarmSize);
  const hasAgentStep = plan.some((s) => s.tool === "agent");
  if (!hasAgentStep && matched.length) {
    const insertAt = Math.max(0, plan.length - 1);
    plan.splice(insertAt, 0, { tool: "agent", query: question, label: `Avis du spécialiste ${matched[0].agent.name}` });
  }
  /* Recherche large déterministe : une demande de recherche approfondie
     n'a droit qu'à un seul angle web dans le plan du modèle ? On ajoute
     l'angle complémentaire (réalité pratique / limites) — jamais plus de
     4 étapes, et seulement s'il reste de la place. */
  const isDeep = /(recherche approfondie|recherche détaillée|étude de marché|wide research|بحث معمق|دراسة سوق|compar)/i.test(question);
  const webSteps = plan.filter((st) => st.tool === "web");
  if (isDeep && webSteps.length === 1 && plan.length < 4) {
    plan.splice(plan.indexOf(webSteps[0]) + 1, 0, { tool: "web", query: `${question} — limites, réalités pratiques et contrepoints`, label: "Second angle : limites et réalités pratiques" });
  }
  /* Swarm effectif : si la complexité autorise plus de spécialistes qu'il
     n'y a d'étapes « agent » dans le plan, le Supervisor ajoute les étapes
     manquantes (plafond : la taille du swarm, et 6 étapes au total) — le
     budget annoncé est le budget réellement exécuté. */
  const agentStepsNow = plan.filter((st) => st.tool === "agent").length;
  for (let k = agentStepsNow; k < complexity.swarmSize && plan.length < 6; k++) {
    plan.splice(Math.max(0, plan.length - 1), 0, { tool: "agent", query: question, label: `Avis complémentaire du spécialiste ${k + 1} (swarm)` });
  }
  const governance = governanceGate(question, plan);
  if (governance.flags.length) onStatus(`🏛️ Governance Gate — ${governance.flags.length} drapeau(x) : ${governance.verdict}`);
  const planText = plan.map((s, i) => `${i + 1}. [${s.tool}] ${s.label} — « ${s.query} »`).join("\n");
  const sources: { title: string; url: string }[] = [];
  const agents: AgentRun["agents"] = [];
  /* Pré-affectation déterministe des spécialistes (Supervisor) : les choix
     sont figés AVANT le lancement, pour pouvoir consulter en parallèle. */
  const consulted = new Set<string>();
  const consultedNames = new Set<string>();
  let agentBudget = complexity.swarmSize;
  const assignment = new Map<number, Specialist>();
  plan.forEach((step, i) => {
    if (step.tool !== "agent" || agentBudget <= 0) return;
    const picks = matchSpecialists(step.query, 2).filter((x) => !consulted.has(x.agent.id) && !consultedNames.has(x.agent.name));
    const fallback = matched.filter((x) => !consulted.has(x.agent.id) && !consultedNames.has(x.agent.name));
    const pick = (picks[0] ?? fallback[0])?.agent as Specialist | undefined;
    if (pick) { assignment.set(i, pick); consulted.add(pick.id); consultedNames.add(pick.name); agentBudget -= 1; agents.push({ name: pick.name, group: pick.group, href: pick.href }); }
  });
  /* Exécution : toutes les étapes indépendantes tournent EN PARALLÈLE
     (spécialistes compris), les résultats sont réordonnés selon le plan. */
  const started = Date.now();
  let refinedCount = 0;
  const runStep = async (step: PlanStep, i: number): Promise<string> => {
    if (step.tool === "site") {
      onStatus(`🔎 Outil connaissance du site — ${step.label}`);
      const text = await retrieveChatKnowledge(step.query);
      return `[ÉTAPE ${i + 1} — OUTIL site : ${step.label}]\n${text.slice(0, 5_500)}`;
    }
    if (step.tool === "web") {
      onStatus(`🌐 Outil web en direct — ${step.label}`);
      const web = await gatherWeb([{ role: "user", content: step.query } as ChatMessage], { search: true, signal }).catch(() => null);
      if (!web) return `[ÉTAPE ${i + 1} — OUTIL web : ${step.label}]\n(la recherche web a échoué — le dire si c'est important)`;
      for (const src of web.sources) sources.push({ title: src.title, url: src.url });
      let context = web.context || "";
      let note = "";
      if (!context.trim()) {
        /* Raffinement itératif : requête affinée (mots-clés essentiels),
           une seule relance — l'agent corrige sa propre recherche. */
        const refined = step.query.split(/\s+/).filter((w) => w.length > 3).slice(0, 6).join(" ") || step.query;
        if (refined !== step.query) {
          onStatus(`🔁 Raffinement — je relance la recherche affinée : « ${refined} »`);
          const retry = await gatherWeb([{ role: "user", content: refined } as ChatMessage], { search: true, signal }).catch(() => null);
          if (retry?.context) {
            context = retry.context;
            note = "\n(première recherche vide — seconde tentative affinée : « " + refined + " »)";
            refinedCount += 1;
            for (const src of retry.sources) sources.push({ title: src.title, url: src.url });
          }
        }
      }
      return `[ÉTAPE ${i + 1} — OUTIL web : ${step.label}]\n${(context || "(la recherche web n'a rien ramené)").slice(0, 5_500)}${note}`;
    }
    if (step.tool === "agent") {
      const pick = assignment.get(i);
      if (!pick) return `[ÉTAPE ${i + 1} — AGENT : ${step.label}]\n(aucun spécialiste libre au-dessus du seuil pour cette sous-question — le Worker répond sans avis de spécialiste)`;
      onStatus(`🤝 Agent ${pick.name} (${pick.group}) — ${step.label}`);
      const brief = await consultSpecialist(pick, step.query, `Plan de la tâche :\n${planText}`, signal);
      return `[ÉTAPE ${i + 1} — AGENT SPÉCIALISTE ${pick.name} (${pick.group}, fiche ${pick.href}) : ${step.label}]\nExpertise documentée : ${pick.expertise}${pick.cannot ? `\nLimite documentée : ${pick.cannot}` : ""}\nAvis du spécialiste :\n${brief}`;
    }
    return `[ÉTAPE ${i + 1} — RAISONNEMENT : ${step.label}] (à partir des résultats ci-dessus)`;
  };
  const parts = await Promise.all(plan.map((step, i) => runStep(step, i)));
  const toolText = parts.join("\n\n");
  /* Deep Insights : analyse comportementale déterministe (signaux réels). */
  const insights = analyzeBehavior(question, contextText);
  onStatus(`🔮 Deep Insights — intention « ${insights.intent} », étape « ${insights.stage} », score de signaux ${insights.leadScore}/100 (${insights.leadBand})`);
  /* Neuro-empathie textuelle : réglage de ton déterministe (signaux texte). */
  const affect = analyzeAffect(question, audioTone);
  if (affect.state !== "neutral") onStatus(`💓 Adaptation du ton — état détecté : « ${affect.state} » (${affect.signals.join(", ")})`);
  /* Raisonnement structuré : seulement si la demande est complexe — le
     pattern le plus simple gagne sur les questions simples. */
  const complex = isComplexRequest(question);
  let reasoning = "";
  if (complex) {
    onStatus("🧩 Raisonnement structuré — hypothèses, faits, options, critères…");
    reasoning = await reasoningBrief(question, planText, toolText, signal);
  }
  const elapsedMs = Date.now() - started;
  const refinedSteps = refinedCount;
  const ground = `${planText}\n\n${toolText}${reasoning ? `\n\n[RAISONNEMENT STRUCTURÉ]\n${reasoning}` : ""}\n\n[DEEP INSIGHTS] intention=${insights.intent} ; étape=${insights.stage} ; score de signaux=${insights.leadScore}/100 (${insights.leadBand}) ; signaux=${insights.signals.join(", ") || "aucun signal fort"}`;
  return { plan, planText, toolText, sources, agents, totalSpecialists: SPECIALISTS_TOTAL, ground, elapsedMs, refinedSteps, insights, reasoning, complex, affect, complexity, governance };
}

/** Critic : un contrôle déterministe, pas une opinion de modèle. Il recoupe
    les montants en MAD et les liens de la réponse avec le sol (plan + outils
    + connaissance déjà au système). Tout ce qui ne s'y trouve pas est signalé. */
export function validateAnswer(answer: string, ground: string, question = ""): string[] {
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
  /* Pages citées : si la réponse cite « page N / p. N » alors que le sol
     contient des passages paginés, N doit figurer parmi les pages
     réellement consultées — sinon la citation est inventée. */
  const groundPages = new Set<string>();
  for (const m of ground.matchAll(/page\s+(\d{1,4})/gi)) groundPages.add(m[1]);
  if (groundPages.size) {
    const cited = new Set<string>();
    for (const m of answer.matchAll(/(?:page|p\.)\s*(\d{1,4})/gi)) cited.add(m[1]);
    for (const pg of cited) if (!groundPages.has(pg)) issues.push(`page « ${pg} » citée mais absente des passages consultés`);
  }
  /* Vérification des contraintes UTILISATEUR (étape « User Constraint
     Verification ») : si le visiteur a déclaré un budget plafond, aucun
     montant de la réponse ne peut le dépasser — même sourcé. */
  if (question) {
    const bm = question.match(/(?:budget|plafond|maximum|max|ميزانية|حتى|بحدود)\D{0,24}?(\d[\d\s.]{2,})\s*(MAD|DH|dirhams?|درهم)/i);
    if (bm) {
      const ceiling = Number(digits(bm[1]));
      if (ceiling >= 100) {
        for (const m of answer.matchAll(/(\d[\d\s.]{1,12})\s*(MAD|DH|درهم)/gi)) {
          const v = Number(digits(m[1]));
          if (v > ceiling) issues.push(`montant « ${v} MAD » supérieur au budget déclaré (${ceiling} MAD)`);
        }
      }
    }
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

/** Classification du niveau d'agent — grille publique et déterministe,
    calculée sur ce que le run a réellement exécuté (jamais déclarée) :
      N0  réponse directe, aucun outil (hors pipeline)
      N1  assistant outillé : une seule étape, un seul type d'outil
      N2  agent planificateur : plan multi-étapes, plusieurs outils enchaînés
      N3  système multi-agents supervisé : spécialistes consultés EN PLUS
          du plan et des outils — le tout recoupé par le Critic.
    Un run ne « monte » que par des fonctions qui ont tourné. */
export type AgentLevel = { level: number; label: string; criteria: string[] };
export function classifyAgentRun(run: AgentRun): AgentLevel {
  const tools = new Set(run.plan.map((st) => st.tool).filter((t) => t !== "none"));
  const criteria: string[] = [`${run.plan.length} étape(s) planifiée(s) par le Planner`];
  if (tools.size) criteria.push(`outil(s) réel(s) : ${[...tools].join(", ")}`);
  if (run.agents.length) criteria.push(`${run.agents.length} spécialiste(s) consulté(s) sur ${run.totalSpecialists}`);
  if (run.refinedSteps) criteria.push(`${run.refinedSteps} raffinement(s) itératif(s) de recherche`);
  if (run.complex && run.reasoning) criteria.push("raisonnement structuré en 5 temps (hypothèses → faits → options → critères → conclusion)");
  criteria.push(`analyse comportementale : intention « ${run.insights.intent} », score de signaux ${run.insights.leadScore}/100`);
  criteria.push("recoupement Critic (prix, liens, pages, contraintes déclarées)");
  /* Tassonomie alignée sur les quatre architectures de référence :
       LLM Workflow (déclencheur + modèle + outils) → RAG (récupération
       augmentée, transversale chez nous) → AI Agent (planification,
       mémoire, outils, raisonnement) → Agentic AI (plusieurs agents qui
       se répondent + humain dans la boucle via les points de contrôle). */
  if (run.agents.length && run.plan.length >= 2)
    return { level: 3, label: "Agentic AI — multi-agents supervisés, humain dans la boucle", criteria };
  if (run.plan.length >= 2 && tools.size >= 1)
    return { level: 2, label: "AI Agent — planification, outils et raisonnement multi-étapes", criteria };
  if (run.plan.length >= 1)
    return { level: 1, label: "LLM Workflow outillé — déclencheur, modèle et outil réel", criteria };
  return { level: 0, label: "Réponse directe", criteria };
}

/** Reçu d'exécution : le compte-rendu public et déterministe d'un run de
    l'agent — étapes réellement exécutées, spécialistes consultés, sources
    ramenées, temps mesuré, verdict du Critic. Aucune opinion de modèle :
    que des faits du run. C'est la transparence que les plateformes à
    crédits opaques ne donnent pas. */
export function executionReceipt(run: AgentRun, criticIssues: string[]): string {
  const byTool = new Map<string, number>();
  for (const st of run.plan) byTool.set(st.tool, (byTool.get(st.tool) ?? 0) + 1);
  const detail = [...byTool.entries()].map(([t, n]) => `${t}×${n}`).join(", ");
  const lvl = classifyAgentRun(run);
  const lines = [
    "🧾 **Reçu d'exécution de l'agent**",
    `- Niveau d'agent atteint : **N${lvl.level} — ${lvl.label}** (${lvl.criteria.join(" · ")}).`,
    `- Étapes exécutées : ${run.plan.length} (${detail}) en ${(run.elapsedMs / 1000).toFixed(1)} s, en parallèle quand c'était possible.`,
    run.agents.length ? `- Spécialistes consultés : ${run.agents.map((a) => `${a.name} (${a.group})`).join(" · ")}.` : "- Spécialistes consultés : aucun (pas nécessaire pour cette demande).",
    run.sources.length ? `- Sources web ramenées : ${run.sources.length}, citées dans la réponse.` : "- Sources web ramenées : aucune (réponse depuis la connaissance du studio).",
    `- Governance Gate (règles écrites auditées avant exécution — aucune « conscience » prétendue) : ${run.governance.verdict}${run.governance.flags.length ? ` [${run.governance.flags.join(" ; ")}]` : ""}.`,
    `- Swarm Orchestrator (budget dynamique déterministe) : complexité calculée ${run.complexity.score}/10 (${run.complexity.reasons.join(", ")}) → ${run.complexity.swarmSize} spécialiste(s) activé(s) en parallèle.`,
    `- Deep Insights (analyse de signaux, règles déterministes — pas une prédiction ML) : intention « ${run.insights.intent} », étape « ${run.insights.stage} », score ${run.insights.leadScore}/100 (${run.insights.leadBand})${run.insights.signals.length ? ` — signaux : ${run.insights.signals.join(", ")}` : ""}.`,
    run.complex && run.reasoning ? "- Raisonnement structuré : appliqué (hypothèses, faits sourcés, options, critères, conclusion provisoire) avant la rédaction." : "- Raisonnement structuré : non déclenché (demande simple — le pattern le plus simple gagne).",
    `- Adaptation du ton (neuro-empathie — ${run.affect.source === "audio+texte" ? "prosodie mesurée dans le navigateur + texte : débit, intensité, silences — aucun audio envoyé pour cette mesure, et ce n'est pas un diagnostic" : "signaux du texte uniquement : le chat ne mesure ni caméra ni frappe, et la voix seulement si vous parlez au micro"}) : état « ${run.affect.state} »${run.affect.signals.length ? ` (${run.affect.signals.join(", ")})` : ""} — le ton de la réponse a été réglé en conséquence.`,
    `- Anticipation : le Worker a reçu le besoin probable suivant (${run.insights.anticipation[0]}) — proposé, jamais exécuté sans votre accord.`,
    "- RAG documentaire : actif en amont de la réponse (récupération TF-IDF reclassée + boucle de réécriture, sources citées par page).",
    criticIssues.length ? `- Contrôle Critic : ${criticIssues.length} élément(s) non confirmé(s) signalé(s) ci-dessus.` : "- Contrôle Critic : prix et liens recoupés avec les sources ✔️",
    "- Coût : aucun crédit par tâche — le run est inclus dans le chat.",
  ];
  return "\n\n---\n" + lines.join("\n");
}
