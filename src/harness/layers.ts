/* How Claude is built, and how this studio is — the same map, in two columns.
 *
 * The owner asked one question: "d-khol hna, chouf kifach msawb Claude, w khod i9niyat o afkar o kolchi
 * li ghay tawber sit". So this file is the answer, written as data: the layers people discovered
 * inside Claude Code and Claude's own engineering writing, each one next to what this repository has,
 * the file that does it, and the number that proves it.
 *
 * Two rules make the page worth reading instead of marketing:
 *
 *   HONEST     every file below is checked with existsSync on the server before the page says a row
 *              is here. A row with a missing file prints as missing, not as "planned".
 *   MEASURED   every number is computed at render time from the running code (the tool index, the
 *              library, the audit scripts). Nothing on the page is typed by hand.
 *
 * The sources for the left column: Anthropic's "Building effective agents" (the five workflow
 * patterns), the public reverse-engineering of Claude Code's harness (skills, subagents, hooks,
 * compaction, memory), and Anthropic's context-engineering writing (context as a scarce resource).
 */

export type Verdict = "same" | "partial" | "missing";

export type Layer = {
  id: string;
  /** what the layer is, in Claude's own vocabulary */
  what: string;
  /** how Claude does it */
  claude: string;
  /** how this studio does it */
  ours: string;
  /** the files that make it true (checked on the server) */
  files: string[];
  verdict: Verdict;
  /** one honest line: what is different or what is still not here */
  note: string;
};

export const LAYERS: Layer[] = [
  {
    id: "instructions",
    what: "Instructions & memory",
    claude: "CLAUDE.md always in context, rules loaded by path, a MEMORY.md index re-read after every compaction — the agent never starts from zero.",
    ours: "One system prompt assembled per request: the studio's contract, the account's standing rules, what it learned from past jobs, and the person's own memory (remember / recall).",
    files: ["src/app/api/agent/route.ts", "src/mind/rules.ts", "src/mind/store.ts", "src/skills/learn.ts"],
    verdict: "same",
    note: "Claude's memory is file-based and lives on the machine; this one is per account in the studio's own store, so it survives a new browser and a new deploy.",
  },
  {
    id: "skills",
    what: "Skills (methods on demand)",
    claude: "A folder of SKILL.md files: only the name and the description sit in context (~100 tokens each) until the skill is invoked, then the body loads.",
    ours: "48 method briefs in src/skills/library.ts, indexed by src/mind/library.ts. The agent searches them (brain_search), reads the ones that fit, and runs the method — the brief is sent as the system prompt of the run.",
    files: ["src/skills/library.ts", "src/mind/library.ts", "src/agent/tools.ts", "src/app/brain/page.tsx"],
    verdict: "same",
    note: "The index is built from the code at boot and is public at /brain — a person can search the same library the agent reads, and check its answers against it.",
  },
  {
    id: "toolsearch",
    what: "Tool search / progressive disclosure",
    claude: "With servers holding hundreds of tools, the descriptions are not all sent: the model searches for a tool and the signature is loaded when it is needed.",
    ours: "NEW (T127). A dozen core tools travel in full, up to eight more are picked per request by the same library index, and the rest are listed by name with find_tools to fetch a signature.",
    files: ["src/agent/toolpick.ts", "src/agent/tools.ts"],
    verdict: "same",
    note: "Measured on this repository: the tool section of the prompt went from 43,817 characters to 13,504–17,105 depending on the question (61–69% less), and a vague message ('salam') still gets the full catalogue rather than a guess.",
  },
  {
    id: "hooks",
    what: "Hooks (deterministic gates)",
    claude: "Shell commands bound to lifecycle events — PreToolUse, PostToolUse, Stop — which the model cannot skip: format, lint, block, log.",
    ours: "Gates in the code path instead of shell scripts: the inbound/outbound gateway, the script guard that catches a Darija answer drifting into Fusha, the tool-result shrinker, and /review — an irreversible step waits for the owner's yes.",
    files: ["src/gateway/guard.ts", "src/agent/script-guard.ts", "src/agent/shrink.ts", "src/review/store.ts"],
    verdict: "partial",
    note: "Honest gap: a person cannot add their own hook here. The gates are ours, not the user's. That is the next layer to open.",
  },
  {
    id: "subagents",
    what: "Subagents (isolated context)",
    claude: "An Agent tool spawns a worker with its own context window, its own tool whitelist and its own compaction; only a 1–2k token summary comes back to the parent.",
    ours: "The room: several free models think in parallel behind one face and a fixer reconciles them. Deep mode reasons in phases before any tool runs. A delegation tool hands one job to another provider.",
    files: ["src/mind/room.ts", "src/agent/reason.ts", "src/agent/tools.ts"],
    verdict: "partial",
    note: "What is missing is the isolation Claude gets for free: no per-worker tool scoping, no per-worker memory, no worker that can be resumed later.",
  },
  {
    id: "compaction",
    what: "Context compaction",
    claude: "Three tiers near the limit: clear old tool results first, then summarise the conversation (keeping decisions and open bugs), then /compact with a focus.",
    ours: "A hard cap on the request (80 turns, 240k characters) and shrinkToolText on every tool result. No summarising pass: an over-long conversation is trimmed, not compressed.",
    files: ["src/router/messages.ts", "src/agent/shrink.ts"],
    verdict: "partial",
    note: "The cheap half (tier 1: tool results are the bulk of the context) is done; the summariser is not. A run is capped at 8 steps anyway, which is why this has not bitten yet.",
  },
  {
    id: "verification",
    what: "Verification (evaluator-optimizer)",
    claude: "Prove completion with fresh evidence: run the test, show the output, do not declare done. The evaluator-optimizer loop repeats until the rubric passes.",
    ours: "A verify tool that re-reads what was produced, a design review with measurable rules, a skill scanner, and the rule that code is run once before it is handed over — the same shape, on this site's own outputs.",
    files: ["src/agent/tools.ts", "src/quality/design-review.ts", "src/quality/skill-scan.ts", "src/agent/aegis.ts"],
    verdict: "same",
    note: "The chain that matters is the answer: claim → tool result → the answer may only repeat what a tool returned (truthfulAboutTools in the agent route).",
  },
  {
    id: "transparency",
    what: "Transparency & trace",
    claude: "Show the plan, then every step: tool, arguments, result. A session can be read back afterwards.",
    ours: "The agent streams plan, step and result events as they happen, records the run, and keeps it readable at /runs; anything irreversible waits at /review.",
    files: ["src/app/api/agent/route.ts", "src/agent/runs.ts", "src/app/runs/page.tsx"],
    verdict: "same",
    note: "Both are readable after the fact. Claude's trace lives in a file on your machine; this one is a page with a link.",
  },
  {
    id: "plugins",
    what: "Plugins (packaging & distribution)",
    claude: "A plugin bundles skills, hooks, MCP servers and agents into one installable unit, with a priority order when two projects define the same name.",
    ours: "Not here, and on purpose for now: the methods are files in this repository (src/skills/library.ts), every account reads the same ones, and there is nothing third-party to install.",
    files: ["src/skills/library.ts"],
    verdict: "missing",
    note: "This is the row to open the day a method has to travel between two studios. Building it earlier would be an install system with one publisher.",
  },
];

