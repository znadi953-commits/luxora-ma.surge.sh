/* Progressive tool disclosure — Claude's "tool search" idea, applied to a studio with 62 tools.
 *
 * The problem, measured in this repository: every agent request carried all 62 tool descriptions in
 * the system prompt — 43,393 characters, about 12,000 tokens — before the user said anything. Three
 * costs came with that:
 *
 *   1 money   a paid step per turn carries the whole catalogue, whether the job is "قائمة الزبناء"
 *             (one tool) or "make me a film" (another).
 *   2 accuracy  a model choosing between 62 signatures spends its judgement on the ones that cannot
 *             apply. Claude Code's answer to this is the same one it gives for skills: show the
 *             name, load the description when it matters.
 *   3 silence  the longest tool descriptions pushed the actual rules further from the question.
 *
 * So the prompt now gets three things instead of one wall:
 *
 *   CORE     the dozen tools every run may need, always, in full
 *   PICKED   up to eight more, chosen by the same library index the agent searches (so the choice is
 *            testable and it improves when the corpus does)
 *   INDEX    the names of the rest, one line, so nothing is invisible: a model that knows a tool
 *            exists can call it by name, and `find_tools` prints its signature on demand
 *
 * The rule this file follows: it may save tokens, it may never hide a capability. When the pick is
 * weak the block falls back to the full list, which is the same behaviour as before this existed.
 */

import { searchLibrary } from "@/mind/library";
import type { Tool } from "./tools";

/** Always in full: the tools a run reaches for whatever the job turns out to be. */
export const CORE_TOOLS: string[] = [
  "brain_search",
  "use_skill",
  "web_search",
  "read_url",
  "run_code",
  "make_tool",
  "verify",
  "task_plan",
  "remember",
  "recall",
  "propose",
  "api_call",
];

/** How many extra tools a prompt carries. Eight: a shortlist a model can actually weigh. */
export const PICK_LIMIT = 8;

export type ToolBlock = {
  /** the tools section of the system prompt */
  block: string;
  /** the tools whose full description went in */
  listed: string[];
  /** the tools that only appear by name */
  hidden: string[];
  /** characters the prompt grew by, measured against the old "all 62" block */
  saved: number;
  /** what the user's own words matched, for the run log and the tests */
  matched: string[];
};

function describe(tool: Tool): string {
  return `- ${tool.name} ${tool.signature}\n  ${tool.description}`;
}

/** The name of every tool, one line, so nothing is invisible. */
export function toolIndex(names: string[]): string {
  if (!names.length) return "";
  return `OTHER TOOLS (name only — call one by name if the job obviously needs it, or call find_tools with the topic to see its signature and arguments): ${names.join(", ")}.`;
}

/**
 * Pick the tools for one request.
 *
 * The scoring is not a second system: it is `searchLibrary` — the same BM25 index behind
 * `brain_search` and `/brain` — read over the `tool:` documents only. A question in Arabic, Darija,
 * French or English therefore reaches the right English tool name through the same glossary, and a
 * test on this file is a test on that one.
 */
export function pickTools(message: string, tools: Tool[], limit = PICK_LIMIT): ToolBlock {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const listed: string[] = [];
  const add = (name: string) => {
    if (byName.has(name) && !listed.includes(name)) listed.push(name);
  };
  for (const name of CORE_TOOLS) add(name);

  /* a tool the person named outright is never left out */
  const said = ` ${message.toLowerCase()} `;
  for (const tool of tools) {
    const bare = tool.name.toLowerCase();
    if (said.includes(` ${bare} `) || said.includes(` ${bare},`) || said.includes(` ${bare}.`)) add(tool.name);
  }

  const hits = searchLibrary(message, 20).filter((hit) => hit.doc.kind === "tool");
  const matched: string[] = [];
  for (const hit of hits) {
    const name = hit.doc.id.replace("tool:", "");
    if (!byName.has(name)) continue;
    matched.push(name);
    if (listed.length < CORE_TOOLS.length + limit) add(name);
  }

  /* the index only reaches `limit` tools: never send a short list that is not a real shortlist */
  const picked = listed.filter((name) => !CORE_TOOLS.includes(name));
  if (picked.length < 2 && tools.length > CORE_TOOLS.length + 2) {
    /* nothing in the question pointed anywhere: show the whole catalogue, as before this file.
       A model with no hint is better served by the long list than by a guess. */
    const all = tools.map((tool) => describe(tool)).join("\n");
    return {
      block: `TOOLS\n${all}`,
      listed: tools.map((tool) => tool.name),
      hidden: [],
      saved: 0,
      matched,
    };
  }

  const hidden = tools.map((tool) => tool.name).filter((name) => !listed.includes(name));
  const block = [
    "TOOLS",
    listed.map((name) => describe(byName.get(name)!)).join("\n"),
    toolIndex(hidden),
  ]
    .filter(Boolean)
    .join("\n\n");
  const full = tools.map((tool) => describe(tool)).join("\n").length + "TOOLS\n".length;
  return { block, listed, hidden, saved: Math.max(0, full - block.length), matched };
}

/** The `find_tools` tool's answer: the signature of the tools a topic points at. */
export function findTools(message: string, tools: Tool[], limit = 5): { text: string; names: string[] } {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const hits = searchLibrary(message, 24).filter((hit) => hit.doc.kind === "tool" && hit.score >= 1.5);
  const names: string[] = [];
  for (const hit of hits) {
    const name = hit.doc.id.replace("tool:", "");
    if (!byName.has(name) || names.includes(name)) continue;
    names.push(name);
    if (names.length >= limit) break;
  }
  if (!names.length) {
    return {
      text: `Nothing in the catalogue matches «${message.slice(0, 80)}». Say what the studio cannot do here instead of inventing a tool; the full list of names is in the prompt.`,
      names,
    };
  }
  const lines = names.map((name) => describe(byName.get(name)!));
  return {
    text: `TOOLS THAT FIT «${message.slice(0, 80)}»:\n${lines.join("\n")}\n\n(These are now in front of you: call the one that fits by name, with its signature exactly as written.)`,
    names,
  };
}
