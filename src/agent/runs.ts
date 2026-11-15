import { one, query, t } from "@/db";
import { improveSkill } from "@/skills/learn";

/* Checkpoints for the agent — what Atlas calls "every commit, explained".

   A run is worth keeping: which prompt started it, which tools it used, in what
   order, what came back, and the answer it ended on. Without that, the agent's
   work disappears the moment the tab closes and "what did it do to my library
   yesterday" has no answer. Each run is one row, per user and per device, and
   the page at /runs reads them back. */

export type RunStep = {
  tool: string;
  label: string;
  detail: string;
  ok: boolean;
  summary: string;
  /** how long the tool took, in ms — the waterfall on /obs is drawn from this */
  ms?: number;
  /** what the step was charged, in the studio's own units (0 for a free tool) */
  cost?: number;
  /** true when the answer came from the response cache instead of the network (src/obs/cache.ts) */
  cached?: boolean;
};

export type RunGrade = {
  score: number;
  verdict: "ship" | "hedge" | "block";
  /** true when the site had to append the line of truth itself */
  hedged: boolean;
  /** "improved" | "no better" | "failed" | undefined (no repair was attempted) */
  repair?: string;
};

export type RunRecord = {
  id: string;
  prompt: string;
  answer: string;
  steps: RunStep[];
  ms: number;
  model?: string;
  /** "" until a person judges it, then "good" or "wrong" */
  verdict?: string;
  /** what the critic said before the answer was sent (src/agent/critic.ts) */
  grade?: RunGrade;
  verdictNote?: string;
  created_at: string;
};

const MAX_RUNS_PER_USER = 60;

/* A checkpoint that fails to write is a run that never happened — and for a whole task it failed
   silently, because a .catch() on the insert is the right thing for a person's request and the wrong
   thing for the truth. So the failure is counted, and /api/metrics exports the count: if it is not
   zero, the store is broken and it says so instead of pretending the run was saved. */
let storeFailures = 0;
export function runStoreFailures(): number {
  return storeFailures;
}

export async function recordRun(input: {
  userId: string;
  deviceId?: string | null;
  prompt: string;
  answer: string;
  steps: RunStep[];
  ms: number;
  model?: string;
  /** the critic's decision on the answer (src/agent/critic.ts) */
  grade?: RunGrade;
  /** the learned skills that were in front of the agent during this run */
  skills?: string[];
}): Promise<void> {
  const prompt = input.prompt.trim().slice(0, 1200);
  if (!prompt) return;
  const answer = input.answer.trim().slice(0, 6000);
  const steps = input.steps.slice(0, 16).map((step) => ({
    tool: step.tool.slice(0, 40),
    label: step.label.slice(0, 80),
    detail: step.detail.slice(0, 200),
    ok: step.ok,
    summary: step.summary.slice(0, 200),
    ms: Math.max(0, Math.round(step.ms ?? 0)),
    cost: Math.max(0, Math.round(step.cost ?? 0)),
    ...(step.cached ? { cached: true } : {}),
  }));
  const id = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  await query(
    `insert into ${t("agent_runs")} (id, user_id, device_id, prompt, answer, steps, ms, model, skills, grade, created_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9::text[], $10::jsonb, now())`,
    [
      id,
      input.userId,
      input.deviceId ?? "",
      prompt,
      answer,
      JSON.stringify(steps),
      Math.max(0, Math.round(input.ms)),
      (input.model ?? "").slice(0, 80),
      (input.skills ?? []).slice(0, 8),
      input.grade ? JSON.stringify({ ...input.grade, score: Math.max(0, Math.min(100, Math.round(input.grade.score))) }) : null,
    ],
  ).catch(() => {
    storeFailures += 1;
  });

  /* keep the drawer from filling to the ceiling: 60 runs is months of history */
  await query(
    `delete from ${t("agent_runs")} where user_id = $1 and id not in (
       select id from ${t("agent_runs")} where user_id = $1 order by created_at desc limit $2
     )`,
    [input.userId, MAX_RUNS_PER_USER],
  ).catch(() => undefined);
}

export async function listRuns(userId: string, limit = 30): Promise<RunRecord[]> {
  const rows = await query<{
    id: string;
    prompt: string;
    answer: string;
    steps: RunStep[] | string;
    ms: number;
    model: string | null;
    verdict: string | null;
    verdict_note: string | null;
    grade: RunGrade | string | null;
    created_at: string;
  }>(
    `select id, prompt, answer, steps, ms, model, verdict, verdict_note, grade, created_at from ${t("agent_runs")} where user_id = $1 order by created_at desc limit $2`,
    [userId, Math.min(60, Math.max(1, limit))],
  ).catch(() => []);
  return rows.map((row) => ({
    id: row.id,
    prompt: row.prompt,
    answer: row.answer,
    steps: typeof row.steps === "string" ? (JSON.parse(row.steps) as RunStep[]) : (row.steps ?? []),
    ms: row.ms,
    model: row.model ?? undefined,
    verdict: row.verdict ?? "",
    verdictNote: row.verdict_note ?? "",
    grade: typeof row.grade === "string" ? (JSON.parse(row.grade) as RunGrade) : (row.grade ?? undefined),
    created_at: typeof row.created_at === "string" ? row.created_at : new Date(row.created_at as unknown as string).toISOString(),
  }));
}

