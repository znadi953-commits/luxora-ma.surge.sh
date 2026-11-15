/* The terminal's index of the whole studio.
 *
 * The complaint this file answers: "everything is in the site but I have to remember where". So the
 * terminal stops being a list of twenty commands and becomes an index of everything that exists —
 * every command, every agent, every tool the agent can call, every skill brief, every page, every
 * paid service — searchable from one line, with the exact line to type or the exact page to open.
 *
 * Nothing here is a second copy of a list. The tools come from src/agent/tools.ts, the skills from
 * src/skills/library.ts, the pages from src/nav/sitemap.ts, the services from src/services/catalog.ts,
 * the agents from src/content/rooms.ts and src/graph/loop.ts. If a tool is added tomorrow it appears
 * in `ls tools` without anybody editing this file — which is the only way an index stays true.
 */

import { TOOLS } from "@/agent/tools";
import { AGENTS as CONTENT_ROOMS } from "@/content/rooms";
import { ROSTER } from "@/graph/loop";
import { PLACES, SECTIONS } from "@/nav/sitemap";
import { SERVICES, priceLine } from "@/services/catalog";
import { SKILLS, AREAS } from "@/skills/library";

export type Group = "command" | "agent" | "tool" | "skill" | "page" | "service";

export const GROUP_LABEL: Record<Group, string> = {
  command: "commands",
  agent: "agents",
  tool: "tools",
  skill: "skills",
  page: "pages",
  service: "paid services",
};

export type Entry = {
  group: Group;
  /** the id, as `find` matches it */
  id: string;
  label: string;
  /** one line: what it does */
  what: string;
  /** the terminal line that uses it, when there is one */
  run?: string;
  /** the page that shows it, when there is one */
  href?: string;
  /** where it lives: a section, an area, a room */
  under?: string;
};

/* ── the commands ─────────────────────────────────────────────────────────── */

export type Command = {
  /** the word(s) a person types, the first one is the canonical */
  name: string;
  aka?: string[];
  usage: string;
  what: string;
  /** does it spend a model call or a network request? */
  costs: "nothing" | "free-models" | "network";
};

