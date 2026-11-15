import { createHash } from "node:crypto";

import { query, t } from "@/db";

/* The learning loop — the one thing an agent needs that a prompt cannot give it.
 *
 * Zin already had two kinds of knowledge: `mind_notes` (material the owner handed over) and the
 * skills library (45 briefs written by us, the same for everyone). Neither is what Hermes Agent
 * describes as its own closed loop — "it creates skills from experience, improves them during use,
 * and searches its own past conversations" — and that loop is the honest gap this file fills, in
 * our own code and our own shapes.
 *
 * Two rules shape every function here, for the same reason the standing rules have them:
 *
 *   1. A skill is a PROCEDURE, not a fact. "How we do the price list for this shop, step by step,
 *      and the trap in step 3" — not "the shop is in Casablanca". Facts belong to memory; the loop
 *      here is for the part that was hard.
 *   2. Nothing the model writes is trusted as true forever. A learned skill carries how many times
 *      it was used and how many times it worked, and `improve` appends what actually happened. A
 *      skill that keeps failing is visible as such instead of being repeated proudly.
 *
 * The shape, deliberately small: title · when to use it · steps · the traps · tags. Matched to the
 * question at the start of a run by its own words, so the agent works from a procedure it already
 * paid for once. */

export type LearnedSkill = {
  id: string;
  title: string;
  use_when: string;
  steps: string;
  traps: string;
  tags: string[];
  uses: number;
  wins: number;
  version: number;
  source: string;
  status: "active" | "retired";
  created_at: string;
  updated_at: string;
};

const MAX_SKILLS = 60;
const MAX_TITLE = 120;
const MAX_WHEN = 240;
const MAX_STEPS = 4_000;
const MAX_TRAPS = 1_200;

const STOP = new Set(
  `the a an and or of to in on for with from is are was were be been it this that these those as at by
   le la les des du un une et ou de en pour avec sur dans est sont ce cette ces il elle ils elles
   dyal dial fi mn men 3la li ma had hadi hada howa hiya wa bach ana nta hna dir dert kifach chno ach
   how do does did you i my me we our can could should would make made get got use used`.split(/\s+/),
);

function words(text: string): string[] {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[`*_[\]()<>"'’:,.;!?/\\|]+/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** The same procedure described again is the same skill: the title and the steps decide it, not
 *  the wording of the moment. */
export function skillKey(title: string, steps: string): string {
  const normal = `${title} ${steps}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1_500);
  return createHash("sha1").update(normal).digest("hex").slice(0, 20);
}

/** A skill worth keeping has a name and at least two lines of procedure. */
export function usableSkill(input: { title?: string; steps?: string }): { ok: boolean; why?: string } {
  const title = String(input.title ?? "").trim();
  const steps = String(input.steps ?? "").trim();
  if (title.length < 4) return { ok: false, why: "give the skill a name of its own (4+ characters)" };
  if (steps.split("\n").filter((line) => line.trim().length > 3).length < 2 && steps.length < 60) {
    return { ok: false, why: "a skill needs the steps, not a one-line summary — at least two real steps" };
  }
  return { ok: true };
}

