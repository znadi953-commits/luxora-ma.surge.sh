/* Reading back what the runs already know about each model.
 *
 * One aggregate query over `agent_runs`: per model, how many graded runs and what the critic scored
 * them, plus the mean wall-clock time. No new table and no new write path — T133 started storing the
 * decision, this reads it.
 *
 * Cached in-process for a minute: the answer changes slowly, and the router asks on every request.
 * Honest limit: on a serverless platform each instance keeps its own minute, so two instances can
 * disagree about a model for up to sixty seconds. That is fine for a routing hint and it is written
 * here instead of being discovered later.
 */

import { query, t } from "@/db";
import type { ModelScore } from "./policy";

const TTL_MS = 60_000;
let cache: { at: number; rows: ModelScore[] } | null = null;
/* A failed read is not "no data": the two look the same to the router, and only one of them is a bug.
   Counting it is the lesson of T133 applied here — never swallow a storage error silently. */
let failures = 0;
let lastError = "";

export function boardFailures(): number {
  return failures;
}

export function boardError(): string {
  return lastError;
}

export function resetLeaderboard(): void {
  cache = null;
}

export async function leaderboard(now = Date.now()): Promise<ModelScore[]> {
  if (cache && now - cache.at < TTL_MS) return cache.rows;
  type Row = { model: string; n: number | string; grade: number | string | null; ms: number | string | null };
  const rows: Row[] = await query<Row>(
    `select model,
            count(*)::int as n,
            avg(coalesce((grade->>'score')::numeric, 0)) as grade,
            avg(ms) as ms
       from ${t("agent_runs")}
      where model <> '' and grade is not null
      group by model
      order by n desc
      limit 40`,
  ).catch((error: unknown) => {
    failures += 1;
    lastError = error instanceof Error ? error.message : String(error);
    console.error("[router] leaderboard read failed:", lastError);
    return [] as Row[];
  });
  const scores: ModelScore[] = rows.map((row) => ({
    model: row.model,
    n: Number(row.n) || 0,
    grade: Math.round(Number(row.grade) || 0),
    ms: Math.round(Number(row.ms) || 0),
  }));
  cache = { at: now, rows: scores };
  return scores;
}