export async function runById(userId: string, id: string): Promise<RunRecord | null> {
  const rows = await listRuns(userId, MAX_RUNS_PER_USER);
  return rows.find((run) => run.id === id) ?? null;
}

/** The human override. Returns the run so the page can show the new state. */
export async function setVerdict(
  userId: string,
  id: string,
  verdict: "good" | "wrong",
  note: string,
): Promise<RunRecord | null> {
  await query(
    `update ${t("agent_runs")} set verdict = $3, verdict_note = $4 where id = $1 and user_id = $2`,
    [id, userId, verdict, note.trim().slice(0, 600)],
  ).catch(() => []);
  /* the human signal reaches the learning loop here, and only here: a person saying "that was
     right" or "that was wrong" about a run updates the record of the skills that were in front of
     the agent during it. The note becomes the lesson — a wrong verdict lands in the traps, a good
     one becomes a step. No verdict, no change. */
  try {
    const rows = await query<{ skills: string[] | null }>(
      `select skills from ${t("agent_runs")} where id = $1 and user_id = $2`,
      [id, userId],
    );
    const used = (rows[0]?.skills ?? []).filter(Boolean).slice(0, 8);
    if (used.length) {
      const lesson = (note.trim() || `the owner judged this run ${verdict === "good" ? "right" : "wrong"}`).slice(0, 600);
      for (const skillId of used) await improveSkill({ userId, idOrTitle: skillId, lesson, worked: verdict === "good" });
    }
  } catch {
    /* a verdict must still be saved when the skill shelf is unreachable */
  }
  return runById(userId, id);
}

/** The measurement the diagram asks for: how often did a person overturn the agent? */
export async function verdictStats(userId: string): Promise<{ judged: number; wrong: number; good: number; total: number }> {
  const row = await one<{ total: number; judged: number; wrong: number; good: number }>(
    `select count(*)::int as total,
            count(*) filter (where verdict <> '')::int as judged,
            count(*) filter (where verdict = 'wrong')::int as wrong,
            count(*) filter (where verdict = 'good')::int as good
       from ${t("agent_runs")} where user_id = $1`,
    [userId],
  ).catch(() => null);
  return row ?? { total: 0, judged: 0, wrong: 0, good: 0 };
}

export async function runCount(userId: string): Promise<number> {
  const row = await one<{ n: number }>(`select count(*)::int as n from ${t("agent_runs")} where user_id = $1`, [userId]).catch(() => null);
  return row?.n ?? 0;
}

/** Every run of every account, folded into the numbers an exporter carries.
 *
 *  The observability diagram puts a small exporter next to the workload — SLURM jobs, GPU nodes —
 *  and scrapes it, because a dashboard that reads the process directly only sees one process. This
 *  is the same idea at the size this studio actually has: one aggregate query over `agent_runs`,
 *  no per-person rows, nothing but counters (src/obs/exporter.ts, /api/metrics).
 */
export type Totals = {
  runs: number;
  steps: number;
  failed: number;
  cost: number;
  judged: number;
  wrong: number;
  tools: { tool: string; n: number; failed: number; ms: number; cost: number }[];
};

export async function agentTotals(): Promise<Totals> {
  const head = await one<{ runs: number; judged: number; wrong: number }>(
    `select count(*)::int as runs,
            count(*) filter (where verdict <> '')::int as judged,
            count(*) filter (where verdict = 'wrong')::int as wrong
       from ${t("agent_runs")}`,
  ).catch(() => null);
  const rows = await query<{ tool: string; n: number; failed: number; ms: number; cost: number }>(
    `select coalesce(s->>'tool', 'unknown') as tool,
            count(*)::int as n,
            count(*) filter (where (s->'ok')::text = 'false')::int as failed,
            coalesce(sum((s->>'ms')::int), 0)::int as ms,
            coalesce(sum((s->>'cost')::int), 0)::int as cost
       from ${t("agent_runs")} cross join lateral jsonb_array_elements(steps) s
      group by 1
      order by n desc
      limit 40`,
  ).catch(() => []);
  const steps = rows.reduce((sum, row) => sum + row.n, 0);
  const failed = rows.reduce((sum, row) => sum + row.failed, 0);
  const cost = rows.reduce((sum, row) => sum + row.cost, 0);
  return {
    runs: head?.runs ?? 0,
    judged: head?.judged ?? 0,
    wrong: head?.wrong ?? 0,
    steps,
    failed,
    cost,
    tools: rows,
  };
}
