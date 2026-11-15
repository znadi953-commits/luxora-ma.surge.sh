/* Zin, audited against the two pictures the owner sent.
 *
 * Picture one: the eight kinds of model people now build agents out of — a plain generator (GPT), a
 * mixture of experts (MoE), a reasoning model (LRM), a vision-language model (VLM), a small model
 * (SLM), a large action model (LAM), and the two architecture papers (HLM, LCM). Picture two: the
 * eight LAYERS of an agent — interface, planning, memory, models, tools, state, observability,
 * deployment.
 *
 * Both are useful here for the same reason: they are checklists that can embarrass you. So this
 * file is not a brochure. Every row says which of those things Zin actually has, WHICH FILE does
 * the work, and — where we do not have it — says so plainly. The page reads the file list at
 * request time and prints "present" only when the file is really there, so the audit cannot drift
 * away from the repository.
 *
 * Rules kept:
 *   - a gap is written as a gap, with what we do instead (if anything);
 *   - no row claims a capability that is only a plan;
 *   - the "kind" of a model is what it IS, not what marketing calls it: Groq is not a smaller GPT,
 *     it is a different serving path for the same family of weights.
 */

export type Evidence = { label: string; path: string };

export type LayerRow = {
  id: string;
  index: number;
  title: string;
  /** what this layer means in the reference */
  means: string;
  /** what Zin does about it, in one sentence */
  ours: string;
  /** "have" = in the repository and running; "part" = real but limited; "gap" = not here */
  state: "have" | "part" | "gap";
  evidence: Evidence[];
  /** what is missing, when something is */
  missing?: string;
  href?: string;
};

export const LAYERS: LayerRow[] = [
  {
    id: "interface",
    index: 1,
    title: "Interface & channels",
    means: "Chat UI, HTTP API, Slack, a phone.",
    ours: "One chat, one agent page, a terminal, an MCP endpoint for other tools, and a public voice link anyone can open.",
    state: "have",
    evidence: [
      { label: "the chat", path: "src/router-ui/chat-client.tsx" },
      { label: "the agent page", path: "src/app/agent/page.tsx" },
      { label: "MCP endpoint", path: "src/app/api/mcp/route.ts" },
      { label: "one-line terminal", path: "src/app/terminal/page.tsx" },
    ],
    href: "/chat",
  },
  {
    id: "planning",
    index: 2,
    title: "Planning & orchestration",
    means: "LangGraph, CrewAI, Mastra — the loop that decides the next step.",
    ours: "Our own loop: a written plan first, one step at a time, each step checked before the next, and a review queue for anything irreversible.",
    state: "have",
    evidence: [
      { label: "the planner", path: "src/agent/plan.ts" },
      { label: "the reasoning loop", path: "src/agent/reason.ts" },
      { label: "the discipline (plan · prove · close)", path: "src/agent/aegis.ts" },
      { label: "the team of roles", path: "src/agent/team.ts" },
    ],
    href: "/agent",
  },
  {
    id: "memory",
    index: 3,
    title: "Memory & context",
    means: "Short-term memory, long-term memory, a vector store, retrieval, a prompt cache.",
    ours: "A conversation window, learned procedures scored by how often they worked, notes the owner wrote, and a skill library the agent loads by name — no vector database, and the page says so.",
    state: "part",
    evidence: [
      { label: "the learning loop", path: "src/skills/learn.ts" },
      { label: "the skill library", path: "src/skills/library.ts" },
      { label: "context shrinking", path: "src/agent/shrink.ts" },
      { label: "the database", path: "src/db/index.ts" },
    ],
    missing: "No embeddings index: retrieval is by name, keyword and procedure score. Honest, cheap, and weaker than a vector store on fuzzy questions.",
    href: "/skills",
  },
  {
    id: "models",
    index: 4,
    title: "Models (the LLM layer)",
    means: "Claude, GPT, Gemini, Llama — and now the eight kinds.",
    ours: "Ten engines behind one ladder with a written reason for each fallback, chosen per task kind rather than per brand.",
    state: "have",
    evidence: [
      { label: "the ladder", path: "src/voice/pro.ts" },
      { label: "providers", path: "src/router/providers.ts" },
      { label: "the free-model router", path: "src/router/engine.ts" },
      { label: "the kinds, below", path: "src/stack/architecture.ts" },
    ],
    href: "/router",
  },
  {
    id: "tools",
    index: 5,
    title: "Tools & actions",
    means: "GitHub, browser, code, SQL, APIs.",
    ours: "A closed registry of tools with a real whitelist: a new route is closed until it is listed, and a script that touches the machine asks first.",
    state: "have",
    evidence: [
      { label: "the tool registry", path: "src/agent/tools.ts" },
      { label: "the route guard", path: "src/proxy.ts" },
      { label: "the shell kit", path: "src/agent/shellkit.ts" },
      { label: "script safety", path: "src/agent/script-guard.ts" },
    ],
    href: "/tools",
  },
  {
    id: "state",
    index: 6,
    title: "State & data",
    means: "PostgreSQL, Redis, object storage, Qdrant.",
    ours: "One Postgres for users, settings, runs and notes; objects stay where they were made. No Redis, no vector service — fewer moving parts, and nothing to pay for.",
    state: "part",
    evidence: [
      { label: "the connection", path: "src/db/index.ts" },
      { label: "settings and pricing", path: "src/db/settings.ts" },
      { label: "run history", path: "src/agent/runs.ts" },
    ],
    missing: "No cache layer: repeated work is repeated. On a single small database that is a fair trade, and it is the first thing to add when traffic arrives.",
  },
  {
    id: "observability",
    index: 7,
    title: "Observability, safety & evals",
    means: "Langfuse, Phoenix, guardrails, RAGAS, TruLens.",
    ours: "Every run is written down (what was asked, which engine answered, what it cost), audits run against this site and anyone's, and a skill is scanned before it is trusted.",
    state: "part",
    evidence: [
      { label: "run records", path: "src/agent/runs.ts" },
      { label: "the site's own security audit", path: "src/security/audit.ts" },
      { label: "the SEO audit", path: "src/seo/audit.ts" },
      { label: "skill scanning", path: "src/quality/skill-scan.ts" },
      { label: "design review, measured", path: "src/quality/design-review.ts" },
    ],
    missing: "No tracing dashboard and no automatic eval suite per release: the audits are ours and they are real, but they are not RAGAS.",
    href: "/security",
  },
  {
    id: "deployment",
    index: 8,
    title: "Deployment",
    means: "Docker, Kubernetes, AWS, Vercel, Cloudflare.",
    ours: "Vercel's free tier, serverless functions, no container to babysit. The trade-off is a hard ceiling on run time and no GPU — which is why the heavy voice engines are reached over HTTP instead of run here.",
    state: "have",
    evidence: [
      { label: "the Next config", path: "next.config.ts" },
      { label: "the serverless guards", path: "src/app/api/voice/say/route.ts" },
      { label: "the installers for the desktop app", path: "scripts/install/installers.py" },
    ],
    missing: "No queue and no worker: anything longer than a function is allowed cannot be run here at all.",
  },
];