export const COMMANDS: Command[] = [
  { name: "ls", usage: "ls [commands|agents|tools|skills|pages|services]", what: "everything this studio can do, by group — the index you were missing", costs: "nothing" },
  { name: "find", usage: "find <mot>", what: "search every tool, skill, page, agent, service and command at once", costs: "nothing" },
  { name: "services", usage: "services [id]", what: "the paid offers, their prices, and what is inside each one", costs: "nothing" },
  { name: "agents", usage: "agents", what: "every agent: the six content rooms, the fifteen workers, the graph team", costs: "nothing" },
  { name: "open", usage: "open <page>", what: "the address of a page, and what it is for", costs: "nothing" },
  { name: "use", usage: "use <tool> <what you want>", what: "hand a task to the agent with that tool in mind", costs: "free-models" },
  { name: "photo", usage: "photo <description>", what: "an image, drawn now — aussi : image, tswira", costs: "free-models" },
  { name: "film", usage: "film <description>", what: "a film with a shot list — aussi : motion, video", costs: "free-models" },
  { name: "site", usage: "site <description>", what: "a real page, built now — aussi : app", costs: "free-models" },
  { name: "securite", usage: "securite <site>", what: "the security audit, in French — aussi : security", costs: "network" },
  { name: "corel", usage: "corel <description>", what: "says honestly what we can and cannot deliver as a vector file", costs: "nothing" },
  { name: "ask", usage: "ask <anything>", what: "the agent, with all 102 tools available — Darija, French, English", costs: "free-models" },
  { name: "audit", usage: "audit <site>", what: "a real security audit: headers, cookies, exposure, a grade", costs: "network" },
  { name: "seo", usage: "seo <site>", what: "SEO score, the fixes, the searches people type", costs: "network" },
  { name: "brain", usage: "brain <site>", what: "security + SEO + surface in one graded report", costs: "network" },
  { name: "content", usage: "content <idée> [--dry]", what: "one idea → six agents → thirty pieces", costs: "free-models" },
  { name: "diagram", usage: "diagram <site>", what: "any website as Mermaid + .drawio", costs: "network" },
  { name: "plan", usage: "plan chat rtx4090-24", what: "the local open-model plan: what fits, what it costs", costs: "nothing" },
  { name: "learn", usage: "learn <sujet>", what: "a real path across seven free curricula", costs: "free-models" },
  { name: "skill", usage: "skill <id>", what: "one of the 56 method briefs, printed whole", costs: "nothing" },
  { name: "cmd", usage: "cmd <mot>", what: "the shell command book: the command and the trap in it", costs: "nothing" },
  { name: "free", usage: "free <besoin>", what: "where to run it without paying, with the catch", costs: "nothing" },
  { name: "shell", usage: "shell docker git", what: "a .zshrc built for what you actually do", costs: "nothing" },
  { name: "devis", usage: "devis 1200 [remise%] [tva%]", what: "a real quote, TVA included", costs: "nothing" },
  { name: "prix", usage: "prix 87 60", what: "shelf price by quantity bracket", costs: "nothing" },
  { name: "split", usage: "split 1000 3", what: "split a payment without losing a centime", costs: "nothing" },
  { name: "ice", usage: "ice 001234567000012", what: "check a Moroccan ICE", costs: "nothing" },
  { name: "tools", usage: "tools", what: "the tools the agent can call, by what they are for", costs: "nothing" },
  { name: "nmap", usage: "nmap -p 22,80,443 host", what: "a real TCP port scan from here", costs: "network" },
  { name: "dig", usage: "dig vercel.com MX", what: "real DNS records", costs: "network" },
  { name: "curl", usage: "curl -I https://site.ma", what: "status, headers and redirects", costs: "network" },
  { name: "openssl", usage: "openssl s_client -connect host:443", what: "a real TLS handshake and certificate", costs: "network" },
  { name: "whois", usage: "whois site.ma", what: "registrar and expiry (RDAP)", costs: "network" },
  { name: "whoami", usage: "whoami", what: "who you are here, and what you have", costs: "nothing" },
  { name: "clear", usage: "clear", what: "empty the screen", costs: "nothing" },
];

const COMMAND_ALIASES: Record<string, string> = {
  "?": "help",
  man: "help",
  help: "help",
  quote: "devis",
  price: "prix",
  paiement: "split",
  sh: "cmd",
  zsh: "shell",
  mokh: "brain",
  sawb: "content",
  modellab: "plan",
  draw: "diagram",
  schema: "diagram",
  all: "ls",
  search: "find",
  offers: "services",
};

/** The command a word belongs to, so `find` can say "type this". */
export function commandFor(word: string): string | undefined {
  const key = word.toLowerCase();
  if (COMMANDS.some((command) => command.name === key)) return key;
  return COMMAND_ALIASES[key];
}

/* ── the catalog ──────────────────────────────────────────────────────────── */

let cached: Entry[] | null = null;