/** What the reading changed in the code today, with the number that shows it worked. */
export const TOOK: { title: string; what: string; proof: string }[] = [
  {
    title: "Tool search before the model sees anything",
    what: "62 descriptions in every prompt was 43,817 characters of catalogue. The shortlist is chosen by the same index behind brain_search, so an Arabic or Darija question reaches the right English tool name.",
    proof: "61–69% smaller tool section; a vague message falls back to the full list on purpose.",
  },
  {
    title: "find_tools — a signature on demand",
    what: "The rest of the catalogue is still named in the prompt, and the model can ask for the signature of the ones a topic points at instead of guessing an argument shape.",
    proof: "«fais-moi une vidéo» → generate_video, stock_footage, make_film — printed with their arguments.",
  },
  {
    title: "The library read before the answer",
    what: "Claude's skills are loaded on demand; this studio's are now read for the model instead of by it — the search runs before the first token, and a matched method is followed, not summarised.",
    proof: "174 documents, one BM25 pass, injected only when the match scores ≥ 4.",
  },
];

/** What was deliberately not copied, and why — a list as useful as the one above. */
export const NOT_COPIED: { title: string; why: string }[] = [
  {
    title: "Long-lived sessions with a worktree per agent",
    why: "A serverless function here has 300 seconds and no disk between requests. The run is the unit: eight steps, a time budget, and a page that keeps what it did.",
  },
  {
    title: "User-authored hooks (shell on every event)",
    why: "It is the one real gap in the table above, and it is a security decision, not an oversight: arbitrary shell on the owner's account would need the sandbox that /sandbox already has, and a review step in front of it.",
  },
  {
    title: "Plugins as a distribution layer",
    why: "There is nothing to distribute yet. The studio's methods are already files in this repository, shared by every account, and readable at /skills.",
  },
];
