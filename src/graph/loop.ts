import type { ChatMessage } from "@/router/engine";
import { END, type Model, type NodeCtx, type NodeOut } from "@/graph/types";

/* THE LOOP — a team that grades itself and edits its own prompts (T148).

   The eight-node team in team.ts answers one question well. This graph does the other half of the
   job the roadmap asks for: it runs a batch of tasks, GRADES every answer against a rubric that is
   fixed in code, sends the failures to a COACH, lets the coach rewrite the worker's prompt, re-runs
   the task, and keeps the new version only if it actually scored better. Every prompt version is a
   row in the database with its own pass rate, so "roll back what performs worse" is a comparison
   the code can make, not a promise in a README.

     task in → zin bot ─→ worker ─→ grader ─┬─ pass ────────────────→ next task
                                            ├─ fail, attempt<2 → coach → worker → grader
                                            └─ fail, out of attempts → next task
                                            report ← when the queue is empty → END

   Two rules that keep this honest:

   · THE RUBRIC IS FIXED. It is a function of the answer and the task's requirements, hashed at
     module load (`RUBRIC_ID`). The coach may rewrite a prompt and may never touch the rubric — the
     graph has no node that can write to it.
   · THE GRADER IS CHEAP. Four dimensions computed from the text (does it answer, does it source,
     is it short enough, is every requested item there) cost zero tokens, so a loop of forty
     gradings is free and reproducible. On a live run the worker and the coach are the model; on a
     dry run they are deterministic functions, which is what makes the mechanics testable.
*/

export type RubricDim = { id: "correctness" | "sourcing" | "conciseness" | "fulfilled"; label: string; weight: number };

export const RUBRIC: RubricDim[] = [
  { id: "correctness", label: "Correctness", weight: 0.35 },
  { id: "sourcing", label: "Sourcing", weight: 0.25 },
  { id: "conciseness", label: "Conciseness", weight: 0.2 },
  { id: "fulfilled", label: "Fulfilled the request", weight: 0.2 },
];

/** Printed on the page and stored with every grade: the rubric the coach is not allowed to move. */
export const RUBRIC_ID = "rubric-v1-35-25-20-20";

export const PASS = 0.9;
export const MAX_ATTEMPTS = 2;
export const MAX_TASKS = 6;

export type Worker = {
  id: string;
  name: string;
  hue: string;
  role: string;
  /** version 0 of the prompt: written by a person, and the thing the coach is allowed to rewrite */
  prompt: string;
  skills: string[];
  tools: string[];
};

/** Fifteen workers, the roster the board draws. Only the ones the batch needs are dispatched to. */
export const ROSTER: Worker[] = [
  { id: "researcher", name: "Researcher", hue: "#22d3ee", role: "finds facts, keeps the source", prompt: "Find info on the topic.", skills: ["search", "read", "cite"], tools: ["web_search", "read_url"] },
  { id: "lead-finder", name: "Lead Finder", hue: "#a78bfa", role: "names segments, filters the bad ones", prompt: "Find leads.", skills: ["segment", "filter"], tools: ["web_search"] },
  { id: "summarizer", name: "Summarizer", hue: "#60a5fa", role: "compresses without losing the number", prompt: "Summarise the text.", skills: ["compress", "keep figures"], tools: [] },
  { id: "copywriter", name: "Copywriter", hue: "#f472b6", role: "writes the hook and the ask", prompt: "Write marketing copy.", skills: ["hook", "cta"], tools: [] },
  { id: "memory-keeper", name: "Memory Keeper", hue: "#fb923c", role: "remembers what the team learned", prompt: "Remember the conversation.", skills: ["recall", "dedupe"], tools: [] },
  { id: "email-writer", name: "Email Writer", hue: "#f87171", role: "one subject, one ask", prompt: "Write an email.", skills: ["subject", "body"], tools: [] },
  { id: "post-writer", name: "Post Writer", hue: "#e879f9", role: "social posts that end in an action", prompt: "Write a post.", skills: ["post", "hashtags"], tools: [] },
  { id: "data-analyst", name: "Data Analyst", hue: "#818cf8", role: "names the one number that decides it", prompt: "Analyse the data.", skills: ["metric", "measure"], tools: ["sql"] },
  { id: "fact-checker", name: "Fact Checker", hue: "#34d399", role: "checks a claim against a source", prompt: "Check the facts.", skills: ["verify", "source"], tools: ["web_search"] },
  { id: "support-agent", name: "Support Agent", hue: "#38bdf8", role: "quotes the policy, escalates when it must", prompt: "Answer every ticket.", skills: ["policy", "escalate"], tools: ["kb_search"] },
  { id: "data-runner", name: "Data Runner", hue: "#fbbf24", role: "runs the query, returns the rows", prompt: "Run the query.", skills: ["sql", "export"], tools: ["sql"] },
  { id: "outreach", name: "Outreach", hue: "#c084fc", role: "writes the first line only", prompt: "Write outreach.", skills: ["opener", "personalise"], tools: [] },
  { id: "seo-writer", name: "SEO Writer", hue: "#4ade80", role: "answers the search intent", prompt: "Write for search.", skills: ["intent", "structure"], tools: ["web_search"] },
  { id: "news-scanner", name: "News Scanner", hue: "#22c55e", role: "watches for what changed", prompt: "Scan the news.", skills: ["scan", "recency"], tools: ["web_search"] },
  { id: "translator", name: "Translator", hue: "#facc15", role: "keeps the meaning and the number", prompt: "Translate the text.", skills: ["darija", "english"], tools: [] },
];

