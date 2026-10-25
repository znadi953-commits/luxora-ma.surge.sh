import { one, query, t } from "@/db";

/* Checkpoints for the agent — what Atlas calls "every commit, explained".

   A run is worth keeping: which prompt started it, which tools it used, in what
   order, what came back, and the answer it ended on. Without that, the agent's
   work disappears the moment the tab closes and "what did it do to my library
   yesterday" has no answer. Each run is one row, per user and per device, and
   the page at /runs reads them back. */

export type RunStep = { tool: string; label: string; detail: string; ok: boolean; summary: string };

export type RunRecord = {
  id: string;
  prompt: string;
  answer: string;
  steps: RunStep[];
  ms: number;
  model?: string;
  created_at: string;
};

const MAX_RUNS_PER_USER = 60;

export async function recordRun(input: {
  userId: string;
  deviceId?: string | null;
  prompt: string;
  answer: string;
  steps: RunStep[];
  ms: number;
  model?: string;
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
  }));
  const id = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  await query(
    `insert into ${t("agent_runs")} (id, user_id, device_id, prompt, answer, steps, ms, model, created_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, now())`,
    [id, input.userId, input.deviceId ?? "", prompt, answer, JSON.stringify(steps), Math.max(0, Math.round(input.ms)), (input.model ?? "").slice(0, 80)],
  ).catch(() => undefined);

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
    created_at: string;
  }>(
    `select id, prompt, answer, steps, ms, model, created_at from ${t("agent_runs")} where user_id = $1 order by created_at desc limit $2`,
    [userId, Math.min(60, Math.max(1, limit))],
  ).catch(() => []);
  return rows.map((row) => ({
    id: row.id,
    prompt: row.prompt,
    answer: row.answer,
    steps: typeof row.steps === "string" ? (JSON.parse(row.steps) as RunStep[]) : (row.steps ?? []),
    ms: row.ms,
    model: row.model ?? undefined,
    created_at: typeof row.created_at === "string" ? row.created_at : new Date(row.created_at as unknown as string).toISOString(),
  }));
}

export async function runById(userId: string, id: string): Promise<RunRecord | null> {
  const rows = await listRuns(userId, MAX_RUNS_PER_USER);
  return rows.find((run) => run.id === id) ?? null;
}

export async function runCount(userId: string): Promise<number> {
  const row = await one<{ n: number }>(`select count(*)::int as n from ${t("agent_runs")} where user_id = $1`, [userId]).catch(() => null);
  return row?.n ?? 0;
}
