/* A goal in, a real path out.

   Nothing here is generated: every step is an existing page of an existing free
   curriculum, matched to the words of the goal and ordered the way people
   actually learn (see the map → read the field → build → think at scale →
   apply → prove it). The matching is shown, so a wrong step is visible instead
   of mysterious, and when no source answers a word the plan says so. */

import { library, SOURCES, type Item, type SourceId } from "./sources";

export type Level = "beginner" | "intermediate" | "advanced";

export const LEVELS: { id: Level; label: string }[] = [
  { id: "beginner", label: "Starting out" },
  { id: "intermediate", label: "I know some of it" },
  { id: "advanced", label: "Sharpening what I have" },
];

export type Step = {
  title: string;
  url: string;
  source: SourceId | "site";
  sourceLabel: string;
  note?: string;
  hours: number;
  /** the words of the goal that pulled this step in */
  hits: string[];
};

export type Stage = { id: string; title: string; why: string; hours: number; steps: Step[]; foundation?: boolean };

export type LearnPath = {
  goal: string;
  level: Level;
  minutesPerDay: number;
  stages: Stage[];
  totalHours: number;
  days: number;
  weeks: number;
  /** the path cut into weeks of the learner's own time */
  schedule: { week: number; hours: number; steps: { title: string; url: string; stage: string }[] }[];
  keywords: string[];
  /** words from the goal that no source knew */
  unknown: string[];
  sources: { id: SourceId; label: string; ok: boolean; used: number; home: string }[];
  note?: string;
  took: number;
};

const STOP = new Set(
  `i want to be a an the my me how do does learn learning become and or of for with in on from as is it
   this that by at get good better into start begin new like path roadmap need help please can you your
   basics basic skilled expert job work career as well also more most some any its them he she we they
   bghit bghiti nwli nwlli n9der nqder kifach kifash chno chnou 3la dyal dial fi mn men ta hna bach li liya
   lina ana nta howa hiya chi wa7ed 7it 3lach wakha mzyan bezzaf 3ndi 3andek had hadi hada kayn kyna
   je veux etre un une des le la les pour apprendre comment devenir moi mon ma apprendre`
    .split(/\s+/)
    .filter(Boolean),
);

/* True, but too common to pull a step in on their own: "ArcGIS Developer" is not a
   backend course. A weak word can support a step, never justify it. */
const WEAK = new Set(
  `developer development engineer engineering programming program coding code software computer science tech
   technology tutorial tutorials list lists resources resource awesome learn guide guides book books course
   courses blog article articles project projects example examples site website webapp framework
   build building own your make makes using use used from`
    .split(/\s+/)
    .filter(Boolean),
);

/* Words that stand for a whole family of topics. Saying "backend" should reach the
   database, cache and queue material too — that is what the field means. */
const FAMILIES: Record<string, string[]> = {
  backend: ["api", "server", "database", "sql", "cache", "queue", "microservices", "rest", "http", "node", "python", "java", "go"],
  frontend: ["react", "javascript", "typescript", "css", "html", "browser", "ui", "vue", "svelte", "angular"],
  fullstack: ["frontend", "backend", "api", "database", "react", "node", "deploy"],
  web: ["html", "css", "javascript", "http", "browser", "api", "frontend", "backend"],
  devops: ["docker", "kubernetes", "ci", "cd", "cloud", "aws", "linux", "terraform", "observability", "sre", "deploy"],
  cloud: ["aws", "gcp", "azure", "kubernetes", "serverless", "terraform", "docker", "deploy"],
  ai: ["machine", "learning", "llm", "model", "neural", "transformer", "rag", "embeddings", "evals", "prompt", "fine-tuning", "openai", "agents"],
  ml: ["machine", "learning", "model", "neural", "dataset", "training", "python", "pytorch", "tensorflow", "statistics"],
  llm: ["llm", "model", "rag", "embeddings", "evals", "prompt", "agent", "openai", "cookbook", "fine-tuning"],
  data: ["database", "sql", "analytics", "pipeline", "spark", "warehouse", "etl", "pandas", "statistics"],
  database: ["sql", "postgres", "mysql", "nosql", "index", "query", "storage", "key-value"],
  systems: ["system", "design", "scalability", "distributed", "latency", "availability", "load", "balancer", "cache"],
  interview: ["system", "design", "algorithm", "questions", "prep", "leetcode", "behavioural"],
  security: ["security", "appsec", "owasp", "crypto", "pentest", "auth", "tls", "vulnerability"],
  mobile: ["android", "ios", "flutter", "react-native", "swift", "kotlin"],
  game: ["game", "unity", "unreal", "graphics", "opengl", "physics", "renderer", "engine"],
  embedded: ["c", "firmware", "arduino", "rtos", "microcontroller", "electronics"],
  python: ["python", "django", "flask", "pandas", "numpy", "script", "automation"],
  javascript: ["javascript", "typescript", "node", "react", "npm", "browser"],
  rust: ["rust", "cargo", "systems", "memory", "ownership"],
  go: ["go", "golang", "concurrency", "goroutine", "server"],
  blockchain: ["blockchain", "crypto", "bitcoin", "ethereum", "smart", "contract", "solidity"],
  linux: ["linux", "shell", "bash", "terminal", "kernel", "cli", "command-line"],
  compiler: ["compiler", "parser", "language", "interpreter", "lexer", "regex"],
  search: ["search", "index", "engine", "crawler", "ranking", "elasticsearch"],
  testing: ["testing", "test", "unit", "integration", "e2e", "playwright", "cypress"],
  architecture: ["architecture", "design", "patterns", "microservices", "monolith", "system"],
};