/** Cleaned for storage: the title short, the steps as the list they were given as. */
export function cleanSkill(input: { title: string; useWhen?: string; steps: string; traps?: string; tags?: string[] }): {
  title: string;
  use_when: string;
  steps: string;
  traps: string;
  tags: string[];
} {
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
  const steps = String(input.steps ?? "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .map((line, index) => `${index + 1}. ${line}`)
    .join("\n")
    .slice(0, MAX_STEPS);
  return {
    title,
    use_when: String(input.useWhen ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_WHEN),
    steps,
    traps: String(input.traps ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TRAPS),
    tags: [...new Set((input.tags ?? []).map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 8),
  };
}

/** Which learned skills the question calls for, best first. Words of the question against the
 *  name, the "when to use" line and the tags; a skill that has worked before is worth more than a
 *  brand-new one, but a new one is never hidden. */
export function rankLearned(skills: LearnedSkill[], question: string, limit = 3): { skill: LearnedSkill; score: number; why: string }[] {
  const keys = [...new Set(words(question))];
  const scored = skills
    .filter((skill) => skill.status === "active")
    .map((skill) => {
      const titleWords = words(`${skill.title} ${skill.tags.join(" ")}`);
      const whenWords = words(skill.use_when);
      let score = 0;
      const why: string[] = [];
      for (const key of keys) {
        if (titleWords.some((word) => word === key || word.startsWith(key) || key.startsWith(word))) {
          score += 4;
          why.push(key);
        } else if (whenWords.includes(key)) {
          score += 2;
          why.push(key);
        }
      }
      /* experience counts, but never enough to surface a skill the question has nothing to do with */
      const record = skill.wins * 0.5 - (skill.uses - skill.wins) * 0.25;
      return { skill, score: score + (score > 0 ? record : 0), why: why.slice(0, 3).join(", ") };
    })
    .filter((row) => row.score > 0);
  return scored.sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
}

/** What the agent is given before it starts: its own procedures, with their record. */
export function formatLearned(rows: { skill: LearnedSkill; why?: string }[], limit = 3): string {
  if (!rows.length) return "";
  const blocks = rows.slice(0, limit).map(({ skill }) => {
    const record = skill.uses > 0 ? ` — worked ${skill.wins}/${skill.uses} times` : " — not used yet";
    return `▸ ${skill.title}${record}\n  when: ${skill.use_when || "as the steps say"}\n  steps:\n${skill.steps
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n")}${skill.traps ? `\n  traps: ${skill.traps}` : ""}`;
  });
  return `SKILLS YOU LEARNED IN EARLIER RUNS (your own procedures, written down after they worked — follow them instead of working it out again, and say if the situation has changed):\n\n${blocks.join(
    "\n\n",
  )}`;
}

export async function listLearned(userId: string): Promise<LearnedSkill[]> {
  return query<LearnedSkill>(
    `select id, title, use_when, steps, traps, tags, uses, wins, version, source, status, created_at, updated_at
       from ${t("learned_skills")} where user_id = $1 order by updated_at desc limit ${MAX_SKILLS}`,
    [userId],
  ).catch(() => [] as LearnedSkill[]);
}

export async function matchLearned(userId: string, question: string, limit = 3): Promise<{ skill: LearnedSkill; why: string }[]> {
  const all = await listLearned(userId);
  return rankLearned(all, question, limit).map((row) => ({ skill: row.skill, why: row.why }));
}

/** Counts a use: called when a skill is actually put in front of the agent, so "worked 3/4" means
 *  something real. Failure is counted separately by `improveSkill(..., worked: false)`. */
export async function recordUse(userId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await query(
    `update ${t("learned_skills")} set uses = uses + 1, updated_at = now()
      where user_id = $1 and id = any($2::text[])`,
    [userId, ids.slice(0, 8)],
  ).catch(() => null);
}

/** Writing the procedure down. Repeat wording returns the skill that is already there. */
export async function learnSkill(input: {
  userId: string;
  title: string;
  useWhen?: string;
  steps: string;
  traps?: string;
  tags?: string[];
  source?: string;
}): Promise<{ skill: LearnedSkill | null; existed: boolean; why?: string }> {
  const usable = usableSkill(input);
  if (!usable.ok) return { skill: null, existed: false, why: usable.why };
  const clean = cleanSkill(input);
  const key = skillKey(clean.title, clean.steps);
  const rows = await query<LearnedSkill & { reused: boolean }>(
    `insert into ${t("learned_skills")}
       (id, user_id, title, use_when, steps, traps, tags, source, skill_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict (user_id, skill_key) do update
       set updated_at = now(),
           /* a later copy with no moment of its own must not erase the one that works */
           use_when = case when excluded.use_when <> '' then excluded.use_when else learned_skills.use_when end
     returning id, title, use_when, steps, traps, tags, uses, wins, version, source, status, created_at, updated_at,
               (xmax <> 0) as reused`,
    [
      `sk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      input.userId,
      clean.title,
      clean.use_when,
      clean.steps,
      clean.traps,
      clean.tags,
      (input.source ?? "run").slice(0, 40),
      key,
    ],
  ).catch(() => [] as (LearnedSkill & { reused: boolean })[]);
  const row = rows[0];
  if (!row) return { skill: null, existed: false, why: "the learned-skills table is not reachable right now" };
  await query(
    `delete from ${t("learned_skills")} where user_id = $1 and status = 'active' and id not in (
       select id from ${t("learned_skills")} where user_id = $1 order by updated_at desc limit ${MAX_SKILLS})`,
    [input.userId],
  ).catch(() => null);
  return { skill: row, existed: Boolean(row.reused) };
}

/** The self-improvement half: what actually happened on the next run goes back into the skill. A
 *  lesson that worked bumps `wins`; one that did not is written into the traps, and the version
 *  moves either way so an old copy is recognisable. */
export async function improveSkill(input: {
  userId: string;
  idOrTitle: string;
  lesson: string;
  worked?: boolean;
}): Promise<LearnedSkill | null> {
  const lesson = String(input.lesson ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (lesson.length < 8) return null;
  const wanted = String(input.idOrTitle ?? "").trim();
  const target = await query<LearnedSkill>(
    `select id, title, use_when, steps, traps, tags, uses, wins, version, source, status, created_at, updated_at
       from ${t("learned_skills")} where user_id = $1 and (id = $2 or lower(title) = lower($2))
       order by updated_at desc limit 1`,
    [input.userId, wanted],
  ).catch(() => [] as LearnedSkill[]);
  const skill = target[0];
  if (!skill) return null;
  const worked = input.worked !== false;
  const traps = worked
    ? skill.traps
    : [skill.traps, lesson].filter(Boolean).join(" · ").slice(0, MAX_TRAPS);
  const steps = worked && !skill.steps.includes(lesson) ? `${skill.steps}\n${skill.steps.split("\n").length + 1}. ${lesson}`.slice(0, MAX_STEPS) : skill.steps;
  const rows = await query<LearnedSkill>(
    `update ${t("learned_skills")}
        set steps = $3, traps = $4, wins = wins + $5, version = version + 1, updated_at = now()
      where user_id = $1 and id = $2
      returning id, title, use_when, steps, traps, tags, uses, wins, version, source, status, created_at, updated_at`,
    [input.userId, skill.id, steps, traps, worked ? 1 : 0],
  ).catch(() => [] as LearnedSkill[]);
  return rows[0] ?? null;
}

export async function retireSkill(userId: string, idOrTitle: string): Promise<LearnedSkill | null> {
  const rows = await query<LearnedSkill>(
    `update ${t("learned_skills")} set status = 'retired', updated_at = now()
      where user_id = $1 and (id = $2 or lower(title) = lower($2))
      returning id, title, use_when, steps, traps, tags, uses, wins, version, source, status, created_at, updated_at`,
    [userId, String(idOrTitle ?? "").trim()],
  ).catch(() => [] as LearnedSkill[]);
  return rows[0] ?? null;
}

/* ── its own past conversations ─────────────────────────────────────────────────────────────────
   A run is already recorded (agent_runs: the prompt, the tools in order, the answer). Reading it
   back is the other half of the loop: "how did we do this last time, and did it work?" — searched
   by the words of the question, reported as the tool chain that was used, not as prose. */

export type RunMemory = {
  id: string;
  prompt: string;
  answer: string;
  tools: string[];
  ms: number;
  verdict: string;
  created_at: string;
  score: number;
};

export function scoreRun(run: { prompt: string; answer: string; tools: string[]; verdict?: string }, question: string): number {
  const keys = [...new Set(words(question))];
  if (!keys.length) return 0;
  const hay = new Set(words(`${run.prompt} ${run.answer} ${run.tools.join(" ")}`));
  let score = 0;
  for (const key of keys) if (hay.has(key)) score += 1;
  /* a run the owner marked good is worth reading first; one marked wrong is worth knowing about */
  if (run.verdict === "good") score += 2;
  if (run.verdict === "wrong") score -= 1;
  return score;
}

export async function recallRuns(userId: string, question: string, limit = 4): Promise<RunMemory[]> {
  const rows = await query<{ id: string; prompt: string; answer: string; steps: { tool?: string; ok?: boolean }[]; ms: number; verdict: string; created_at: string }>(
    `select id, prompt, answer, steps, ms, verdict, created_at from ${t("agent_runs")}
      where user_id = $1 order by created_at desc limit 200`,
    [userId],
  ).catch(() => []);
  const scored = rows
    .map((row) => {
      const tools = (Array.isArray(row.steps) ? row.steps : []).map((step) => String(step.tool ?? "")).filter(Boolean);
      return {
        id: row.id,
        prompt: row.prompt,
        answer: row.answer,
        tools: [...new Set(tools)],
        ms: row.ms,
        verdict: row.verdict ?? "",
        created_at: row.created_at,
        score: scoreRun({ prompt: row.prompt, answer: row.answer, tools, verdict: row.verdict }, question),
      };
    })
    .filter((run) => run.score > 0)
    .sort((a, b) => b.score - a.score || new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return scored.slice(0, Math.max(1, limit));
}

export function formatRuns(runs: RunMemory[]): string {
  if (!runs.length) return "";
  return runs
    .map((run, index) => {
      const when = new Date(run.created_at).toISOString().slice(0, 10);
      const verdict = run.verdict === "wrong" ? " (the owner said this one was wrong)" : run.verdict === "good" ? " (the owner said this one was right)" : "";
      return `[${index + 1}] ${when}${verdict} — you were asked: “${run.prompt.slice(0, 200)}”\n    tools, in order: ${run.tools.join(" → ") || "none"}\n    what you answered: ${run.answer.replace(/\s+/g, " ").slice(0, 400)}`;
    })
    .join("\n\n");
}

/** The nudges: said to the agent only when it applies — a long job is the moment to write the
 *  procedure down, and a repeated kind of job is the moment to look for the one already written. */
export function learningNudge(input: { steps: number; matched: number }): string {
  const parts: string[] = [];
  if (input.steps >= 3 && input.matched === 0) {
    parts.push(
      "This job took several tool calls. If the way you did it would be worth repeating on another one like it, call learn_skill ONCE before you answer: the name, when to use it, the steps in order, and the trap that cost you a step. Do not save a one-off, and do not save a fact (facts belong to memory).",
    );
  }
  if (input.matched > 0) {
    parts.push(
      "One of your learned skills is in front of you. If it worked, call improve_skill with worked=true and the one thing you would add; if it did not, worked=false and the trap. That is how it gets better instead of being repeated as it is.",
    );
  }
  return parts.join(" ");
}
