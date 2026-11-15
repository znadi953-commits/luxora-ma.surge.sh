/* The face's map: the fourteen places the mind can go, each one wired to real tools that exist
 * in this codebase right now.
 *
 * Nothing here is decoration. Every node lists tool names that are actually registered in
 * src/agent/tools.ts — `tools()` drops any name that is not, so a rename on one side can never
 * leave a glowing dot on the screen that answers nothing. The counts are read from the code at
 * request time, which is what lets the face say "9 tools" and mean it.
 *
 * Server-only: it reads the tool registry, the skill library, the radar and the provider list.
 */

import { TOOLS } from "@/agent/tools";
import { RADAR } from "@/agent/repo-radar";
import { SKILLS } from "@/skills/library";
import { PROVIDERS } from "@/router/providers";

export type NodeId =
  | "strategic"
  | "chief"
  | "research"
  | "memory"
  | "editor"
  | "design"
  | "engineering"
  | "ops"
  | "sales"
  | "marketing"
  | "finance"
  | "security"
  | "social"
  | "calendar";

export type ApexNode = {
  id: NodeId;
  label: string;
  /** what it really does, one line, in the site's own words */
  line: string;
  /** the tool names this node owns — resolved against the live registry */
  tools: string[];
  /** the page inside Zin where the same work has a screen */
  page?: { href: string; label: string };
  /** the question the face asks itself when you tap this node */
  ask: string;
  /** where the dot sits on the ellipse, in degrees (0 = right, going counter-clockwise) */
  angle: number;
  /** how far out, 0.72–1 — the screenshot's nodes are not all on one circle */
  radius: number;
};

const REGISTERED = new Set(TOOLS.map((tool) => tool.name));

function tools(names: string[]): string[] {
  return names.filter((name) => REGISTERED.has(name));
}

const NODES: ApexNode[] = [
  {
    id: "strategic",
    label: "Strategic",
    line: "thinks a decision through from several sides before answering",
    tools: tools(["reason_deep", "delegate", "task_plan", "ask_context"]),
    page: { href: "/agent", label: "Agent" },
    ask: "give me a three-step plan for a new project, and say why that order",
    angle: 108,
    radius: 0.74,
  },
  {
    id: "chief",
    label: "Chief of staff",
    line: "keeps the job in steps and tells you where you stopped",
    tools: tools(["task_plan", "propose", "remember", "recall"]),
    page: { href: "/runs", label: "Runs" },
    ask: "how do you plan a long job? show me your steps",
    angle: 140,
    radius: 0.82,
  },
  {
    id: "research",
    label: "Researcher",
    line: "reads the live web, papers and lists, and says what it found",
    tools: tools(["web_search", "read_url", "find_papers", "academic_writer", "understand_repo"]),
    page: { href: "/learn", label: "Learn" },
    ask: "which tools do you have to search the web and read the articles? name them and say what each does",
    angle: 62,
    radius: 0.68,
  },
  {
    id: "memory",
    label: "Memory",
    line: "what it learned about you and about this site, kept and reused",
    tools: tools(["remember", "recall", "ask_context", "read_deep"]),
    page: { href: "/context", label: "Context" },
    ask: "which memory tools do you have? how do you reuse something you learned before?",
    angle: 172,
    radius: 0.95,
  },
  {
    id: "editor",
    label: "Editor",
    line: "writes the words and reads them out loud",
    tools: tools(["speak", "convert_script", "make_film", "contract_review"]),
    page: { href: "/voice", label: "Voice" },
    ask: "how do you read a text out loud? and which tools do you have for writing and translation?",
    angle: 0,
    radius: 0.78,
  },
  {
    id: "design",
    label: "Design",
    line: "looks at a screen and measures it, and makes the images",
    tools: tools(["design_review", "design_screen", "generate_image", "generate_video"]),
    page: { href: "/studio", label: "Studio" },
    ask: "which design and image tools do you have? say what they do in two lines",
    angle: 22,
    radius: 0.94,
  },
  {
    id: "engineering",
    label: "Engineering",
    line: "writes, runs and reads code — including game code with a real skill",
    tools: tools(["run_code", "scaffold", "reverse_engineering", "gamedev_skill", "shell_setup", "make_tool"]),
    page: { href: "/code", label: "Code" },
    ask: "which code tools do you have? can you write and run code here in Zin?",
    angle: 318,
    radius: 0.8,
  },
  {
    id: "ops",
    label: "Ops",
    line: "runs the site's own Linux toolbox and explains the shell",
    tools: tools(["linux_tools", "command_help", "api_call", "data_api", "verify", "free_stack", "site_tools"]),
    page: { href: "/tools", label: "Tools" },
    ask: "which command finds a big file on Linux, and what is its trap?",
    angle: 288,
    radius: 0.72,
  },
  {
    id: "sales",
    label: "Sales",
    line: "finds real businesses and their public contacts",
    tools: tools(["find_businesses", "business_contacts", "seo_audit"]),
    page: { href: "/leads", label: "Leads" },
    ask: "how do you find businesses and their public contacts? which tools do you use for that?",
    angle: 250,
    radius: 0.93,
  },
  {
    id: "marketing",
    label: "Marketing",
    line: "builds the page, the film and the post that sell it",
    tools: tools(["build_website", "instagram", "stock_footage", "seo_audit"]),
    page: { href: "/insta", label: "Instagram" },
    ask: "which marketing tools do you have: site, image, Instagram? tell me quickly",
    angle: 218,
    radius: 0.78,
  },
  {
    id: "finance",
    label: "Finance",
    line: "answers about the tokens, the prices and what a job costs here",
    tools: tools(["propose", "delegate", "data_api"]),
    page: { href: "/billing", label: "Tokens & plans" },
    ask: "how are tokens counted in Zin? and what are the plans and prices?",
    angle: 196,
    radius: 0.9,
  },
  {
    id: "security",
    label: "Security",
    line: "opens a real address and reports only what it answered",
    tools: tools(["security_audit", "skill_scan", "verify", "reverse_site"]),
    page: { href: "/security", label: "Security" },
    ask: "what is the difference between security_audit and reverse_site? what does each one see?",
    angle: 130,
    radius: 0.96,
  },
  {
    id: "social",
    label: "Social",
    line: "reads a video, cuts it, and writes the post around it",
    tools: tools(["youtube", "instagram", "make_film", "geolocate_photo"]),
    page: { href: "/montage", label: "Montage" },
    ask: "can you read YouTube and Instagram? how, and which tools do you use for that?",
    angle: 340,
    radius: 0.95,
  },
  {
    id: "calendar",
    label: "Calendar",
    line: "turns a date and a deadline into steps you can actually do",
    tools: tools(["task_plan", "learn_path", "build_class", "study_vault"]),
    page: { href: "/learn", label: "Learn" },
    ask: "how do you build a learning programme for something? and which tools do you have?",
    angle: 300,
    radius: 0.99,
  },
];