function keywords(goal: string): string[] {
  const raw = goal
    .toLowerCase()
    .replace(/[^a-z0-9+#. -]+/g, " ")
    .split(/[\s,;]+/)
    .map((word) => word.replace(/^[-.]+|[-.]+$/g, ""))
    .filter((word) => word.length > 1 && !STOP.has(word));
  const out = new Set<string>();
  for (const word of raw) {
    out.add(word);
    for (const extra of FAMILIES[word] ?? []) out.add(extra);
    if (word.endsWith("s") && word.length > 4) out.add(word.slice(0, -1));
  }
  return [...out].slice(0, 40);
}

/** How strongly an item answers the goal, plus the words that did it. */
function score(item: Item, keys: string[], core: Set<string>): { score: number; hits: string[] } {
  const haystack = `${item.title} ${item.tags.join(" ")} ${item.group ?? ""}`.toLowerCase();
  let score = 0;
  const hits: string[] = [];
  for (const key of keys) {
    if (key.length < 2) continue;
    let hit = 0;
    if (item.tags.includes(key)) hit = 3;
    /* prefix matching only against a real word: "back pressure" must not answer "backend" */
    else if (key.length >= 5 && item.tags.some((tag) => tag.length >= 5 && (tag.startsWith(key) || key.startsWith(tag)))) hit = 2;
    else if (key.length >= 4 && haystack.includes(key)) hit = 1;
    if (!hit) continue;
    /* a word the user actually typed counts double; a weak word never carries a step */
    if (WEAK.has(key)) hit = 1;
    score += core.has(key) ? hit * 2 : hit;
    hits.push(key);
  }
  return { score, hits: [...new Set(hits)].slice(0, 4) };
}

/* a book is a long read, and the interview plan is a multi-week commitment: both are weighted
   like what they are, so a path does not pretend 60 hours fits an evening */
const HOURS: Record<SourceId | "site", number> = {
  roadmap: 3,
  awesome: 2,
  build: 8,
  primer: 2.5,
  cookbook: 2,
  books: 8,
  interview: 12,
  site: 3,
};
const LEVEL_FACTOR: Record<Level, number> = { beginner: 1.25, intermediate: 1, advanced: 0.75 };

function best(items: Item[], keys: string[], core: Set<string>, limit: number, perGroup = 1): (Item & { hits: string[] })[] {
  const ranked = items
    .map((item) => ({ item, ...score(item, keys, core) }))
    /* the score keeps it in the running; a real (non-weak) hit is what puts it on the path */
    .filter((entry) => entry.score >= 3 && entry.hits.some((hit) => !WEAK.has(hit)))
    .sort((a, b) => b.score - a.score || a.item.title.length - b.item.title.length);
  const out: (Item & { hits: string[] })[] = [];
  const groups = new Map<string, number>();
  /* the third-best answer to "system design" should not be "Tor" */
  const floor = (ranked[0]?.score ?? 0) * 0.6;
  for (const entry of ranked) {
    if (entry.score < floor) break;
    const group = entry.item.group ?? "";
    const used = groups.get(group) ?? 0;
    if (used >= perGroup) continue;
    groups.set(group, used + 1);
    out.push({ ...entry.item, hits: entry.hits });
    if (out.length >= limit) break;
  }
  return out;
}

/* The general entry point of each source, used when a goal reaches none of its items.
   Picked by name so the link is always the same well-known page. */
const FOUNDATION: Record<SourceId, (items: Item[]) => Item | undefined> = {
  roadmap: (items) => items.find((item) => /computer science/i.test(item.title)) ?? items.find((item) => /full stack/i.test(item.title)),
  awesome: (items) =>
    items.find((item) => /^computer science$/i.test(item.group ?? "")) ??
    items.find((item) => /^miscellaneous$/i.test(item.group ?? "")) ??
    items.find((item) => /^learning$/i.test(item.group ?? "")),
  build: (items) => items.find((item) => /^command-line tool$/i.test(item.group ?? "")) ?? items.find((item) => /^shell$/i.test(item.group ?? "")) ?? items[0],
  primer: (items) => items.find((item) => /^study guide$/i.test(item.title)) ?? items.find((item) => /^how to approach/i.test(item.title)) ?? items[0],
  cookbook: (items) => items.find((item) => item.tags.includes("getting-started")) ?? items.find((item) => /getting started|quickstart/i.test(item.title)) ?? items[0],
  books: (items) => items.find((item) => /^python$/i.test(item.group ?? "")) ?? items[0],
  interview: (items) => items[0],
};

export function pathText(path: LearnPath): string {
  const lines: string[] = [
    `# ${path.goal}`,
    `A real path built from ${path.sources.filter((s) => s.ok).length}/${path.sources.length} free curricula · about ${Math.round(path.totalHours)} hours · ${path.days} study days at ${path.minutesPerDay} min a day (${path.weeks} weeks)`,
    "",
    `Matched on: ${path.keywords.slice(0, 14).join(", ")}`,
    "",
  ];
  for (const stage of path.stages) {
    lines.push(`## ${stage.title}`, stage.why, "");
    for (const step of stage.steps) {
      const note = step.note ? ` (${step.note})` : "";
      lines.push(`- [ ] ${step.title}${note} — ${step.url} · ~${step.hours}h · ${step.sourceLabel}`);
    }
    lines.push("");
  }
  lines.push("## Week by week", "");
  for (const week of path.schedule) {
    lines.push(`- Week ${week.week} (${Math.round(week.hours)}h): ${week.steps.map((step) => step.title).join(" · ")}`);
  }
  return lines.join("\n");
}

export async function buildPath(input: { goal: string; level?: Level; minutesPerDay?: number }): Promise<LearnPath> {
  const started = Date.now();
  const goal = input.goal.trim().slice(0, 300);
  const level: Level = LEVELS.some((entry) => entry.id === input.level) ? (input.level as Level) : "beginner";
  const minutesPerDay = Math.min(600, Math.max(15, Math.round(input.minutesPerDay ?? 60)));

  const keys = keywords(goal);
  const core = new Set(
    goal
      .toLowerCase()
      .replace(/[^a-z0-9+#. -]+/g, " ")
      .split(/[\s,;]+/)
      .filter((word) => word.length > 1 && !STOP.has(word)),
  );

  const shelf = await library();
  const by = (id: SourceId) => shelf.items.filter((item) => item.source === id);

  const stages: Stage[] = [];
  const used: Record<string, number> = {};

  const add = (id: SourceId, title: string, why: string, limit: number, perGroup = 1) => {
    let picks = best(by(id), keys, core, limit, perGroup);
    let foundation = false;
    if (!picks.length) {
      /* A layer with nothing specific to say still has its general entry point, and
         saying "foundation" out loud is better than a path with a hole in it. */
      const fallback = FOUNDATION[id](by(id));
      if (!fallback) return;
      picks = [{ ...fallback, hits: [] }];
      foundation = true;
    }
    const meta = SOURCES.find((source) => source.id === id)!;
    const steps: Step[] = picks.map((item) => ({
      title: item.title,
      url: item.url,
      source: id,
      sourceLabel: meta.label,
      note: foundation ? "foundation — nothing on this goal in this source" : item.note,
      hours: Math.round(HOURS[id] * LEVEL_FACTOR[level] * 10) / 10,
      hits: item.hits,
    }));
    used[id] = (used[id] ?? 0) + steps.length;
    stages.push({ id, title, why, hours: Math.round(steps.reduce((sum, step) => sum + step.hours, 0) * 10) / 10, steps, foundation });
  };

  add(
    "roadmap",
    "See the whole map",
    "roadmap.sh draws the field as nodes you click. Read it first so you know what “finished” looks like before you open an editor.",
    2,
    2,
  );
  add(
    "awesome",
    "Read what the field keeps",
    "The lists below are the pages practitioners bookmark: docs, tools, talks, courses. Skim, do not swallow.",
    3,
  );
  add(
    "books",
    "Read one good book on it",
    "A free book is usually a better next step than a fifth tutorial: pick one that matches the goal and read it properly, with the exercises.",
    2,
    2,
  );
  add(
    "build",
    "Build one thing yourself",
    "Nothing sticks like rebuilding a small version of the real thing. Pick one, and finish it badly rather than perfectly abandon it.",
    3,
  );
  add(
    "primer",
    "Think at scale",
    "The System Design Primer is the shared vocabulary of system design: trade-offs, bottlenecks, and the questions asked in interviews.",
    3,
    2,
  );
  add(
    "cookbook",
    "Make it work with a model",
    "Real, runnable recipes from the OpenAI Cookbook — the shortest path from “the model can do that” to code that does it.",
    3,
  );

  add(
    "interview",
    "Test what you think you know",
    "The interview study plan is a checklist of what a working engineer is expected to hold in their head — use it as a test, not as a race.",
    2,
  );

  /* the last stage always exists and always works: it is this site */
  stages.push({
    id: "site",
    title: "Prove it here",
    why: "A path without proof is a playlist. These four pages turn what you read into something you can show.",
    hours: Math.round(3 * LEVEL_FACTOR[level] * 10) / 10,
    steps: [
      { title: "Map a repository you admire, then read its reading order", url: "/understand", source: "site", sourceLabel: "Zin", note: "paste any GitHub repo from this field", hours: Math.round(1.5 * LEVEL_FACTOR[level] * 10) / 10, hits: [] },
      { title: "Build the smallest honest version of it with the agent", url: "/agent", source: "site", sourceLabel: "Zin", note: "one task, then read the checkpoints", hours: Math.round(1.5 * LEVEL_FACTOR[level] * 10) / 10, hits: [] },
      { title: "Turn your weakest topic into a lesson with a quiz", url: "/class", source: "site", sourceLabel: "Zin", note: "you only know it once you can be tested on it", hours: Math.round(1 * LEVEL_FACTOR[level] * 10) / 10, hits: [] },
    ],
  });

  /* a gap in the middle of a numbered list reads like a bug: number what is there */
  stages.forEach((stage, index) => {
    stage.title = `${index + 1}. ${stage.title.replace(/^\d+\.\s*/, "")}`;
  });

  const totalHours = Math.round(stages.reduce((sum, stage) => sum + stage.hours, 0) * 10) / 10;
  const days = Math.max(1, Math.ceil((totalHours * 60) / minutesPerDay));
  const weeks = Math.max(1, Math.ceil(totalHours / Math.max(1, (minutesPerDay * 5) / 60)));

  /* Cut the stages into weeks of the learner's own capacity. A step bigger than a
     week is not squeezed: it appears in every week it actually covers, which is
     what "three hours a day on one project" looks like in real life. */
  const perWeek = Math.max(1, (minutesPerDay * 5) / 60);
  const buckets = new Map<number, LearnPath["schedule"][number]>();
  let cursor = 0;
  for (const stage of stages) {
    for (const step of stage.steps) {
      const first = Math.floor(cursor / perWeek) + 1;
      const last = Math.floor((cursor + step.hours - 0.001) / perWeek) + 1;
      for (let index = first; index <= last; index += 1) {
        const bucket = buckets.get(index) ?? { week: index, hours: 0, steps: [] };
        bucket.hours = Math.round((bucket.hours + step.hours / (last - first + 1)) * 10) / 10;
        bucket.steps.push({ title: step.title, url: step.url, stage: stage.title });
        buckets.set(index, bucket);
      }
      cursor += step.hours;
    }
  }
  const schedule = [...buckets.values()].sort((a, b) => a.week - b.week);
  for (const week of schedule) week.hours = Math.round(week.hours);

  const found = new Set(shelf.items.flatMap((item) => item.tags));
  const unknown = [...core].filter((word) => word.length > 3 && !found.has(word)).slice(0, 6);
  const sources = SOURCES.map((source) => ({
    id: source.id,
    label: source.label,
    ok: shelf.ok[source.id],
    used: used[source.id] ?? 0,
    home: source.home,
  }));

  /* a foundation layer is not a match: "nothing knew this word" must still be said */
  const matched = stages.filter((stage) => stage.id !== "site" && !stage.foundation).length;
  const note =
    matched === 0
      ? "Nothing in the free curricula matched those words, so this is the foundation path: the map first, then pick a direction and ask again with a named skill."
      : matched < 3
        ? `Only ${matched} of the ${SOURCES.length} sources had something on “${goal}” — the rest of the path is the foundation work that everything else sits on.`
        : undefined;

  return {
    goal,
    level,
    minutesPerDay,
    stages,
    totalHours,
    days,
    weeks,
    schedule,
    /* the chips under the summary are the words that actually did the work */
    keywords: keys.filter((key) => !WEAK.has(key)).slice(0, 14),
    unknown,
    sources,
    note,
    took: Date.now() - started,
  };
}
