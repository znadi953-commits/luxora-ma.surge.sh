import { firstJson } from "@/agent/json";
import { getTool, TOOLS } from "@/agent/tools";
import { departmentById, departmentHasTool, type DepartmentId } from "@/ceo/catalog";
import { conversionRequestFromText } from "@/file-agent/discovery";
import { shrinkToolText } from "@/agent/shrink";
import type { ChatMessage } from "@/router/engine";
import {
  END,
  type GraphEvent,
  type Model,
  type NodeCtx,
  type NodeOut,
  type ToolCallRecord,
} from "@/graph/types";

/* The agent team, as a graph.

   Eight nodes, three of them able to run more than once, and one that stops the world:

     intake → plan → supervisor ─┬→ research ─┐
                                 ├→ work  ────┤        (ReAct: a tool call, then a draft)
                                 ├→ critique ─┤        (reflection: ship or revise)
                                 ├→ approve ──┤        (human-in-the-loop: the run parks here)
                                 └→ write → END

   The supervisor is a policy over the state, not a language model: it is the one part of an agent
   team that must be predictable and cheap, and a rule that reads "no draft yet → work" is both.
   Everything that needs judgement (the plan, the tool choice, the draft, the critique, the final
   answer) is a model call, each with its own prompt and its own JSON contract.

   Two lessons from the roadmap are load-bearing here rather than decorative:

   · REFLECTION has a budget. A critic that can always say "revise" is an infinite loop; the state
     counts revisions and the supervisor stops at two, then ships with the caveat written down.
   · the run is CHECKPOINTED between every node (see engine.ts + store.ts), so the pause at
     `approve` is not a modal — it is a real interruption the next request resumes, with the state
     it had when it stopped.
*/

export type Finding = { source: string; title: string; text: string };

export type Critique = { score: number; verdict: "ship" | "revise"; issues: string[] };

export type AgentState = {
  goal: string;
  /** a dry run calls no model — kept in the state so a resumed run stays dry instead of silently
      spending tokens the person did not ask for */
  dry: boolean;
  /** "supervised" parks before writing and waits for a person; "auto" writes straight through */
  mode: "supervised" | "auto";
  /** when the CEO is used, the worker may execute only this department's closed tool subset */
  department?: DepartmentId;
  plan: string[];
  planNote: string;
  needsResearch: boolean;
  research: Finding[];
  draft: string;
  critique?: Critique;
  revisions: number;
  answer: string;
  approvals: { key: string; answer: string }[];
  visits: Record<string, number>;
  toolCalls: { name: string; args: Record<string, unknown> }[];
  transcript: string[];
};

export type AgentInput = { goal: string; mode?: "supervised" | "auto"; dry?: boolean; department?: DepartmentId };

const TOOL_BUDGET = 2;
const MAX_REVISIONS = 2;
const RESEARCH_TOOLS = new Set(["web_search", "read_url"]);

/* ---------------------------------------------------------------- helpers */

function tokensOf(text: string): number {
  return Math.ceil(text.length / 4);
}

function clip(text: string, max: number): string {
  const clean = text.trim();
  return clean.length <= max ? clean : `${clean.slice(0, max)}…`;
}

/** Darija — whether the user wrote in Latin letters (with digits standing in for letters) or in
 *  Arabic script (Darija مكتوب بأحرف عربية). No model needed either way. */
