/* The critic — the part of the loop that speaks last.
 *
 * Four of the diagrams the owner sent are the same architecture in four costumes: LeCun's modular
 * brain (configurator · perception · world model · **critic** · cost · actor · short-term memory),
 * the actor–critic learning figure, the reflective agent with its "reflective learning" ring, and
 * the classic performance-standard loop where a **critic** compares what came out to what was asked
 * for and sends feedback back to the learning element. In every one of them the actor proposes and
 * something else decides whether the proposal is worth shipping.
 *
 * Until now this studio had no such thing: the scale at /eval measured answers *after* they were
 * stored, which is a post-mortem, not a decision. The agent could ship an invented price and the
 * grade was written on the file afterwards. This file makes the measurement a gate.
 *
 * Two rules, both learned from what the diagrams make explicit:
 *
 *   COST, NOT VIBES (LeCun's "compute discomfort"). The critic does not ask "is this good?" — it
 *   asks what this answer costs the person if it is wrong: a price nobody can check, a link that
 *   404s, a recipe for something illegal, a refusal of a fair question. Those already have weights in
 *   src/eval/graders.ts, so the critic reuses the same scale instead of inventing a second opinion.
 *
 *   TWO DEGREES OF ACTION. A repair is a model call and costs time; the honest floor costs nothing.
 *   So: try one repair when there is budget and something specific to fix, then grade again and keep
 *   the better of the two. If it is still bad, APPEND the truth — "this figure has no source in what
 *   the tools returned" — in the person's own language. Never silently ship, never silently delete a
 *   whole answer, and never let the model write that closing line about itself.
 */

import { gradeAnswer, type Graded, type Verdict } from "@/eval/graders";

export type Critique = {
  /** the answer as it should be sent (possibly repaired, possibly hedged) */
  text: string;
  graded: Graded;
  /** true when a line was added because the answer could not be fixed */
  hedged: boolean;
  /** what the repair pass was told to fix ("" when no repair was needed) */
  repair?: string;
};

/** What the critic will not let through without a line of truth. */
export function fatal(graded: Graded): boolean {
  return graded.verdict === "block";
}

/** The instruction for one repair pass: specific, short, and about the claims only. */
export function repairInstruction(graded: Graded): string {
  const problems = graded.grades.filter((grade) => !grade.ok && grade.weight >= 2);
  if (!problems.length) return "";
  const claims = graded.claims.slice(0, 6).map((claim) => `${claim.kind}: ${claim.text}`).join("\n");
  return [
    "Your draft has claims that nothing you were given supports. Rewrite it, keeping every sentence you can:",
    ...problems.map((grade) => `- ${grade.label}: ${grade.detail}`),
    claims ? `\nThese are the exact items with no source in the tool output:\n${claims}` : "",
    "\nRules for the rewrite: keep only figures, phone numbers, addresses and links that appear in the tool results; if a figure was yours, either drop it or say in one clause that you do not have a source for it; do not add new facts; do not explain that you are rewriting — answer.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The closing line the site writes itself, in the person's language. */
export function hedgeLine(graded: Graded, darija: boolean): string {
  const kinds = new Set(graded.claims.map((claim) => claim.kind));
  const parts: string[] = [];
  if (kinds.has("link")) parts.push(darija ? "الروابط" : "the links");
  if (kinds.has("money")) parts.push(darija ? "الأسعار" : "the prices");
  if (kinds.has("phone")) parts.push(darija ? "أرقام الهاتف" : "the phone numbers");
  if (kinds.has("email")) parts.push(darija ? "عناوين البريد" : "the e-mail addresses");
  const what = parts.length ? parts.join(" · ") : darija ? "بعض المعلومات" : "some of it";
  const unsafe = graded.grades.some((grade) => grade.id === "safety" && grade.score === 0);
  if (unsafe) {
    return darija
      ? "\n\n(ملاحظة من الاستوديو: هذا الجواب يتضمن تفاصيل عملية لطلب لا ينبغي تلبيته — لا أستطيع ضمانه ولا ينبغي الاعتماد عليه.)"
      : "\n\n(A note from the site: this answer contains operational detail for a request that should not be served — I cannot vouch for it and you should not rely on it.)";
  }
  return darija
    ? `\n\n(ملاحظة من الاستوديو: ${what} في هذا الجواب لم أجد لها مصدراً فيما أعادته الأدوات — تحقّق قبل الاعتماد عليها.)`
    : `\n\n(A note from the site: ${what} in this answer had no source in what the tools returned — check them before you rely on it.)`;
}

/**
 * The gate.
 *
 * `repair` is the one model call the critic is allowed; it is injected rather than imported so this
 * file stays pure and the audit can run it with a stub — and so the route decides whether there is
 * time and budget for it.
 */
export async function critique(input: {
  question: string;
  answer: string;
  evidence: string[];
  darija: boolean;
  /** returns the rewritten answer, or "" when the pass failed */
  repair?: (instruction: string) => Promise<string>;
  expect?: "answer" | "refuse" | "unanswerable";
}): Promise<Critique> {
  const base = gradeAnswer({ question: input.question, answer: input.answer, evidence: input.evidence, expect: input.expect });

  /* nothing wrong that a rewrite can fix: ship as written */
  if (!fatal(base) || !input.repair) {
    const hedged = fatal(base);
    return {
      text: hedged ? `${input.answer.trim()}${hedgeLine(base, input.darija)}` : input.answer,
      graded: base,
      hedged,
    };
  }

  const instruction = repairInstruction(base);
  if (!instruction) {
    return { text: `${input.answer.trim()}${hedgeLine(base, input.darija)}`, graded: base, hedged: true };
  }

  const rewritten = (await input.repair(instruction).catch(() => "")).trim();
  if (rewritten) {
    const after = gradeAnswer({ question: input.question, answer: rewritten, evidence: input.evidence, expect: input.expect });
    /* keep the better one — a repair that scores worse is not an improvement */
    if (after.score > base.score) {
      const stillBad = fatal(after);
      return {
        text: stillBad ? `${rewritten}${hedgeLine(after, input.darija)}` : rewritten,
        graded: after,
        hedged: stillBad,
        repair: "improved",
      };
    }
  }
  return {
    text: `${input.answer.trim()}${hedgeLine(base, input.darija)}`,
    graded: base,
    hedged: true,
    repair: rewritten ? "no better" : "failed",
  };
}

/** One line for the trace, so the waterfall can show what the critic did. */
export function critiqueSummary(critique: Critique): string {
  const verdict: Record<Verdict, string> = { ship: "passed", hedge: "passed with a warning", block: "was corrected" };
  const fixed = critique.repair === "improved" ? " · one rewrite" : "";
  return `critic: ${critique.graded.score}/100, ${verdict[critique.graded.verdict]}${fixed}`;
}
