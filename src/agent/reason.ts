/* Reasoning before answering — system 2, on free models.

   A single pass from a small free model is fast and shallow. For a hard question (an architecture,
   a proof, a security decision, a plan with money in it) the shape below does what a careful person
   does, and shows every phase so the work is not a black box:

     1. FRAME     restate the question, list the constraints, and name what is unknown.
     2. DRAFT     two answers written independently at high temperature — disagreement between
                  them is information, not noise.
     3. CRITIQUE  each draft is attacked: wrong facts, a step that does not follow, a case that
                  breaks it, a cheaper solution nobody mentioned.
     4. REPAIR    one answer is written from the drafts and the critique, and it must say which
                  criticism it accepted and which it rejected.
     5. CHECK     the arithmetic and the claims that a program can check are checked by running
                  them (the same sandbox the code tools use), and the result is shown.

   Nothing here is theatre: the phases are separate model calls, their text is what the next phase
   receives, and the final answer is a different call from the drafts. */

import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { runJs, runText } from "@/sandbox/js";

export type Phase = "frame" | "draft" | "critique" | "repair" | "check";

export type PhaseEvent = {
  phase: Phase;
  /** what this phase produced (already trimmed) */
  text: string;
  model: string;
  ms: number;
};

export type ReasonResult = {
  answer: string;
  phases: PhaseEvent[];
  /** what the sandbox said about the arithmetic, when there was any to check */
  check: { code: string; output: string; ok: boolean } | null;
  ms: number;
  models: string[];
};

const SYSTEM = `You are the careful half of Zin's agent. You are not talking to the user yet: another
pass will do that. Be exact, short, and concrete. No pleasantries, no headings that say nothing, no
restating the question back as if it were an answer.`;

function trim(text: string, max = 1_600): string {
  const clean = (text ?? "").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/** A tiny arithmetic extractor: if the drafts contain an equation chain, check it in the sandbox. */
function arithmeticFrom(text: string): string | null {
  /* the ways a model writes a sum: × · ∗ ≈ − and Arabic-Indic digits all reach the same check */
  const normal = text
    .replace(/[×·∗]/g, "*")
    .replace(/[−–—]/g, "-")
    .replace(/[≈~]/g, "=")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/(\d)\s*(?:درهم|DH|dh|MAD)\b/gi, "$1");
  const expressions = [...normal.matchAll(/([\d][\d\s.,+\-*/()%^]{4,60}=\s*-?[\d.,]+)/g)].map((match) => match[1].replace(/\^/g, "**").replace(/,/g, ""));
  if (!expressions.length) return null;
  const safe = expressions.filter((expression) => /^[\d\s.+\-*/()%=]+$/.test(expression)).slice(0, 5);
  if (!safe.length) return null;
  return safe.map((expression) => {
    const [left, right] = expression.split("=");
    return `console.log(${JSON.stringify(expression.trim())}, "→", Math.abs((${left.trim()}) - (${right.trim()})) < 0.01 ? "correct" : "WRONG, it is " + (${left.trim()}));`;
  }).join("\n");
}

