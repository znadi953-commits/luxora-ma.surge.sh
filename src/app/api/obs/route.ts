import { requireUser } from "@/auth/guard";
import { listRuns } from "@/agent/runs";
import { cacheStats } from "@/obs/cache";
import { threatStats } from "@/gateway/taint";
import { askTelemetry } from "@/obs/telemetry";
import { leaderboard } from "@/router/leaderboard";
import { explain, routeMode } from "@/router/policy";

/* The observability endpoint: the same numbers the /obs page draws, plus the answer to a question
 * asked in a sentence.
 *
 * Two shapes, one route, because they are one feature:
 *   GET /api/obs            → the runs, the per-step timings, the cache counters
 *   GET /api/obs?q=…        → an answer built by counting over those same rows (src/obs/telemetry.ts)
 *
 * It is behind a session: a run contains what a person typed. Nothing here is shared between
 * accounts, and the cache counters are the only global number — an integer, no content.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const url = new URL(request.url);
  const question = (url.searchParams.get("q") ?? "").slice(0, 300);
  const runs = await listRuns(user.id, 30);

  const spans = runs.map((run) => {
    /* a waterfall needs an offset: each step starts where the one before it ended. The remaining
       time is the model's own thinking, which is the widest bar most runs have. */
    let at = 0;
    const steps = run.steps.map((step) => {
      const span = { tool: step.tool, label: step.label, ok: step.ok, ms: step.ms ?? 0, cost: step.cost ?? 0, cached: Boolean(step.cached), start: at };
      at += step.ms ?? 0;
      return span;
    });
    return {
      id: run.id,
      prompt: run.prompt.slice(0, 160),
      ms: run.ms,
      model: run.model ?? "",
      verdict: run.verdict ?? "",
      /* the critic's decision, when this run went through the gate (T133) */
      grade: run.grade ?? null,
      at: run.created_at,
      steps,
      toolsMs: steps.reduce((sum, step) => sum + step.ms, 0),
      cost: steps.reduce((sum, step) => sum + step.cost, 0),
    };
  });

  return Response.json({
    ok: true,
    cache: cacheStats(),
    /* the threat flow, counted: text from outside that carried instructions or secrets, and calls
       refused before they left (src/gateway/taint.ts). No content — counters only. */
    threats: threatStats(),
    /* which model is actually answering best, by the critic's own numbers (src/router/policy.ts) */
    models: (await leaderboard().catch(() => [])).map((row) => ({ ...row, why: explain(row, routeMode()) })),
    routeMode: routeMode(),
    runs: spans,
    ...(question ? { question, result: askTelemetry(question, runs) } : {}),
  });
}