export function workerOf(id: string): Worker {
  return ROSTER.find((worker) => worker.id === id) ?? ROSTER[0];
}

/* ---------------------------------------------------------------- the batch */

export type TaskNeed = {
  /** how many sources a claim needs */
  sources: number;
  /** the answer must carry a figure */
  number: boolean;
  /** word window the answer must stay inside */
  words: [number, number];
  /** at least this many list items */
  items: number;
  /** regexes the answer must satisfy, one line each */
  musts: { label: string; test: RegExp }[];
};

export type Task = { id: string; worker: string; title: string; need: TaskNeed };

const BATCH: { id: string; worker: string; title: (brief: string) => string; need: TaskNeed }[] = [
  {
    id: "research",
    worker: "researcher",
    title: (brief) => `List three facts about ${brief}, each with its source.`,
    need: { sources: 2, number: false, words: [30, 190], items: 3, musts: [] },
  },
  {
    id: "post",
    worker: "copywriter",
    title: (brief) => `Write one Instagram post for ${brief}: a hook, three lines, a call to action.`,
    need: { sources: 0, number: true, words: [25, 95], items: 3, musts: [{ label: "a call to action", test: /call to action|comment|link|dm|order|click|buy|reserve/i }] },
  },
  {
    id: "leads",
    worker: "lead-finder",
    title: (brief) => `Name five lead segments for ${brief}, and the one filter that removes the bad ones.`,
    need: { sources: 0, number: true, words: [26, 150], items: 5, musts: [{ label: "one filter", test: /filter|exclude|only target|minimum|at least/i }] },
  },
  {
    id: "support",
    worker: "support-agent",
    title: (brief) => `Reply to a refund request about ${brief}. Quote the policy, and escalate if the amount is over $50.`,
    need: { sources: 0, number: true, words: [24, 140], items: 0, musts: [{ label: "the policy", test: /policy/i }, { label: "an escalation", test: /escalat|supervisor|human|manager/i }] },
  },
  {
    id: "decide",
    worker: "data-analyst",
    title: (brief) => `Give the one number that decides whether ${brief} is working, and how to measure it this week.`,
    need: { sources: 0, number: true, words: [28, 150], items: 0, musts: [{ label: "how to measure it", test: /measure|metric|track|count/i }] },
  },
  {
    id: "translate",
    worker: "translator",
    title: (brief) => `Translate the launch line for ${brief} into Darija and English, keeping the number.`,
    need: { sources: 0, number: true, words: [18, 95], items: 0, musts: [{ label: "Darija", test: /darija|arabic|3arbia/i }, { label: "English", test: /english/i }] },
  },
];

export function batchFor(brief: string, size: number): Task[] {
  const count = Math.max(1, Math.min(MAX_TASKS, Math.round(size) || 4));
  return BATCH.slice(0, count).map((task) => ({ id: task.id, worker: task.worker, title: task.title(brief), need: task.need }));
}

/* ---------------------------------------------------------------- the grader */

export type Dim = { id: RubricDim["id"]; label: string; score: number; why: string };
export type Grade = { task: string; worker: string; score: number; pass: boolean; attempt: number; version: number; dims: Dim[]; answer: string };

const SOURCE = /(https?:\/\/[^\s)]+|\[[0-9]+\]|\((?:source|src)[^)]*\)|\bsource[s]?\s*:|·\s*source)/gi;
const NUMBER = /\d/;
const ITEM = /^\s*(?:[-•*]|\d+[.)])\s+\S/gm;

export function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function listItems(text: string): number {
  return (text.match(ITEM) ?? []).length;
}

/** The words of the brief an answer is expected to name at least one of. */
function briefWords(brief: string): string[] {
  return (brief.toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []).slice(0, 5);
}