/** Everything, built from the real sources once per process. */
export function catalog(): Entry[] {
  if (cached) return cached;
  const out: Entry[] = [];

  for (const command of COMMANDS) {
    out.push({
      group: "command",
      id: command.name,
      label: command.aka?.length ? `${command.name} (${command.aka.join(", ")})` : command.name,
      what: command.what,
      run: command.usage,
    });
  }

  /* the six content rooms */
  for (const room of CONTENT_ROOMS) {
    out.push({
      group: "agent",
      id: room.id,
      label: `content · ${room.name}`,
      what: `${room.role} — ${room.makes}`,
      run: `content <idée>   (room: ${room.name})`,
      href: "/content",
      under: "content engine",
    });
  }
  /* the fifteen workers the loop can dispatch to */
  for (const worker of ROSTER) {
    out.push({
      group: "agent",
      id: worker.id,
      label: `worker · ${worker.name}`,
      what: worker.role,
      run: "agents",
      href: "/agents",
      under: "self-grading team",
    });
  }
  out.push({
    group: "agent",
    id: "graph",
    label: "graph · the agent team",
    what: "planner, researcher, worker, critic — a graph with checkpoints and a stop that waits for your yes",
    run: "ask <n'importe quoi>",
    href: "/agents",
    under: "self-grading team",
  });

  for (const tool of TOOLS) {
    out.push({ group: "tool", id: tool.name, label: tool.name, what: tool.description, run: `use ${tool.name} <ce que tu veux>` });
  }

  for (const skill of SKILLS) {
    const area = AREAS.find((entry) => entry.id === skill.area);
    out.push({
      group: "skill",
      id: skill.id,
      label: skill.name,
      what: skill.when,
      run: `skill ${skill.id}`,
      href: "/skills",
      under: area?.label,
    });
  }

  /* only the pages a visitor can open without an account: an index is a door, not a tease */
  const publicPlaces = PLACES.filter((place) => !place.admin);
  for (const place of publicPlaces) {
    const section = SECTIONS.find((entry) => entry.id === place.section);
    out.push({
      group: "page",
      id: place.href.replace(/^\//, "") || "home",
      label: place.label,
      what: place.desc,
      href: place.href,
      under: section?.label,
    });
  }

  for (const service of SERVICES) {
    out.push({
      group: "service",
      id: service.id,
      label: service.name,
      what: `${service.line} — ${priceLine(service)} · ${service.days}`,
      href: `/services#${service.id}`,
      run: "services",
      under: "paid",
    });
  }

  cached = out;
  return out;
}

export function countByGroup(): Record<Group, number> {
  const counts = { command: 0, agent: 0, tool: 0, skill: 0, page: 0, service: 0 } as Record<Group, number>;
  for (const entry of catalog()) counts[entry.group] += 1;
  return counts;
}

export function total(): number {
  return catalog().length;
}

/** Every group that matches a word the person typed (`tools`, `skills`, `pages`…). */
export function groupFor(word: string): Group | null {
  const key = word.toLowerCase().replace(/s$/, "");
  const map: Record<string, Group> = {
    command: "command",
    cmd: "command",
    agent: "agent",
    tool: "tool",
    skill: "skill",
    page: "page",
    service: "service",
    offer: "service",
    price: "service",
    outil: "tool",
    adawat: "tool",
    page_: "page",
  };
  return map[key] ?? null;
}

export function inGroup(group: Group): Entry[] {
  return catalog().filter((entry) => entry.group === group);
}

/** Search across every group: id, label and the one-line description, all of it lowercased once. */
export function search(word: string, limit = 20): Entry[] {
  const needle = word.trim().toLowerCase();
  if (!needle) return [];
  const scored: { entry: Entry; score: number }[] = [];
  for (const entry of catalog()) {
    const id = entry.id.toLowerCase();
    const label = entry.label.toLowerCase();
    const what = entry.what.toLowerCase();
    let score = 0;
    if (id === needle) score = 100;
    else if (label === needle) score = 90;
    else if (id.startsWith(needle)) score = 60;
    else if (label.startsWith(needle)) score = 55;
    else if (label.includes(needle)) score = 40;
    else if (id.includes(needle)) score = 35;
    else if (what.includes(needle)) score = 20;
    if (score) scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.group.localeCompare(b.entry.group))
    .slice(0, limit)
    .map((row) => row.entry);
}

/** Everything a single page of the terminal prints for `ls`. */
export function overview(): { group: Group; count: number; sample: string[] }[] {
  const groups: Group[] = ["command", "agent", "tool", "skill", "page", "service"];
  return groups.map((group) => {
    const entries = inGroup(group);
    return { group, count: entries.length, sample: entries.slice(0, 6).map((entry) => entry.label) };
  });
}
