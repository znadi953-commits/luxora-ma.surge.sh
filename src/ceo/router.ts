import { firstJson } from "@/agent/json";
import { DEPARTMENTS, isDepartmentId, type DepartmentId, type DepartmentSelection } from "@/ceo/catalog";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

export type CeoRouteMode = "llm" | "mots-cles" | "manuel" | "reprise";
export type CeoRoute = {
  id: DepartmentId;
  mode: CeoRouteMode;
  provider?: string;
  model?: string;
  note?: string;
};

const KEYWORDS: Record<DepartmentId, RegExp> = {
  build: /\b(build|website|site|app|code|repo|github|test|verify|backend|database|scaffold|security|audit|sawb|sécurit|securit|vérifi|verifi)\b/i,
  design: /\b(design|image|picture|screen|video|film|animation|photo|b-?roll|footage|stock|retouch|tswira|soura|design)\b/i,
  grow: /\b(research|search|latest|news|lead|business|contact|seo|paper|youtube|market|sell|weather|currency|web|9alleb|a9lb|ba7t|recherche)\b/i,
  make: /\b(post|instagram|voice|speak|script|convert|document|article|course|class|vault|music|content|write|rédige|redige|contenu|7awel|sawb)\b/i,
  run: /\b(plan|task|remember|recall|history|rule|skill|approval|command|terminal|office|organise|organize|planifie|tâche|tache)\b/i,
};

/** Deterministic fallback: visible as `mots-cles`, never presented as model understanding. */
export function keywordDepartment(goal: string): DepartmentId {
  const scores = DEPARTMENTS.map((department) => ({
    id: department.id,
    score: (goal.match(new RegExp(KEYWORDS[department.id], "gi")) ?? []).length,
  }));
  return scores.reduce((best, row) => (row.score > best.score ? row : best), { id: "run" as DepartmentId, score: 0 }).id;
}

type Completion = (messages: ChatMessage[]) => Promise<{ content: string; provider: string; model: string }>;

/** One closed JSON decision. The model chooses an ID only; it cannot create a department or a tool. */
export async function routeCeoDepartment(
  goal: string,
  requested: DepartmentSelection = "auto",
  options: { dry?: boolean; signal?: AbortSignal; complete?: Completion } = {},
): Promise<CeoRoute> {
  if (requested !== "auto") return { id: requested, mode: "manuel" };
  if (options.dry) return { id: keywordDepartment(goal), mode: "mots-cles", note: "dry-run-keyword-routing" };

  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        "You are the CEO router of Zin. Choose exactly ONE department for the user's objective. " +
        "Answer with ONE JSON object and nothing else: {\"department\":\"build|design|grow|make|run\"}. " +
        "BUILD builds and tests software; DESIGN handles images, screens and motion; GROW researches the live web, leads and SEO; " +
        "MAKE produces posts, voice, documents, courses and conversion guidance; RUN handles plans, memory, learned skills, approval and terminal help. " +
        "Do not calculate anything, invent a capability or name a tool.",
    },
    { role: "user", content: goal.slice(0, 1200) },
  ];
  try {
    const complete: Completion = options.complete ?? ((turn) => routeChatComplete("auto", turn, { temperature: 0.1, maxTokens: 80, signal: options.signal }));
    const reply = await complete(messages);
    const parsed = firstJson<{ department?: unknown }>(reply.content);
    if (isDepartmentId(parsed?.department)) return { id: parsed.department, mode: "llm", provider: reply.provider, model: reply.model };
    return { id: keywordDepartment(goal), mode: "mots-cles", note: "model-returned-no-valid-department" };
  } catch {
    return { id: keywordDepartment(goal), mode: "mots-cles", note: "model-router-unavailable" };
  }
}