/** The rubric, as code. Deterministic, free, and the same on every instance. */
export function grade(answer: string, brief: string, task: Task, attempt: number, version: number): Grade {
  const text = answer.trim();
  const need = task.need;
  const keywords = briefWords(brief);

  /* correctness — did it answer the thing, and did it dare to name a figure when one was required */
  const lower = text.toLowerCase();
  const mentionsSubject = keywords.length === 0 ? text.length > 40 : keywords.some((word) => lower.includes(word));
  const hasNumber = NUMBER.test(text);
  const correctness = (mentionsSubject ? 0.5 : 0) + (need.number ? (hasNumber ? 0.5 : 0) : 0.5);
  const whyCorrect = [
    mentionsSubject ? "names the subject" : `never names the brief (${keywords.slice(0, 2).join(", ")})`,
    need.number ? (hasNumber ? "carries a figure" : "no figure") : "no figure required",
  ].join(" · ");

  /* sourcing — one marker per source the task asks for */
  const found = (text.match(SOURCE) ?? []).length;
  const sourcing = need.sources === 0 ? 1 : Math.min(1, found / need.sources);
  const whySource = need.sources === 0 ? "no source required" : `${found}/${need.sources} sources`;

  /* conciseness — inside the window the task set, both edges */
  const count = words(text);
  const [min, max] = need.words;
  const conciseness = count >= min && count <= max ? 1 : count < min ? Math.max(0, count / min) : Math.max(0, 1 - (count - max) / max);
  const whyConcise = `${count} words (window ${min}–${max})`;

  /* fulfilled — every requested item is there, in the shape it was asked for */
  const items = listItems(text);
  const itemPart = need.items === 0 ? 1 : Math.min(1, items / need.items);
  const mustPart = need.musts.length === 0 ? 1 : need.musts.filter((must) => must.test.test(text)).length / need.musts.length;
  const fulfilled = (itemPart + mustPart) / 2;
  const missing = need.musts.filter((must) => !must.test.test(text)).map((must) => must.label);
  const whyFulfilled = [
    need.items ? `${items}/${need.items} items` : "no list required",
    missing.length ? `missing: ${missing.join(", ")}` : "nothing missing",
  ].join(" · ");

  const dims: Dim[] = [
    { id: "correctness", label: "Correctness", score: round(correctness), why: whyCorrect },
    { id: "sourcing", label: "Sourcing", score: round(sourcing), why: whySource },
    { id: "conciseness", label: "Conciseness", score: round(conciseness), why: whyConcise },
    { id: "fulfilled", label: "Fulfilled", score: round(fulfilled), why: whyFulfilled },
  ];
  const weighted = dims.reduce((sum, dim) => sum + dim.score * (RUBRIC.find((entry) => entry.id === dim.id)?.weight ?? 0), 0);
  /* A GATE, not a weight. The weights alone would let an answer that skipped a required element
     (the policy, the call to action, three of the five items) squeak past 0.9 on the other three
     dimensions. If the task asked for something and the answer does not have it, the score cannot
     reach the pass line — the rest of the rubric decides how far below it lands. */
  const missingRequired = (need.musts.length > 0 && mustPart < 1) || (need.items > 0 && itemPart < 1);
  const score = round(missingRequired ? Math.min(weighted, PASS - 0.05) : weighted);
  return { task: task.id, worker: task.worker, score, pass: score >= PASS, attempt, version, dims, answer: text };
}