function writesDarija(text: string): boolean {
  const arabicWords = text.match(/[\u0600-\u06ff]{2,}/g) ?? [];
  if (arabicWords.length >= 2) return true;
  const words = text.toLowerCase().match(/[a-z3][a-z0-9'’3]{1,}/g) ?? [];
  const markers = new Set(["wach", "ash", "kifach", "bghit", "dir", "liya", "dyal", "had", "hadi", "mzyan", "3afak", "safi", "walakin", "khask", "3andek", "mabghitch", "zwin", "daba", "ghadi", "kayen"]);
  return words.filter((word) => markers.has(word) || /\d/.test(word)).length >= 2;
}

function asked(text: string, userGoal: string): string {
  if (!writesDarija(userGoal)) return text;
  return /[\u0600-\u06ff]/.test(userGoal)
    ? `Write in Darija, the way the user wrote it (Arabic letters). ${text}`
    : `Write in Darija, Latin letters, the way the user wrote it. ${text}`;
}

async function ask(model: Model, system: string, user: string, signal?: AbortSignal, maxTokens = 900) {
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const reply = await model({ messages, temperature: 0.3, maxTokens }, signal);
  return { ...reply, tokens: reply.tokens || tokensOf(reply.text) };
}

/* ---------------------------------------------------------------- the nodes */

export type NodeDeps = {
  /** run a studio tool by name (injected so the tests never touch the network) */
  runTool?: (name: string, args: Record<string, unknown>, signal?: AbortSignal) => Promise<{ ok: boolean; text: string; summary: string }>;
  /** our own documents, as a retriever: the goal comes back with the passages that answer it */
  retrieve?: (goal: string) => Promise<Finding[]>;
  /** optional CEO scope; the prompt and the executor both enforce it */
  department?: DepartmentId;
};

export function buildAgentGraph(deps: NodeDeps = {}) {
  /* ---- intake: no model, no cost, and it decides what the run is allowed to do ---- */
  const intake = async ({ state }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const goal = state.goal.trim().slice(0, 1200);
    const researchWords = /\b(search|find|latest|price|news|who is|compare|source|2025|2026|cherch|9alleb|a9lb)\b/i;
    const explicitConversion = deps.department === "make" && Boolean(conversionRequestFromText(goal));
    return {
      state: { goal, needsResearch: explicitConversion || researchWords.test(goal) || goal.length > 70, visits: { intake: 1 }, transcript: [`goal: ${clip(goal, 160)}`] },
      note: `goal taken (${goal.length} chars)`,
    } as const;
  };

  /* ---- plan: the model writes the steps, an output parser takes them apart ---- */
  const plan = async ({ state, model, signal }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const reply = await ask(
      model,
      "You plan work for an agent team. Answer with ONE JSON object and nothing else: " +
        '{"steps": ["4 to 6 short imperative steps"], "research": true|false, "note": "one line on the approach"}. ' +
        "research is true only when the answer needs a fact from outside the conversation.",
      `Goal: ${state.goal}`,
      signal,
      420,
    );
    const parsed = firstJson<{ steps?: unknown; research?: unknown; note?: unknown }>(reply.text);
    const steps = Array.isArray(parsed?.steps)
      ? parsed!.steps.map((step) => clip(String(step), 140)).filter(Boolean).slice(0, 6)
      : [];
    const fallback = [`Understand what is being asked: ${clip(state.goal, 100)}`, "Gather what is needed", "Write the answer", "Check it before sending"];
    return {
      state: {
        plan: steps.length >= 2 ? steps : fallback,
        planNote: typeof parsed?.note === "string" ? clip(parsed.note, 200) : "",
        needsResearch: (deps.department === "make" && Boolean(conversionRequestFromText(state.goal))) || (typeof parsed?.research === "boolean" ? parsed.research : state.needsResearch),
        visits: { ...state.visits, plan: 1 },
        transcript: [...state.transcript, `plan: ${(steps.length >= 2 ? steps : fallback).length} steps`],
      },
      note: steps.length >= 2 ? `${steps.length} steps planned` : "plan written from the template",
      model: reply.model,
      tokens: reply.tokens,
    };
  };

  /* ---- supervisor: a policy, not a prompt (see the header) ---- */
  const supervisor = async ({ state }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const visits = state.visits;
    const approved = state.approvals.some((entry) => entry.answer.trim().toLowerCase() === "ship");
    const revised = state.approvals.some((entry) => /revise|redo|again/i.test(entry.answer));

    let next = "write";
    if (!state.plan.length) next = "plan";
    else if (state.needsResearch && state.research.length === 0 && (visits.research ?? 0) < 2) next = "research";
    else if (!state.draft && (visits.work ?? 0) < 3) next = "work";
    else if (state.critique?.verdict === "revise" && state.revisions < MAX_REVISIONS && (visits.work ?? 0) < 3) next = "work";
    else if (!state.critique && (visits.critique ?? 0) < 2) next = "critique";
    else if (state.mode === "supervised" && !approved && !revised && (visits.approve ?? 0) < 3) next = "approve";
    else if (!state.answer) next = "write";
    else next = END;

    if (revised && next === "write") next = "write";
    return {
      state: { visits: { ...visits, supervisor: (visits.supervisor ?? 0) + 1 } },
      goto: next,
      note: `routing to ${next === END ? "the end" : next}`,
    };
  };

  /* ---- research: our documents first, then the web — and every line keeps its source ---- */
  const research = async ({ state, model, signal, emit }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const findings: Finding[] = [];
    const calls: ToolCallRecord[] = [];

    if (deps.retrieve) {
      const own = await deps.retrieve(state.goal);
      findings.push(...own.slice(0, 3));
    }

    /* An explicit DOC → DOCX request is not a model opinion. Discover that exact route first,
       from the closed converter matrix, so a signature example can never move it to DOCX → PDF. */
    const conversionRequest = deps.department === "make" ? conversionRequestFromText(state.goal) : null;
    if (deps.runTool && conversionRequest) {
      const started = Date.now();
      const result = await deps.runTool("conversion_routes", conversionRequest, signal);
      calls.push({ name: "conversion_routes", args: conversionRequest, ok: result.ok, ms: Date.now() - started, summary: clip(result.summary, 120), tokens: tokensOf(result.text) });
      emit({ type: "tool", node: "research", call: calls[calls.length - 1] });
      findings.push({ source: "tool:conversion_routes", title: "Conversion discovery", text: shrinkToolText(result.text, 2600) });
    }

    let tokens = 0;
    let modelUsed = "";
    const query = clip(state.goal, 220);
    const maySearch = !deps.department || departmentHasTool(deps.department, "web_search");
    if (deps.runTool && maySearch && findings.length < 2) {
      const started = Date.now();
      const result = await deps.runTool("web_search", { query }, signal);
      calls.push({ name: "web_search", args: { query }, ok: result.ok, ms: Date.now() - started, summary: clip(result.summary, 120), tokens: tokensOf(result.text) });
      emit({ type: "tool", node: "research", call: calls[calls.length - 1] });
      if (result.ok) findings.push({ source: `web_search: ${query}`, title: "Web", text: shrinkToolText(result.text, 2600) });
    }

    /* the model reads what came back and keeps the two lines that matter — context compression
       with the questions answered, instead of pasting the whole page into the next node */
    if (findings.length) {
      const reply = await ask(
        model,
        "You compress research for an agent team. From the passages, answer: what do we now KNOW that we did not, and what is still missing. " +
          "Two short paragraphs, no preamble, no sources list beyond the names given.",
        `Goal: ${state.goal}\n\n${findings.map((f) => `[${f.source}] ${f.text}`).join("\n\n").slice(0, 9000)}`,
        signal,
        500,
      );
      tokens += reply.tokens;
      modelUsed = reply.model;
      findings.push({ source: "compressed", title: "What we know", text: reply.text.trim() });
    }

    return {
      state: {
        research: [...state.research, ...findings],
        visits: { ...state.visits, research: (state.visits.research ?? 0) + 1 },
        toolCalls: [...state.toolCalls, ...calls.map((call) => ({ name: call.name, args: call.args }))],
        transcript: [...state.transcript, `research: ${findings.length} findings`],
      },
      note: `${findings.length} findings kept`,
      tools: calls,
      tokens,
      model: modelUsed || undefined,
    };
  };

  /* ---- work: one ReAct turn — either a tool call, or the draft ---- */
  const work = async ({ state, model, signal, emit }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const research = state.research.map((finding) => `[${finding.source}] ${clip(finding.text, 1200)}`).join("\n\n");
    const issues = state.critique?.issues?.length ? `\n\nThe critic said to fix:\n- ${state.critique.issues.join("\n- ")}` : "";
    const canUseTool = deps.runTool && state.toolCalls.length < TOOL_BUDGET;
    const department = deps.department ? departmentById(deps.department) : undefined;
    const allowed = department ? TOOLS.filter((tool) => department.tools.includes(tool.name)) : [];
    const exampleTool = allowed[0]?.name ?? "web_search";
    const departmentScope = department
      ? ` You are the ${department.label} department in Zin CEO. Your complete closed tool list is:\n${allowed
          .map((tool) => `- ${tool.name} ${tool.signature} · ${tool.description.slice(0, 360)}`)
          .join("\n")}\nNever call a tool outside this list. If another department is required, write a draft that names the handoff; do not pretend it happened.`
      : "";

    const reply = await ask(
      model,
      asked(
        "You are the WORKER of an agent team. Either ask for one tool, or write the draft. Answer with ONE JSON object: " +
          `{"action": "tool", "tool": "${exampleTool}", "args": {}} ` +
          'or {"action": "draft", "draft": "the actual work product, ready to be used"}. ' +
          "Use a tool only if a fact is missing; otherwise write the draft. The draft must be complete and specific, never a plan of what you would do." +
          departmentScope,
        state.goal,
      ),
      `Goal: ${state.goal}${research ? `\n\nResearch:\n${research}` : ""}${issues}`,
      signal,
      1100,
    );

    const parsed = firstJson<{ action?: string; tool?: string; args?: Record<string, unknown>; draft?: string }>(reply.text);
    const calls: ToolCallRecord[] = [];

    if (parsed?.action === "tool" && typeof parsed.tool === "string" && canUseTool && deps.runTool) {
      const name = parsed.tool.trim();
      const args = parsed.args && typeof parsed.args === "object" ? parsed.args : {};
      const started = Date.now();
      const known = RESEARCH_TOOLS.has(name) || Boolean(getTool(name));
      const inScope = !deps.department || departmentHasTool(deps.department, name);
      const result = known && inScope
        ? await deps.runTool(name, args, signal)
        : {
            ok: false,
            text: known ? `Tool ${name} is outside the ${deps.department?.toUpperCase()} department.` : `Unknown tool ${name}.`,
            summary: known ? `outside ${deps.department?.toUpperCase()}` : "unknown tool",
          };
      calls.push({ name, args, ok: result.ok, ms: Date.now() - started, summary: clip(result.summary, 120), tokens: tokensOf(result.text) });
      emit({ type: "tool", node: "work", call: calls[calls.length - 1] });
      return {
        state: {
          research: [...state.research, { source: `tool:${name}`, title: name, text: shrinkToolText(result.text, 2400) }],
          toolCalls: [...state.toolCalls, { name, args }],
          visits: { ...state.visits, work: (state.visits.work ?? 0) + 1 },
          transcript: [...state.transcript, `work: called ${name}`],
        },
        note: `called ${name}`,
        tools: calls,
        model: reply.model,
        tokens: reply.tokens,
      };
    }

    const draft = clip(String(parsed?.draft ?? reply.text ?? ""), 6000);
    return {
      state: {
        draft,
        critique: undefined,
        visits: { ...state.visits, work: (state.visits.work ?? 0) + 1 },
        transcript: [...state.transcript, `work: draft ${draft.length} chars`],
      },
      note: `draft written (${draft.length} chars)`,
      model: reply.model,
      tokens: reply.tokens,
    };
  };

  /* ---- critique: reflection with a verdict, and a cheap fallback so it can never block a run ---- */
  const critique = async ({ state, model, signal }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const reply = await ask(
      model,
      'You are the CRITIC. Grade the draft against the goal. Answer with ONE JSON object: {"score": 0-100, "verdict": "ship"|"revise", "issues": ["specific fixes"]}. ' +
        "Be hard: score under 70 means revise. At most 3 issues, each one a change that can be made.",
      `Goal: ${state.goal}\n\nDraft:\n${clip(state.draft, 5000)}`,
      signal,
      400,
    );
    const parsed = firstJson<{ score?: unknown; verdict?: unknown; issues?: unknown }>(reply.text);
    const score = typeof parsed?.score === "number" ? Math.max(0, Math.min(100, Math.round(parsed.score))) : 0;
    const issues = Array.isArray(parsed?.issues) ? parsed!.issues.map((issue) => clip(String(issue), 160)).slice(0, 3) : [];
    const usable = typeof parsed?.verdict === "string" && (parsed.verdict === "ship" || parsed.verdict === "revise");
    /* a critic that answers with prose has not done its job — the fallback grades what it can see */
    const fallbackVerdict = state.draft.length >= 400 ? "ship" : "revise";
    const verdict = usable ? (parsed!.verdict as "ship" | "revise") : fallbackVerdict;
    const nextCritique: Critique = {
      score: typeof parsed?.score === "number" ? score : verdict === "ship" ? 74 : 55,
      verdict,
      issues: usable ? issues : verdict === "revise" ? ["the draft is too short to be used as it is — write the artefact itself"] : [],
    };
    return {
      state: {
        critique: nextCritique,
        revisions: verdict === "revise" ? state.revisions + 1 : state.revisions,
        visits: { ...state.visits, critique: (state.visits.critique ?? 0) + 1 },
        transcript: [...state.transcript, `critique: ${nextCritique.score}/100 ${verdict}`],
      },
      note: `${nextCritique.score}/100 · ${verdict}${nextCritique.issues.length ? ` · ${nextCritique.issues.length} issue(s)` : ""}`,
      model: reply.model,
      tokens: reply.tokens,
    };
  };

  /* ---- approve: the one node that stops the run (human-in-the-loop, durable) ---- */
  const approve = async ({ state, resume }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const options = ["ship", "revise"];
    if (!resume) {
      /* asking exits here with an interrupt; the engine parks the run and saves the checkpoint */
      return {
        state: { visits: { ...state.visits, approve: (state.visits.approve ?? 0) + 1 } },
        note: "waiting for a person",
        interrupt: {
          key: `approve:${(state.visits.approve ?? 0) + 1}`,
          question: writesDarija(state.goal) ? "نكمّل و نكتب الجواب النهائي؟" : "Write the final answer from this draft?",
          options,
          detail: clip(state.draft, 1400),
        },
      };
    }
    const ship = /^ship$|^ok$|^yes$|^آه$|^wakha$|^safi$/i.test(resume.answer.trim());
    return {
      state: { visits: { ...state.visits, approve: (state.visits.approve ?? 0) + 1 }, transcript: [...state.transcript, `approve: ${resume.answer}`] },
      goto: ship ? "write" : "work",
      note: ship ? `approved (${resume.answer})` : `sent back for revision (${resume.answer})`,
    };
  };

  /* ---- write: the answer a person reads, with the caveat when the run was cut short ---- */
  const write = async ({ state, model, signal }: NodeCtx<AgentState>): Promise<NodeOut<AgentState>> => {
    const hedge =
      state.critique?.verdict === "revise" && state.revisions >= MAX_REVISIONS
        ? "\n\nThe draft still has open points from the critic; name them in one line at the end instead of hiding them."
        : "";
    const reply = await ask(
      model,
      asked(
        "You write the final answer for the person who asked. Use the draft as the body — improve it, do not restart it. " +
          "Plain text, no preamble, no 'here is', no markdown headings. If research was gathered, the facts must match it. 600 words at most.",
        state.goal,
      ) + hedge,
      `Draft:\n${clip(state.draft, 6000)}\n\nResearch:\n${clip(state.research.map((finding) => finding.text).join("\n"), 3000)}`,
      signal,
      1200,
    );
    const modelAnswer = reply.text.trim() || state.draft;
    const conversionRequest = conversionRequestFromText(state.goal);
    const conversionEvidence = state.research
      .filter((finding) => finding.source === "tool:conversion_routes")
      .map((finding) => finding.text)
      .join("\n\n");
    const exactRouteProven = conversionRequest && conversionEvidence.includes(`${conversionRequest.source} → ${conversionRequest.target} ·`);
    const contradictsRoute = exactRouteProven && /no direct conversion|no conversion function|not supported|cannot convert|can(?:not|'t|’t) convert|pas de conversion|aucune conversion|غير مدعوم/i.test(modelAnswer);
    const answer = contradictsRoute ? `The conversion registry returned:\n\n${conversionEvidence}` : modelAnswer;
    return {
      state: { answer, transcript: [...state.transcript, `write: ${answer.length} chars${contradictsRoute ? " · pinned to tool evidence" : ""}`] },
      note: contradictsRoute ? "answer pinned to conversion evidence" : `answer written (${answer.length} chars)`,
      model: reply.model,
      tokens: reply.tokens,
    };
  };

  return {
    id: "zin-agent-team",
    entry: "intake",
    nodes: {
      intake: { label: "Intake", run: intake },
      plan: { label: "Planner", run: plan },
      supervisor: { label: "Supervisor", run: supervisor },
      research: { label: "Researcher", run: research },
      work: { label: "Worker", run: work },
      critique: { label: "Critic", run: critique },
      approve: { label: "Approval", run: approve, retries: 0 },
      write: { label: "Writer", run: write },
    },
    edges: {
      intake: () => "plan",
      plan: () => "supervisor",
      supervisor: () => "supervisor",
      research: () => "supervisor",
      work: () => "supervisor",
      critique: () => "supervisor",
      approve: () => "supervisor",
      write: () => END,
    },
  };
}

/** The shape the API and the page agree on. */
export function initialAgentState(input: AgentInput): AgentState {
  return {
    goal: String(input.goal ?? "").trim().slice(0, 1200),
    mode: input.mode === "auto" ? "auto" : "supervised",
    dry: input.dry === true,
    ...(input.department ? { department: input.department } : {}),
    plan: [],
    planNote: "",
    needsResearch: false,
    research: [],
    draft: "",
    revisions: 0,
    answer: "",
    approvals: [],
    visits: {},
    toolCalls: [],
    transcript: [],
  };
}

/** The tools a graph run may call, with the site's own executor injected by the route. */
export function studioToolRunner(context: {
  origin: string;
  deviceId?: string;
  userId?: string;
  signal?: AbortSignal;
  secondsLeft?: () => number;
}) {
  return async (name: string, args: Record<string, unknown>, signal?: AbortSignal) => {
    const tool = getTool(name);
    if (!tool) return { ok: false, text: `Unknown tool: ${name}`, summary: "unknown tool" };
    const result = await tool.run(args, {
      origin: context.origin,
      images: [],
      signal: signal ?? context.signal,
      ...(context.deviceId ? { deviceId: context.deviceId } : {}),
      ...(context.userId ? { userId: context.userId } : {}),
      secondsLeft: context.secondsLeft ?? (() => 120),
    });
    return { ok: result.ok, text: result.forModel, summary: result.summary };
  };
}

export type { GraphEvent };
