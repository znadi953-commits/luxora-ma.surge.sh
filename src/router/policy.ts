/* The model router, decided by measurement instead of by habit.
 *
 * Microsoft's Model Router (Ignite 2025) is one endpoint in front of a dozen models that picks, per
 * request, on four signals the article lists: **prompt complexity · latency · cost · quality**, and it
 * exposes three modes — cost-saving, quality, balanced — plus a model subset. The gains they report
 * come from the same place ours used to leak: a single "decent" model doing every job, wasting money
 * on the easy ones and under-serving the hard ones.
 *
 * This studio had the opposite of a router: a fixed chain, "the models tested to work on the free
 * plan, in their tested order". That order was decided once, by hand, and never updated — while every
 * run was writing down which model answered and what the critic scored it (T133). The data to route
 * by quality was already being collected and nothing was reading it.
 *
 * So the rule here is narrow and checkable:
 *
 *   PROVEN GOOD FIRST.  A model with a real average grade (n ≥ 3, mean ≥ 80) goes in front.
 *   EXPLORE IN THE MIDDLE. Models with too little data stay where they are — they must get traffic,
 *                          or they will never earn a grade. This is a bandit, not a leaderboard.
 *   PROVEN BAD LAST.    n ≥ 3 and mean < 60 goes behind everything, unless a mode says otherwise.
 *   NO SILENT DELETION.  Nothing is removed. A model that loses is still tried when the others fail,
 *                        because one bad week on a free tier is not a verdict on the model.
 *
 * The cost of a wrong grade is asymmetric, which is why the modes exist:
 *   balanced (default) · quality (a bad answer is worse than a slow one) · cost (a cheap answer now
 *   beats a perfect one later — the case of a batch of small requests).
 */

export type RouteMode = "balanced" | "quality" | "cost";

export type ModelScore = {
  /** the model name as the run stored it */
  model: string;
  /** how many graded runs back this number */
  n: number;
  /** mean critic score, 0–100 */
  grade: number;
  /** mean time to answer, ms — the latency signal */
  ms: number;
};

export type Verdict = "proven" | "exploring" | "failing";

/** Minimum runs before a mean grade is allowed to move a model. */
export const MIN_RUNS = 3;
export const GOOD = 80;
export const BAD = 60;

export function verdictOf(score: ModelScore): Verdict {
  if (score.n < MIN_RUNS) return "exploring";
  if (score.grade >= GOOD) return "proven";
  if (score.grade < BAD) return "failing";
  return "exploring";
}

/** The mode, from the environment, because a deployment picks one and a person should not. */
export function routeMode(value = process.env.ROUTER_MODE): RouteMode {
  const mode = (value ?? "").trim().toLowerCase();
  return mode === "quality" || mode === "cost" ? mode : "balanced";
}

/**
 * One number per model for this mode, higher is better.
 *
 * In `quality` a proven model always beats an unproven one, whatever its speed. In `cost` speed is
 * allowed to outweigh a small quality difference, because on a free tier the scarce thing is the
 * person's time, not the token. `balanced` keeps quality dominant and lets latency break ties.
 */
export function rank(score: ModelScore, mode: RouteMode): number {
  const verdict = verdictOf(score);
  const confidence = Math.min(1, score.n / 10);
  /* an unproven model sits at the middle of the scale: it must be tried, but not trusted */
  const quality = verdict === "exploring" ? 70 : score.grade;
  const speed = 1 - Math.min(1, score.ms / 30_000);
  if (mode === "quality") return quality * (0.7 + 0.3 * confidence) + speed * 10;
  if (mode === "cost") return quality * 0.5 + speed * 50;
  return quality * 0.85 + speed * 15 * (1 - confidence) + confidence * 5;
}

/** The subset a route may use: proven models first, explorers in place, failures last. */
export function orderByScore<T extends { model: string }>(targets: T[], scores: ModelScore[], mode: RouteMode): T[] {
  if (!scores.length || targets.length < 2) return targets;
  const byModel = new Map(scores.map((score) => [score.model.toLowerCase(), score]));
  /* `value` is 0 — "no measurement yet" — for anything with fewer than MIN_RUNS graded runs, so a
     single fast answer cannot promote a model. Exploration is neutral by construction. */
  const banded = targets.map((target, index) => {
    const score = byModel.get(target.model.toLowerCase());
    if (!score || score.n < MIN_RUNS) return { target, index, band: 1, value: 0 };
    const verdict = verdictOf(score);
    return { target, index, band: verdict === "proven" ? 0 : verdict === "exploring" ? 1 : 2, value: rank(score, mode) };
  });
  /* stable: within a band the measured value decides, and a tie keeps the hand-tested order */
  return banded
    .sort((a, b) => a.band - b.band || b.value - a.value || a.index - b.index)
    .map((row) => row.target);
}

/** How the decision reads, for the trace and for /obs. */
export function explain(score: ModelScore | undefined, mode: RouteMode): string {
  const label = mode === "balanced" ? "balanced" : mode;
  if (!score) return `no data yet — exploring (${label})`;
  const verdict = verdictOf(score);
  if (verdict === "exploring") return `${score.n} graded run(s), mean ${score.grade} — still exploring (${label})`;
  return `${score.grade}/100 over ${score.n} runs, ${Math.round(score.ms)} ms — ${verdict} (${label})`;
}