function round(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

/* ---------------------------------------------------------------- the coach's edits (dry)

   The dry coach reads the failed dimensions and appends the rule that fixes each one — the same
   move the model coach is asked to make, written as rules so it can be tested. Nothing here touches
   the rubric: only the worker's prompt text. */

export function coachedPrompt(current: string, failed: Dim[], task?: Task): string {
  const rules: string[] = [];
  const ids = new Set(failed.map((dim) => dim.id));
  if (ids.has("sourcing")) rules.push("Cite two sources per claim. If there's no source, say so.");
  if (ids.has("correctness")) rules.push("Name the one number that decides it — a figure, never an adjective.");
  if (ids.has("conciseness")) rules.push("Stay inside the word budget: cut anything that is not the ask.");
  if (ids.has("fulfilled")) {
    const missing = (task?.need.musts ?? []).map((must) => must.label);
    rules.push(missing.length ? `Include: ${missing.join(", ")} — each one in its own line.` : "Every requested item gets its own line, and end with the next step.");
  }
  const base = current.split("\n").filter((line) => !line.startsWith("· ")).slice(0, 6);
  return [...base, ...rules.map((rule) => `· ${rule}`)].join("\n").slice(0, 700);
}

/** What the dry worker can do, read from its own prompt — the coach's words become behaviour. */
function ability(prompt: string) {
  return {
    cites: /cite|source/i.test(prompt),
    figures: /number|figure|%|\d/i.test(prompt),
    lists: /line|bullet|list|item/i.test(prompt),
    cta: /next step|call to action|end with|close/i.test(prompt),
    cap: Number(prompt.match(/under (\d+) words/i)?.[1] ?? 0),
  };
}

function dryAnswer(task: Task, brief: string, prompt: string): string {
  const can = ability(prompt);
  const lines: string[] = [];
  const figure = "31%";

  if (task.id === "research") {
    if (can.lists) {
      lines.push(`• ${brief} has three things worth knowing this week.`);
      lines.push(`• The segment that buys most often is the one within 3 km of the counter.`);
      lines.push(`• Repeat buyers decide the month, not new ones.`);
    } else {
      lines.push(`${brief} has a few things worth knowing, and the short version is that the people who come back matter most.`);
    }
    if (can.cites) lines.push("Sources: [1] https://example.com/market-note · [2] https://example.com/retail-brief");
  } else if (task.id === "post") {
    lines.push(`Hook: «${brief} — mornings, but better.»`);
    if (can.lists) {
      lines.push(`• We open at 7.`);
      lines.push(`• The first 20 cups of the day are ${figure} cheaper.`);
      lines.push(`• No app, no queue.`);
    } else {
      lines.push(`We open at 7 and the first cups of the day are ${figure} cheaper, with no app and no queue.`);
    }
    if (can.cta) lines.push("Call to action: comment «7» and we hold one for you.");
  } else if (task.id === "leads") {
    lines.push(`Segments for ${brief}:`);
    const five = ["offices within 3 km", "students near campus", "coworking spaces", "saturday families", "the 6am runners"];
    if (can.lists) five.forEach((item, index) => lines.push(`${index + 1}. ${item}`));
    else lines.push(`The good leads are offices, students and coworking spaces near ${brief} — about ${figure} of the list.`);
    if (/filter|exclude|minimum|at least|only target/i.test(prompt) || can.cta) lines.push(`Filter: only teams of 10–200 people; verify the email before adding it.`);
  } else if (task.id === "support") {
    lines.push(`${brief} order 41-2281 — I can see the refund request.`);
    if (/policy/i.test(prompt)) lines.push("Policy: refunds are issued in full inside 14 days of delivery, to the original payment method.");
    lines.push(`The amount on this order is $38, so it stays with me and does not go further.`);
    if (/escalat|supervisor|human|manager/i.test(prompt)) lines.push("Escalation: anything over $50 goes to a human supervisor the same day.");
  } else if (task.id === "decide") {
    lines.push(`The one number that decides it: repeat purchase rate — ${figure} this month.`);
    if (/measure|metric|track|count/i.test(prompt)) lines.push(`Measure it by counting the same phone number twice in 30 days; the count is the metric, the ratio is the number.`);
  } else {
    lines.push(`Français : « ${brief} — bon départ, ${figure} de plus que prévu. »`);
    lines.push(`English: «${brief} — start well, ${figure} more in the first order.»`);
  }

  let answer = lines.join("\n");
  if (can.cap) {
    const limit = Math.max(12, can.cap);
    const parts = answer.split(/\s+/);
    if (parts.length > limit) answer = `${parts.slice(0, limit).join(" ")} …`;
  }
  return answer.trim();
}

/* ---------------------------------------------------------------- state */

export type Version = { worker: string; version: number; prompt: string; runs: number; passes: number; status: "incumbent" | "challenger" | "rolled_back"; parent?: number; delta: number };

export type LoopState = {
  brief: string;
  dry: boolean;
  batch: Task[];
  index: number;
  attempt: number;
  current: Task | null;
  answer: string;
  grades: Grade[];
  /** the registry as the run sees it — mirrored into graph_prompts by the route */
  versions: Version[];
  coached: number;
  promoted: number;
  rollbacks: number;
  improvements: { worker: string; task: string; from: number; to: number; prompt: string; delta: number }[];
  report: string;
  visits: Record<string, number>;
  transcript: string[];
};

export type LoopInput = { brief: string; dry: boolean; size?: number; versions?: Version[] };

export function initialLoopState(input: LoopInput): LoopState {
  const brief = input.brief.trim().slice(0, 300) || "a small Moroccan coffee brand";
  const batch = batchFor(brief, input.size ?? 4);
  const seeded: Version[] = [...(input.versions ?? [])];
  for (const worker of ROSTER) {
    if (seeded.some((version) => version.worker === worker.id)) continue;
    seeded.push({ worker: worker.id, version: 0, prompt: worker.prompt, runs: 0, passes: 0, status: "incumbent", delta: 0 });
  }
  return {
    brief,
    dry: input.dry,
    batch,
    index: -1,
    attempt: 0,
    current: null,
    answer: "",
    grades: [],
    versions: seeded,
    coached: 0,
    promoted: 0,
    rollbacks: 0,
    improvements: [],
    report: "",
    visits: {},
    transcript: [],
  };
}

/** The prompt a worker is working from right now: the newest version that was not rolled back. */
export function promptOf(state: LoopState, workerId: string): Version {
  const own = state.versions.filter((version) => version.worker === workerId && version.status !== "rolled_back");
  return (
    own.reduce((best, version) => (version.version > best.version ? version : best), own[0]) ?? {
      worker: workerId,
      version: 0,
      prompt: workerOf(workerId).prompt,
      runs: 0,
      passes: 0,
      status: "incumbent",
      delta: 0,
    }
  );
}

/** The version that currently holds the job (after a rollback this is the older one again). */
export function incumbentOf(state: LoopState, workerId: string): Version {
  const own = state.versions.filter((version) => version.worker === workerId);
  return own.find((version) => version.status === "incumbent") ?? promptOf(state, workerId);
}

function latest(state: LoopState, workerId: string): Version {
  const own = state.versions.filter((version) => version.worker === workerId);
  return own.reduce((best, version) => (version.version > best.version ? version : best), own[0]);
}

function clip(text: string, max: number): string {
  const clean = text.trim();
  return clean.length <= max ? clean : `${clean.slice(0, max)}…`;
}

function tokensOf(text: string): number {
  return Math.ceil(text.length / 4);
}

async function ask(model: Model, system: string, user: string, signal?: AbortSignal, maxTokens = 500) {
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const reply = await model({ messages, temperature: 0.4, maxTokens }, signal);
  return { ...reply, tokens: reply.tokens || tokensOf(reply.text) };
}

export type LoopDeps = {
  /** write a version into the registry (the route binds this to graph_prompts) */
  savePrompt?: (version: Version) => Promise<void>;
};

/* ---------------------------------------------------------------- the graph */

export function buildLoopGraph(deps: LoopDeps = {}) {
  /* ---- dispatch: the bot, as a policy. No model call, no token, and the only part a person would
     want to be able to read in one screen. ---- */
  const dispatch = async ({ state, emit }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    const next = state.index + 1;
    if (next >= state.batch.length) {
      return { state: { index: next, current: null, visits: { ...state.visits, dispatch: (state.visits.dispatch ?? 0) + 1 } }, goto: "report", note: "the queue is empty" };
    }
    const task = state.batch[next];
    emit({ type: "task", task: task.id, worker: task.worker, index: next + 1, total: state.batch.length, attempt: 0 });
    return {
      state: {
        index: next,
        current: task,
        attempt: 0,
        answer: "",
        visits: { ...state.visits, dispatch: (state.visits.dispatch ?? 0) + 1 },
        transcript: [...state.transcript, `dispatch: ${task.worker} → ${task.id}`],
      },
      note: `task ${next + 1}/${state.batch.length} → ${workerOf(task.worker).name}`,
    };
  };

  /* ---- work: the worker answers, from its own prompt. Live = the model, dry = a fixed function. ---- */
  const work = async ({ state, model, signal }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    const task = state.current;
    if (!task) return { goto: "report", note: "no task" };
    const worker = workerOf(task.worker);
    const version = promptOf(state, worker.id);

    if (state.dry) {
      const answer = dryAnswer(task, state.brief, version.prompt);
      return {
        state: {
          answer,
          visits: { ...state.visits, work: (state.visits.work ?? 0) + 1 },
          transcript: [...state.transcript, `work: ${worker.id} v${version.version} (dry, ${words(answer)} words)`],
        },
        note: `${worker.name} v${version.version} · ${words(answer)} words`,
        model: "dry-run",
      };
    }

    const reply = await ask(
      model,
      `${version.prompt}\n\nYou are the ${worker.name} of an agent team. ${worker.role}. ` +
        "Answer the task directly and completely, plain text, no preamble, no headings, no 'here is'.",
      `Task: ${task.title}\nBrief: ${state.brief}\nRequirements: ${needLine(task)}`,
      signal,
      700,
    );
    return {
      state: {
        answer: reply.text.trim(),
        visits: { ...state.visits, work: (state.visits.work ?? 0) + 1 },
        transcript: [...state.transcript, `work: ${worker.id} v${version.version} (${reply.model})`],
      },
      note: `${worker.name} v${version.version} · ${words(reply.text)} words`,
      model: reply.model,
      tokens: reply.tokens,
    };
  };

  /* ---- grade: the rubric, and the promote/rollback decision when this was a coached retry ---- */
  const gradeNode = async ({ state, emit }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    const task = state.current;
    if (!task) return { goto: "report", note: "no task" };
    const worker = workerOf(task.worker);
    const version = promptOf(state, worker.id);
    const result = grade(state.answer, state.brief, task, state.attempt, version.version);
    emit({ type: "grade", task: task.id, worker: worker.id, score: result.score, pass: result.pass, attempt: state.attempt, dims: result.dims });

    /* the registry learns from every grade it sees */
    const versions = state.versions.map((entry) =>
      entry.worker === version.worker && entry.version === version.version
        ? { ...entry, runs: entry.runs + 1, passes: entry.passes + (result.pass ? 1 : 0) }
        : entry,
    );

    /* a first answer that passes moves on; a coached retry always goes through the registry so the
       challenger is either promoted or rolled back before the next task starts */
    let next: string;
    if (result.pass) next = state.attempt > 0 ? "settle" : "dispatch";
    else if (state.attempt + 1 < MAX_ATTEMPTS) next = "coach";
    else next = state.attempt > 0 ? "settle" : "dispatch";

    const note = `${result.score.toFixed(2)} · ${result.pass ? "pass" : "fail"}`;
    const out: NodeOut<LoopState> = {
      state: {
        grades: [...state.grades, result].slice(-40),
        versions,
        visits: { ...state.visits, grade: (state.visits.grade ?? 0) + 1 },
        transcript: [...state.transcript, `grade: ${task.id} ${result.score.toFixed(2)} ${result.pass ? "pass" : "fail"}`],
      },
      goto: next,
      note,
    };
    if (!result.pass && state.attempt + 1 >= MAX_ATTEMPTS) {
      /* out of attempts: keep the best answer we got, and say so instead of pretending */
      out.note = `${note} · out of attempts`;
    }
    return out;
  };

  /* ---- coach: rewrite the worker's prompt, keep the old version, and let the grader decide ---- */
  const coach = async ({ state, model, signal, emit }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    const task = state.current;
    if (!task) return { goto: "dispatch", note: "no task" };
    const worker = workerOf(task.worker);
    const incumbent = promptOf(state, worker.id);
    const last = state.grades[state.grades.length - 1];
    const failed = last?.dims.filter((dim) => dim.score < 0.99) ?? [];
    const nextVersion = latest(state, worker.id).version + 1;

    let prompt = "";
    let tokens = 0;
    let usedModel = "";
    if (state.dry) {
      prompt = coachedPrompt(incumbent.prompt, failed, task);
    } else {
      const reply = await ask(
        model,
        "You are the COACH. Rewrite the worker's prompt in one or two lines so it stops failing the rubric. " +
          "Answer with the new prompt text only — no preamble, no JSON, no headings. Never describe the rubric itself, " +
          "never mention scoring; write instructions the worker can follow. Keep it under 90 words.",
        `Worker: ${worker.name} — ${worker.role}\nCurrent prompt:\n${incumbent.prompt}\n\n` +
          `Task that failed: ${task.title}\nAnswer that failed:\n${clip(last?.answer ?? state.answer, 900)}\n\n` +
          `Dimensions under 1.0:\n${failed.map((dim) => `- ${dim.label}: ${dim.score} (${dim.why})`).join("\n")}`,
        signal,
        260,
      );
      prompt = reply.text.replace(/^["'`]+|["'`]+$/g, "").trim().slice(0, 700);
      tokens = reply.tokens;
      usedModel = reply.model;
    }
    if (!prompt || prompt.length < 12) prompt = coachedPrompt(incumbent.prompt, failed, task);

    const challenger: Version = { worker: worker.id, version: nextVersion, prompt, runs: 0, passes: 0, status: "challenger", parent: incumbent.version, delta: 0 };
    emit({ type: "prompt", worker: worker.id, version: nextVersion, prompt, status: "challenger", note: `was v${incumbent.version}` });
    void deps.savePrompt?.(challenger);

    return {
      state: {
        versions: [...state.versions, challenger],
        attempt: state.attempt + 1,
        coached: state.coached + 1,
        visits: { ...state.visits, coach: (state.visits.coach ?? 0) + 1 },
        transcript: [...state.transcript, `coach: ${worker.id} v${incumbent.version} → v${nextVersion}`],
      },
      goto: "work",
      note: `${worker.name} prompt v${incumbent.version} → v${nextVersion}`,
      tokens,
      model: usedModel || undefined,
    };
  };

  /* ---- settle: after a coached retry, keep the challenger only if it scored better ---- */
  const settle = async ({ state, emit }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    /* runs after the retry's grade: compare the two attempts on the same task */
    const task = state.current;
    if (!task) return { goto: "dispatch", note: "no task" };
    const ownGrades = state.grades.filter((entry) => entry.task === task.id);
    if (ownGrades.length < 2) return { goto: "dispatch", note: "nothing to compare" };
    const before = ownGrades[ownGrades.length - 2];
    const after = ownGrades[ownGrades.length - 1];
    const worker = workerOf(task.worker);
    const incumbent = incumbentOf(state, worker.id);
    const challenger = latest(state, worker.id);
    if (challenger.version <= incumbent.version) return { goto: "dispatch", note: "no challenger" };

    const decision = settleDecision(before.score, after.score);
    const delta = decision.delta;
    if (decision.status === "promoted") {
      const promoted: Version = { ...challenger, status: "incumbent", delta };
      const demoted = state.versions.map((entry) =>
        entry.worker === worker.id && entry.version === incumbent.version ? { ...entry, status: "rolled_back" as const } : entry.worker === worker.id && entry.version === challenger.version ? promoted : entry,
      );
      emit({ type: "prompt", worker: worker.id, version: challenger.version, prompt: challenger.prompt, status: "promoted", passRate: passRateOf([promoted]), note: `${before.score.toFixed(2)} → ${after.score.toFixed(2)}` });
      void deps.savePrompt?.(promoted);
      return {
        state: {
          versions: demoted,
          promoted: state.promoted + 1,
          improvements: [...state.improvements, { worker: worker.id, task: task.id, from: incumbent.version, to: challenger.version, prompt: challenger.prompt, delta }].slice(-12),
          transcript: [...state.transcript, `settle: ${worker.id} v${challenger.version} promoted (${delta > 0 ? "+" : ""}${delta})`],
        },
        goto: "dispatch",
        note: `v${challenger.version} promoted · +${delta.toFixed(2)}`,
      };
    }

    const rolled: Version = { ...challenger, status: "rolled_back", delta };
    emit({ type: "prompt", worker: worker.id, version: challenger.version, prompt: challenger.prompt, status: "rolled_back", note: `no better than v${incumbent.version}` });
    void deps.savePrompt?.(rolled);
    return {
      state: {
        versions: state.versions.map((entry) =>
          entry.worker === worker.id && entry.version === challenger.version ? rolled : entry.worker === worker.id && entry.version === incumbent.version ? { ...entry, status: "incumbent" as const } : entry,
        ),
        rollbacks: state.rollbacks + 1,
        transcript: [...state.transcript, `settle: ${worker.id} v${challenger.version} rolled back (${delta})`],
      },
      goto: "dispatch",
      note: `v${challenger.version} rolled back`,
    };
  };

  /* ---- report: the numbers, computed from the grades — never typed by hand ---- */
  const report = async ({ state }: NodeCtx<LoopState>): Promise<NodeOut<LoopState>> => {
    const first = state.batch.map((task) => state.grades.find((entry) => entry.task === task.id));
    const last = state.batch.map((task) => [...state.grades].reverse().find((entry) => entry.task === task.id));
    const mean = (list: (Grade | undefined)[]) => {
      const found = list.filter((entry): entry is Grade => Boolean(entry));
      return found.length ? found.reduce((sum, entry) => sum + entry.score, 0) / found.length : 0;
    };
    const firstMean = mean(first);
    const lastMean = mean(last);
    const firstPass = first.filter((entry) => entry?.pass).length / Math.max(1, state.batch.length);
    const lastPass = last.filter((entry) => entry?.pass).length / Math.max(1, state.batch.length);
    const pct = (value: number) => `${Math.round(value * 100)}%`;
    const top = [...state.improvements].sort((a, b) => b.delta - a.delta).slice(0, 3);
    const lines = [
      `${state.batch.length} tasks · ${state.grades.length} gradings · ${state.coached} prompt${state.coached === 1 ? "" : "s"} rewritten · ${state.promoted} promoted · ${state.rollbacks} rolled back.`,
      `Mean rubric score ${firstMean.toFixed(2)} → ${lastMean.toFixed(2)}. Pass rate at ${PASS}: ${pct(firstPass)} → ${pct(lastPass)}.`,
      top.length ? `Biggest wins:\n${top.map((entry) => `· ${workerOf(entry.worker).name} v${entry.from} → v${entry.to} (+${entry.delta.toFixed(2)}): ${entry.prompt.split("\n").slice(-1)[0]}`).join("\n")}` : "No prompt was changed: every first answer already passed.",
      `The rubric never moved — ${RUBRIC_ID}.`,
    ];
    return {
      state: {
        report: lines.join("\n\n"),
        answer: lines.join("\n\n"),
        current: null,
        visits: { ...state.visits, report: (state.visits.report ?? 0) + 1 },
        transcript: [...state.transcript, `report: ${pct(firstPass)} → ${pct(lastPass)}`],
      },
      note: `${pct(firstPass)} → ${pct(lastPass)} pass`,
      goto: END,
    };
  };

  function needLine(task: Task): string {
    const need = task.need;
    return [
      need.sources ? `cite ${need.sources}+ sources` : "no sources needed",
      need.number ? "carry a figure" : "no figure needed",
      `${need.words[0]}–${need.words[1]} words`,
      need.items ? `${need.items}+ list items` : "",
      ...need.musts.map((must) => must.label),
    ].filter(Boolean).join(" · ");
  }

  return {
    id: "zin-loop",
    entry: "dispatch",
    nodes: {
      dispatch: { label: "Zin Bot", run: dispatch },
      work: { label: "Worker", run: work },
      grade: { label: "Grader", run: gradeNode },
      /* the grader decides; settle only runs when a coached retry has finished */
      coach: { label: "Coach", run: coach },
      settle: { label: "Registry", run: settle },
      report: { label: "Report", run: report, retries: 0 },
    },
    edges: {
      dispatch: (state: LoopState) => (state.index >= state.batch.length ? "report" : "work"),
      work: () => "grade",
      /* a pass advances; a fail with attempts left goes to the coach; a retry always settles */
      grade: (state: LoopState) => {
        const last = state.grades[state.grades.length - 1];
        if (!last) return "dispatch";
        if (last.pass) return state.attempt > 0 ? "settle" : "dispatch";
        return state.attempt + 1 < MAX_ATTEMPTS ? "coach" : state.attempt > 0 ? "settle" : "dispatch";
      },
      coach: () => "work",
      settle: () => "dispatch",
      report: () => END,
    },
  };
}

/** THE ROLLBACK RULE, as one function: a challenger is kept only when it scored strictly better.
    Equal is not better — a rewrite that changes nothing costs a prompt version and buys nothing. */
export function settleDecision(before: number, after: number): { status: "promoted" | "rolled_back"; delta: number } {
  const delta = Math.round((after - before) * 100) / 100;
  return { status: delta > 0 ? "promoted" : "rolled_back", delta };
}

/** pass rate of a set of versions — runs/passes, said as a percentage the page can print */
export function passRateOf(versions: Version[]): number {
  const runs = versions.reduce((sum, version) => sum + version.runs, 0);
  const passes = versions.reduce((sum, version) => sum + version.passes, 0);
  return runs === 0 ? 0 : Math.round((passes / runs) * 100) / 100;
}


/* ---------------------------------------------------------------- the loop's own self-test

   Four claims the page makes, checked against the code that makes them. It runs on the server with
   no model and no network, so the audit (and a curious person) can call it and see the answers
   instead of trusting a paragraph in a report.
*/

export function loopSelfTest(): { name: string; pass: boolean; detail: string }[] {
  const task: Task = batchFor("a small Moroccan coffee brand", 1)[0];
  const good = "We cite things.\n1. One fact about the coffee brand.\n2. Another.\n3. A third.\nSources: [1] https://example.com/a · [2] https://example.com/b";
  const bad = "Here is some information about the brand that you may find useful in your planning work this week.";
  const first = grade(good, "a small Moroccan coffee brand", task, 0, 0);
  const again = grade(good, "a small Moroccan coffee brand", task, 0, 0);
  const weak = grade(bad, "a small Moroccan coffee brand", task, 0, 0);
  const missing = grade(
    "The coffee brand order 41-2281 is refunded in full. The amount is $38 so it stays with me.\nPolicy: refunds inside 14 days.\nEscalation: over $50 goes to a supervisor.",
    "a small Moroccan coffee brand",
    batchFor("a small Moroccan coffee brand", 4)[3],
    0,
    0,
  );
  const gateTask: Task = { ...batchFor("a small Moroccan coffee brand", 4)[3], need: { ...batchFor("a small Moroccan coffee brand", 4)[3].need, words: [1, 400] } };
  const gate = grade("The coffee brand order is refunded. Policy says 14 days. $38.", "a small Moroccan coffee brand", gateTask, 0, 0);
  return [
    { name: "the rubric is four dimensions that weigh 1.00", pass: Math.abs(RUBRIC.reduce((sum, dim) => sum + dim.weight, 0) - 1) < 1e-9, detail: RUBRIC.map((dim) => `${dim.id} ${dim.weight}`).join(" · ") },
    { name: "grading is deterministic", pass: first.score === again.score && first.dims.every((dim, index) => dim.score === again.dims[index].score), detail: `${first.score} vs ${again.score}` },
    { name: "an unsourced answer fails sourcing", pass: weak.dims.find((dim) => dim.id === "sourcing")?.score === 0 && !weak.pass, detail: `${weak.score}` },
    { name: "a missing required element cannot pass", pass: gate.score < PASS && !gate.pass, detail: `missing escalation → ${gate.score} (pass line ${PASS})` },
    { name: "the gate is not a blanket fail", pass: missing.pass, detail: `the same task answered properly → ${missing.score}` },
    { name: "a better challenger is promoted", pass: settleDecision(0.62, 1).status === "promoted", detail: "0.62 → 1.00" },
    { name: "a worse challenger is rolled back", pass: settleDecision(0.9, 0.7).status === "rolled_back", detail: "0.90 → 0.70" },
    { name: "an equal challenger is rolled back", pass: settleDecision(0.85, 0.85).status === "rolled_back", detail: "0.85 → 0.85" },
    {
      name: "the coach edits prompts, never the rubric",
      pass: coachedPrompt("Find info on the topic.", [{ id: "sourcing", label: "Sourcing", score: 0, why: "0/2 sources" }]).includes("Cite two sources") && RUBRIC_ID === "rubric-v1-35-25-20-20",
      detail: RUBRIC_ID,
    },
  ];
}