/** The eight kinds from the reference, and the one place each is the right answer. */
export type KindRow = {
  id: string;
  short: string;
  name: string;
  is: string;
  useItFor: string;
  here: string;
  /** which of our engines we would reach for, in the ladder's own words */
  zin: string;
  state: "have" | "part" | "gap";
};

export const KINDS: KindRow[] = [
  {
    id: "gpt",
    short: "GPT",
    name: "Generative pretrained transformer",
    is: "The ordinary model: text in, next token out, trained to be helpful.",
    useItFor: "writing, summarising, translating, most chat answers",
    here: "the default path of every modal answer",
    zin: "Gemini · OpenRouter free models · keyless text",
    state: "have",
  },
  {
    id: "moe",
    short: "MoE",
    name: "Mixture of experts",
    is: "Many expert sub-networks, a router that wakes two of them per token.",
    useItFor: "a large model at a small serving cost",
    here: "chosen by the provider, not by us — several free models are MoE inside",
    zin: "whatever the free router returns (we do not claim to know which)",
    state: "part",
  },
  {
    id: "lrm",
    short: "LRM",
    name: "Large reasoning model",
    is: "A model trained to spend tokens thinking before it answers.",
    useItFor: "multi-step maths, planning, debugging, a decision with a cost attached",
    here: "the agent's plan step: planning gets the slower model, chat does not",
    zin: "a reasoning-tier model when a key is present, otherwise our own plan-first loop",
    state: "part",
  },
  {
    id: "vlm",
    short: "VLM",
    name: "Vision-language model",
    is: "A vision encoder bolted to a language model: it reads the picture, then talks.",
    useItFor: "a screenshot into a page, a photo into a description, reading a document scan",
    here: "chat with an image attached, and the site builder reading a screenshot",
    zin: "Gemini vision, OpenAI vision when credits exist",
    state: "have",
  },
  {
    id: "slm",
    short: "SLM",
    name: "Small language model",
    is: "The same shape, far fewer weights — fast, cheap, narrow.",
    useItFor: "classification, extraction, a label on ten thousand rows",
    here: "the cheap rungs of the ladder, and everything keyless",
    zin: "Pollinations · keyless · Edge for speech",
    state: "have",
  },
  {
    id: "lam",
    short: "LAM",
    name: "Large action model",
    is: "A model that outputs ACTIONS (a tool call, a click, an API request), not just words.",
    useItFor: "an agent that does the work: run, fetch, write a file, publish",
    here: "the agent loop: a plan, a tool call, a check, a report",
    zin: "our own tool-calling, not a hosted LAM",
    state: "have",
  },
  {
    id: "hlm",
    short: "HLM",
    name: "Hierarchical language model",
    is: "A research architecture: a small model rewrites concepts, a large one reads them.",
    useItFor: "still research — no product route here",
    here: "not used, and not pretended",
    zin: "—",
    state: "gap",
  },
  {
    id: "lcm",
    short: "LCM",
    name: "Large concept model",
    is: "Another research architecture: reason in sentence-embeddings rather than tokens.",
    useItFor: "also research; promising for cross-language work we care about",
    here: "we watch it; nothing in production depends on it",
    zin: "—",
    state: "gap",
  },
];

export const STATE_LABEL: Record<"have" | "part" | "gap", string> = {
  have: "in the repository",
  part: "real, with a limit",
  gap: "not here — said out loud",
};
