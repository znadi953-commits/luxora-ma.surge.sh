import type { IconName } from "@/app-shell/icons";

/* One icon per tool, per brief and per kit project — decided by name, not sprinkled by hand.
 *
 * Three layers, in this order:
 *   1. an explicit row for an id we know (the 8 runnable tools, the 15 kit projects, the frequent
 *      briefs) — so the toolbox reads as eight different things at a glance;
 *   2. a rule, matched against id + label + area, so a tool or brief added tomorrow still gets a
 *      sensible mark the same day;
 *   3. a last resort, which is never nothing.
 *
 * Client-safe: icon names and patterns only. */

type Rule = { match: RegExp; icon: IconName };

/* ── the runnable tools in src/tools/catalog.ts ──────────────────────────────── */
const TOOL_ICONS: Record<string, IconName> = {
  sherlock: "user",
  domain: "globe",
  crawl: "text",
  http: "shield",
  media: "video",
  host: "router",
  run: "terminal",
  kit: "toolbox",
};

const TOOL_RULES: Rule[] = [
  { match: /sherlock|username|handle/i, icon: "user" },
  { match: /domain|dns|whois|subdomain/i, icon: "globe" },
  { match: /crawl|scrap|sitemap|html/i, icon: "text" },
  { match: /http|header|cookie|tls|cert/i, icon: "shield" },
  { match: /media|video|youtube|tiktok/i, icon: "video" },
  { match: /exif|image|photo/i, icon: "image" },
  { match: /nmap|port|scan|host|net/i, icon: "router" },
  { match: /reverse|elf|macho|wasm|apk|dex|binary/i, icon: "chip" },
  { match: /email|mail|smtp|dmarc/i, icon: "mail" },
  { match: /python|interpret|run|code|script/i, icon: "terminal" },
];

export function toolGlyph(tool: { id: string; name: string; group?: string }): IconName {
  const explicit = TOOL_ICONS[tool.id];
  if (explicit) return explicit;
  const haystack = `${tool.id} ${tool.name} ${tool.group ?? ""}`;
  return TOOL_RULES.find((rule) => rule.match.test(haystack))?.icon ?? "terminal";
}

const GROUP_GLYPH: Record<string, IconName> = {
  Recon: "search",
  Web: "globe",
  Network: "router",
  Media: "video",
  Local: "terminal",
};

export function groupGlyph(group: string): IconName {
  return GROUP_GLYPH[group] ?? "terminal";
}

/* ── the 15 projects of the local kit ───────────────────────────────────────── */
const KIT_ICONS: Record<string, IconName> = {
  comfyui: "image",
  localai: "chip",
  openinterpreter: "prompt",
  facefusion: "face",
  heretic: "sparkles",
  ruview: "satellite",
  spiderfoot: "search",
  metasploit: "shield",
  nmap: "router",
  wireshark: "radar",
  "yt-dlp": "footage",
  scrapy: "text",
  sherlock: "user",
  openclaw: "agent",
  "fmod-godot": "gamepad",
};

const KIT_RULES: Rule[] = [
  { match: /image|diffusion|comfy/i, icon: "image" },
  { match: /audio|fmod|sound|music/i, icon: "gamepad" },
  { match: /video|face|stream/i, icon: "video" },
  { match: /network|nmap|scan|host/i, icon: "router" },
  { match: /exploit|metasploit|security/i, icon: "shield" },
  { match: /scrap|crawl|page/i, icon: "text" },
  { match: /local|model|llm|ai/i, icon: "chip" },
];

/** A kit card's mark. `ok` icons only: the name is checked against the registry before use. */
export function kitGlyph(item: { id: string; name: string; what: string }, has: (name: string) => boolean): IconName {
  const explicit = KIT_ICONS[item.id];
  if (explicit && has(explicit)) return explicit;
  const hit = KIT_RULES.find((rule) => rule.match.test(`${item.id} ${item.name} ${item.what}`))?.icon;
  if (hit && has(hit)) return hit;
  return has("wrench") ? "wrench" : "terminal";
}

/* ── the skill briefs ───────────────────────────────────────────────────────── */
const SKILL_ICONS: Record<string, IconName> = {
  "startup-context": "map",
  "pitch-deck": "class",
  "fundraising-email": "mail",
  "cold-outreach": "send",
  "sales-script": "chat",
  "pricing": "card",
  "mvp-scoping": "box",
  "prd-writing": "file",
  "job-description": "user",
  "launch-plan": "bolt",
  "seo-basics": "seo",
  "web-wcag": "approve",
  "ios-hig": "face",
  "android-m3": "prompt",
  "dashboard-design": "database",
  "landing-page": "site",
  "design-directions": "sparkles",
  "design-craft": "image",
  "plan-first": "path",
  "systematic-debug": "wrench",
  "shell-craft": "command",
  "verify-before-done": "check",
  "security-audit": "shield",
  "code-review": "code",
  "security-review": "plug",
  "spec-first": "clip",
  "build-discipline": "chip",
  "study-vault": "library",
  "quiz-master": "study",
  "research-question": "search",
  "literature-matrix": "book",
  "method-design": "toolbox",
  "review-screen": "radar",
  "referee-report": "admin",
  "whole-source": "globe",
  "decision-panel": "flow",
  "campaign-calendar": "queue",
};

const SKILL_RULES: Rule[] = [
  { match: /pitch|deck|fundrais|investor/i, icon: "class" },
  { match: /sales|cold|outreach|email|mail|follow/i, icon: "mail" },
  { match: /hire|recruit|interview|job/i, icon: "user" },
  { match: /launch|pr|press|announce/i, icon: "bolt" },
  { match: /design|layout|colour|color|type|contrast|hig|wcag/i, icon: "image" },
  { match: /code|debug|refactor|test|review|build|spec|repo|shell/i, icon: "code" },
  { match: /learn|study|quiz|tutor|vault|memory/i, icon: "library" },
  { match: /research|paper|literature|source|citation|method/i, icon: "search" },
  { match: /seo|content|copy|blog|write/i, icon: "seo" },
  { match: /campaign|calendar|social|channel|post/i, icon: "queue" },
  { match: /decision|risk|trade|finance|price/i, icon: "card" },
  { match: /security|audit|scan|inject/i, icon: "shield" },
];

export function skillGlyph(skill: { id: string; name: string; area: string }): IconName {
  const explicit = SKILL_ICONS[skill.id];
  if (explicit) return explicit;
  const haystack = `${skill.id} ${skill.name} ${skill.area}`;
  return SKILL_RULES.find((rule) => rule.match.test(haystack))?.icon ?? "sparkles";
}

const AREA_GLYPH: Record<string, IconName> = {
  founder: "sparkles",
  design: "image",
  build: "chip",
  learn: "library",
  research: "search",
  arabic: "text",
  documents: "file",
};

export function areaGlyph(area: string): IconName {
  return AREA_GLYPH[area] ?? "sparkles";
}