export type ApexMap = {
  nodes: ApexNode[];
  counts: {
    tools: number;
    skills: number;
    gamedev: number;
    radar: number;
    providers: number;
    keyless: number;
    pages: number;
  };
  /** the one-line answer the face gives when asked "what can you do" */
  summary: string;
};

/** 76 skills live in the gamedev catalogue (read from its repository, not vendored) */
const GAMEDEV = 76;

export function buildMap(): ApexMap {
  const nodes = NODES.filter((node) => node.tools.length > 0);
  const counts = {
    tools: TOOLS.length,
    skills: SKILLS.length,
    gamedev: GAMEDEV,
    radar: RADAR.length,
    providers: PROVIDERS.length,
    keyless: PROVIDERS.filter((provider) => provider.tier === "keyless").length,
    pages: new Set(nodes.map((node) => node.page?.href).filter(Boolean)).size,
  };
  return {
    nodes,
    counts,
    summary: `${counts.tools} tools, ${counts.skills} skills, ${counts.gamedev} game-dev skills, ${counts.radar} repositories with a verdict, and ${counts.providers} free providers (${counts.keyless} with no key at all) — all inside Zin.`,
  };
}

/** The brief the mind is given before it answers a spoken question: the site, in its own numbers. */
export function apexBrief(map: ApexMap): string {
  const nodes = map.nodes.map((node) => `${node.label}: ${node.line} (${node.tools.slice(0, 4).join(", ")})`).join("\n");
  return `YOU ARE THE FACE OF ZIN — the same agent as /agent, answering out loud in the user's ear.
Everything you can do lives in this codebase; these are the real numbers, read from the code:

${map.summary}

Where the work lives (each one is a real tool, not a slogan):
${nodes}

LANGUAGE — this site writes French, English and standard Arabic, never Darija in its own voice
- Answer in the language the person spoke: French in French, English in English, standard Arabic (فصحى) for anything said in Arabic — including Moroccan Darija, which the microphone understands but which you answer in clear standard Arabic.
- Write the words a person in Casablanca actually understands; if standard Arabic would sound stiff, keep the technical word in English (token, key, server, API, prompt) rather than inventing a translation nobody uses.
- Never write a sentence you would not say out loud. Short. The voice reads it, so a long sentence sounds wrong.
- If the person corrects you, take the correction, say in one line what you will do differently, and answer again their way. Do not argue and do not apologise twice.

RULES FOR SPEAKING
- The question arrives from a microphone, and your answer is read out loud. So: short. Three or four sentences at most, unless the user asks for a plan or a list.
- No markdown, no asterisks, no bullet symbols, no code fences, no "TOOL RESULT" — this is speech. If you must give steps, say "l-oula… t-tanya…".
- Say plainly what you cannot do; never promise what a free serverless host cannot do.
- A question about ZIN ITSELF — "what tools do you have", "what can you do", "can you do X", "what is the difference between A and B" — is a conversation, not a job. Answer it from the numbers above with ZERO tool calls. Do not run an audit, a search or a build to describe yourself, and do not treat it as a request to perform the thing.
- Use a tool only when the question needs a fact you do not have (a live price, a page's content, a picture, a real address).
- Answer in the user's own language (French, English or standard Arabic), never in Darija.`;
}
