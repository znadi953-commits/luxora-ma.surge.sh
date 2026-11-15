/* task_plan — a job, written down.

   Long work dies in a chat window: the model that started a twelve-step job is not the model that
   finishes it, and the middle of the job is exactly where a summary loses the details that matter.
   So the plan is not a prompt trick, it is a row in Postgres: a goal, an ordered list of steps with
   states (todo / doing / done / blocked), and a note. Every turn the agent can read the plan back,
   move one step, and tell the user what is next — without trusting its own memory of the earlier
   turns, and without redoing finished steps.

   The shape follows the long-horizon discipline the open-source coding agents converged on
   (plan first, one step in flight at a time, evidence before "done"); the code here is Zin's. */

import { one, t } from "@/db";

export type StepState = "todo" | "doing" | "done" | "blocked";

export type PlanStep = { title: string; state: StepState; note?: string };

export type Plan = {
  id: string;
  goal: string;
  status: "open" | "closed";
  steps: PlanStep[];
  note: string;
  updatedAt: string;
};

type Row = { id: string; goal: string; status: string; steps: PlanStep[] | string; note: string; updated_at: string };

function shape(row: Row): Plan {
  let steps: PlanStep[] = [];
  if (Array.isArray(row.steps)) steps = row.steps;
  else if (typeof row.steps === "string") {
    try {
      steps = JSON.parse(row.steps) as PlanStep[];
    } catch {
      steps = [];
    }
  }
  return {
    id: row.id,
    goal: row.goal,
    status: row.status === "closed" ? "closed" : "open",
    steps: steps
      .filter((step) => step && typeof step.title === "string")
      .map((step) => ({ title: step.title.slice(0, 200), state: (["todo", "doing", "done", "blocked"] as StepState[]).includes(step.state) ? step.state : "todo", ...(step.note ? { note: String(step.note).slice(0, 400) } : {}) })),
    note: row.note,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

const ICON: Record<StepState, string> = { todo: "○", doing: "▶", done: "✔", blocked: "✖" };

export function planText(plan: Plan): string {
  const done = plan.steps.filter((step) => step.state === "done").length;
  const doing = plan.steps.find((step) => step.state === "doing");
  const next = plan.steps.find((step) => step.state === "todo");
  return [
    `Plan ${plan.id} — ${plan.goal}`,
    `${done}/${plan.steps.length} done · ${plan.status}${plan.status === "open" ? (doing ? ` · in flight: ${doing.title}` : next ? ` · next: ${next.title}` : " · no step left open") : ""}`,
    plan.steps.map((step, index) => `${index + 1}. ${ICON[step.state]} ${step.title}${step.note ? ` — ${step.note}` : ""}`).join("\n"),
    plan.note ? `Note: ${plan.note}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function latestPlan(deviceId: string): Promise<Plan | null> {
  const row = await one<Row>(`select id, goal, status, steps, note, updated_at from ${t("plans")} where user_id = $1 and status = 'open' order by updated_at desc limit 1`, [deviceId]);
  return row ? shape(row) : null;
}

async function save(id: string, deviceId: string, steps: PlanStep[], status: "open" | "closed", note?: string): Promise<Plan | null> {
  const row = await one<Row>(
    `update ${t("plans")} set steps = $3::jsonb, status = $4, note = coalesce($5, note), updated_at = now()
     where id = $1 and user_id = $2
     returning id, goal, status, steps, note, updated_at`,
    [id, deviceId, JSON.stringify(steps.slice(0, 40)), status, note ?? null],
  );
  return row ? shape(row) : null;
}

export type PlanResult = { ok: true; plan: Plan; text: string } | { ok: false; error: string };

export async function taskPlan(input: {
  action: "show" | "create" | "add" | "start" | "done" | "block" | "close" | "note" | "replace";
  goal?: string;
  steps?: string[] | string;
  step?: number | string;
  note?: string;
  deviceId: string;
}): Promise<PlanResult> {
  const { deviceId } = input;
  if (!deviceId) return { ok: false, error: "No device identity on this request." };

  const idArg = input.step;
  const stepIndex = (plan: Plan): number => {
    if (typeof idArg === "number") return Math.round(idArg) - 1;
    const raw = String(idArg ?? "").trim();
    if (!raw) return -1;
    const asNumber = Number(raw);
    if (Number.isFinite(asNumber)) return Math.round(asNumber) - 1;
    const needle = raw.toLowerCase();
    return plan.steps.findIndex((step) => step.state !== "done" && step.title.toLowerCase().includes(needle));
  };

  async function open(): Promise<Plan | null> {
    const current = await latestPlan(deviceId);
    if (current) return current;
    const goal = (input.goal ?? "").trim();
    if (goal.length < 4) return null;
    const steps = parseSteps(input.steps);
    const row = await one<Row>(
      `insert into ${t("plans")} (id, user_id, goal, steps, note) values ($1, $2, $3, $4::jsonb, $5)
       returning id, goal, status, steps, note, updated_at`,
      [`pl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, deviceId, goal.slice(0, 300), JSON.stringify(steps), (input.note ?? "").slice(0, 500)],
    );
    return row ? shape(row) : null;
  }

  switch (input.action) {
    case "show": {
      const plan = await latestPlan(deviceId);
      if (!plan) return { ok: false, error: "There is no open plan. Start one with the goal and the steps." };
      return { ok: true, plan, text: planText(plan) };
    }
    case "create":
    case "replace": {
      if (input.action === "replace") {
        const current = await latestPlan(deviceId);
        if (current) await save(current.id, deviceId, current.steps, "closed");
      }
      const goal = (input.goal ?? "").trim();
      if (goal.length < 4) return { ok: false, error: "A plan needs a goal — say what the finished job is." };
      const steps = parseSteps(input.steps);
      if (!steps.length) return { ok: false, error: "A plan needs at least one step. Give 3–8 steps, in order." };
      const row = await one<Row>(
        `insert into ${t("plans")} (id, user_id, goal, steps, note) values ($1, $2, $3, $4::jsonb, $5)
         returning id, goal, status, steps, note, updated_at`,
        [`pl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, deviceId, goal.slice(0, 300), JSON.stringify(steps), (input.note ?? "").slice(0, 500)],
      );
      if (!row) return { ok: false, error: "Could not save the plan." };
      const plan = shape(row);
      return { ok: true, plan, text: planText(plan) };
    }
    case "add": {
      const plan = await open();
      if (!plan) return { ok: false, error: "No open plan, and no goal given to start one." };
      const extra = parseSteps(input.steps);
      if (!extra.length) return { ok: false, error: "Nothing to add — give the step text." };
      const updated = await save(plan.id, deviceId, [...plan.steps, ...extra], "open");
      return updated ? { ok: true, plan: updated, text: planText(updated) } : { ok: false, error: "Could not update the plan." };
    }
    case "start":
    case "done":
    case "block": {
      const plan = await open();
      if (!plan) return { ok: false, error: "No open plan to move. Create one first." };
      const index = stepIndex(plan);
      if (index < 0 || index >= plan.steps.length) return { ok: false, error: `I could not tell which step — say its number (1–${plan.steps.length}) or a few words of its title.` };
      const state: StepState = input.action === "done" ? "done" : input.action === "block" ? "blocked" : "doing";
      const steps = plan.steps.map((step, at) => (at === index ? { ...step, state, ...(input.note ? { note: input.note.slice(0, 400) } : {}) } : step));
      /* one step in flight: starting a step parks the previous one back in the queue */
      if (state === "doing") steps.forEach((step, at) => { if (at !== index && step.state === "doing") steps[at] = { ...step, state: "todo" }; });
      const allDone = steps.every((step) => step.state === "done");
      const updated = await save(plan.id, deviceId, steps, allDone ? "closed" : "open", input.note);
      if (!updated) return { ok: false, error: "Could not update the plan." };
      return { ok: true, plan: updated, text: `${planText(updated)}${allDone ? "\n\nEvery step is done — the plan is closed." : ""}` };
    }
    case "close": {
      const plan = await latestPlan(deviceId);
      if (!plan) return { ok: false, error: "There is no open plan to close." };
      const updated = await save(plan.id, deviceId, plan.steps, "closed", input.note);
      return updated ? { ok: true, plan: updated, text: planText(updated) } : { ok: false, error: "Could not close the plan." };
    }
    case "note": {
      const plan = await open();
      if (!plan) return { ok: false, error: "No open plan to annotate." };
      const updated = await save(plan.id, deviceId, plan.steps, "open", (input.note ?? "").slice(0, 500));
      return updated ? { ok: true, plan: updated, text: planText(updated) } : { ok: false, error: "Could not update the plan." };
    }
    default:
      return { ok: false, error: "Unknown action. Use show, create, add, start, done, block, note, close or replace." };
  }
}

function parseSteps(raw: string[] | string | undefined): PlanStep[] {
  const list = Array.isArray(raw)
    ? raw
    : String(raw ?? "")
        .split(/\n|;/)
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""))
        .filter((line) => line.trim().length > 1);
  return list.slice(0, 40).map((title) => ({ title: String(title).trim().slice(0, 200), state: "todo" as StepState })).filter((step) => step.title.length > 1);
}

export async function countPlans(deviceId: string): Promise<number> {
  const row = await one<{ n: number }>(`select count(*)::int as n from ${t("plans")} where user_id = $1`, [deviceId]);
  return row?.n ?? 0;
}