export async function reasonDeep(input: {
  question: string;
  /** extra context the caller already gathered (a document, a tool result, the memory) */
  context?: string;
  signal?: AbortSignal;
  onPhase?: (event: PhaseEvent) => void;
}): Promise<ReasonResult> {
  const started = Date.now();
  const phases: PhaseEvent[] = [];
  const models: string[] = [];
  const budget = { temperature: 0.35, maxTokens: 900, signal: input.signal };
  const context = (input.context ?? "").trim();

  const call = async (phase: Phase, messages: ChatMessage[], temperature = 0.35, maxTokens = 900): Promise<string> => {
    const at = Date.now();
    let text = "";
    let model = "";
    try {
      const completion = await routeChatComplete("auto", messages, { ...budget, temperature, maxTokens });
      text = completion.content.trim();
      model = completion.model;
    } catch (error) {
      text = `(this phase did not answer: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"})`;
      model = "none";
    }
    const event: PhaseEvent = { phase, text: trim(text, phase === "draft" ? 1_200 : 1_600), model, ms: Date.now() - at };
    phases.push(event);
    if (model !== "none") models.push(model);
    input.onPhase?.(event);
    return text;
  };

  const withContext = context ? `\n\nWHAT I ALREADY HAVE (use it, do not invent around it):\n${context.slice(0, 6_000)}` : "";

  /* 1. frame */
  const frame = await call("frame", [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Question: ${input.question}${withContext}\n\nDo four things, in this order, in under 150 words:\n1. What is really being asked (one sentence).\n2. The constraints that matter.\n3. What is unknown and has to be assumed — say the assumption.\n4. The shape of a correct answer.`,
    },
  ], 0.2, 400);

  /* 2. two independent drafts, in parallel — disagreement is information */
  const draftPrompt = `Question: ${input.question}${withContext}\n\nFraming already done by someone else:\n${frame}\n\nNow answer it properly: concrete, specific, no filler. If there are options, name the one you would pick and why. If numbers are involved, show the arithmetic. Under 300 words.`;
  const [draftA, draftB] = await Promise.all([
    call("draft", [{ role: "system", content: SYSTEM }, { role: "user", content: draftPrompt }], 0.85, 700),
    call("draft", [{ role: "system", content: SYSTEM }, { role: "user", content: `${draftPrompt}\n\n(Write your own answer independently. Do not try to agree with anyone.)` }], 0.85, 700),
  ]);

  /* 3. critique — against both drafts */
  const critique = await call("critique", [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Question: ${input.question}${withContext}\n\nDraft A:\n${draftA}\n\nDraft B:\n${draftB}\n\nAttack both. List only what could be wrong or missing: a fact, a step that does not follow, a case that breaks it, a cost or risk nobody named, a much simpler solution. Where they disagree, say which is right and why. Numbered, under 200 words. If a draft is simply correct, say so in one line — do not invent objections.`,
    },
  ], 0.4, 500);

  /* 5a. check the arithmetic with the sandbox before the final answer is written */
  const code = arithmeticFrom(`${draftA}\n${draftB}`);
  let check: ReasonResult["check"] = null;
  if (code) {
    const result = await runJs(`const out = [];\nconsole.log = (...a) => out.push(a.join(" "));\n${code}\nreturn out.join("\\n");`, { timeoutMs: 3_000 });
    check = { code, output: runText(result).slice(0, 1_200), ok: result.ok };
    phases.push({ phase: "check", text: result.ok ? result.output.join("\n").slice(0, 800) || "the arithmetic checks out" : `the arithmetic did not run: ${result.error ?? ""}`, model: "sandbox", ms: result.ms });
    input.onPhase?.(phases[phases.length - 1]);
  } else {
    /* no sum in the drafts is a result too — the phase is reported either way, so "it checks the
       arithmetic" is never a claim that quietly did not happen */
    const none: PhaseEvent = { phase: "check", text: "nothing in the drafts was a computable claim — there was no sum to verify in the sandbox", model: "sandbox", ms: 0 };
    phases.push(none);
    input.onPhase?.(none);
  }

  /* 4. repair — the answer that will be used */
  const answer = await call("repair", [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Question: ${input.question}${withContext}\n\nFraming:\n${frame}\n\nDraft A:\n${draftA}\n\nDraft B:\n${draftB}\n\nCritique:\n${critique}${check ? `\n\nA sandbox checked the arithmetic:\n${check.output}` : ""}\n\nWrite the final answer. Take what survived the critique, drop what did not. If a number was wrong, use the corrected one. Be direct and complete, in the language of the question, in the user's own register — and do not mention that there were drafts or phases unless the user asked.`,
    },
  ], 0.3, 1_000);

  return { answer: answer.trim(), phases, check, ms: Date.now() - started, models: [...new Set(models)] };
}

/** The phases as text, for a tool result or a report: the work, visible. */
export function phasesText(phases: PhaseEvent[]): string {
  return phases
    .map((phase) => `[${phase.phase}${phase.model !== "sandbox" ? ` · ${phase.model}` : ""} · ${phase.ms} ms]\n${phase.text}`)
    .join("\n\n");
}
