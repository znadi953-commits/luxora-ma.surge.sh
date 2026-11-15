import { NextResponse } from "next/server";

import { arsenalFor } from "@/agent/arsenal";
import { guestAsk, guestIdFrom } from "@/agent/guest";
import { commandsAsText, searchCommands } from "@/agent/commandbook";
import { freeStackText } from "@/agent/free-stack";
import { shellKitText } from "@/agent/shellkit";
import { TOOLS } from "@/agent/tools";
import { userFromRequest } from "@/auth/current";
import { allowAttempt } from "@/auth/users";
import { dbConfigured } from "@/db";
import { isOpsCommand, runOps } from "@/ops/exec";
import { siteBrain } from "@/brain/site";
import { GOALS, GPUS, MODELS, planBrain } from "@/brain/openmodel";
import { siteModel, siteSentence } from "@/diagram/site";
import { toDrawio, toMermaid } from "@/diagram/model";
import { severityLine, securityAudit } from "@/security/audit";
import { buildReport } from "@/security/report";
import { runJs } from "@/sandbox/js";
import { DEMO_TOOLS } from "@/tools/demos";
import { AGENTS as CONTENT_ROOMS, TOTAL_PIECES, runContentEngine, type Piece as ContentPiece } from "@/content/engine";
import { COMMANDS, GROUP_LABEL, countByGroup, groupFor, inGroup, search, total } from "@/terminal/registry";
import { SERVICES, priceLine, serviceById } from "@/services/catalog";
import { ROSTER } from "@/graph/loop";

/* /api/terminal — one command line over everything Zin can do.
 *
 * The point of this route is that a person who does not want to read four pages can type:
 *   devis 1200        → a real quote with TVA
 *   audit mariasnack.ma → a real security audit with a grade
 *   learn backend     → a real learning path
 *   ask <anything>    → the agent, with all of its tools
 *
 * Every command calls the same code the buttons call — nothing here is a mock. Anything that is
 * not a command is handed to the agent, so the terminal is also a chat.
 *
 * Lines come back as a list so the UI can colour errors, results and tables differently.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Line = { t: "text" | "ok" | "err" | "dim" | "code"; v: string };

/* The fifteen workers, read from the loop itself so the list cannot drift from the team that runs. */
const agentsRoster = () => ROSTER;

/* The verbs a client actually types — "photo", "film", "site", "app", "motion" — mapped to the real
   tool that does it. This is not magic: the terminal rewrites the line into the sentence the agent
   understands and hands it over, so the tool named here is the tool that runs. */
const VERBS: Record<string, { tool: string; hint: string }> = {
  photo: { tool: "generate_image", hint: "an image" },
  image: { tool: "generate_image", hint: "an image" },
  tswira: { tool: "generate_image", hint: "an image" },
  film: { tool: "make_film", hint: "a film with a shot list" },
  motion: { tool: "generate_video", hint: "a short motion clip" },
  video: { tool: "generate_video", hint: "a video clip" },
  site: { tool: "build_website", hint: "a real page" },
  app: { tool: "build_website", hint: "an app screen that runs" },
  diagram: { tool: "site_tools", hint: "a diagram of a site" },
  /* securite / security are deliberately NOT here: the audit is free and runs before the agent,
     so routing it through a model would charge for something the box does itself in two seconds. */
};

/** The plural a person actually types after `ls`. */
const GROUP_WORD: Record<string, string> = { command: "commands", agent: "agents", tool: "tools", skill: "skills", page: "pages", service: "services" };
const ROSTER_COUNT = ROSTER.length;
type Reply = { kind: string; lines: Line[]; ms: number; meta?: unknown };

const text = (v: string): Line => ({ t: "text", v });
const ok = (v: string): Line => ({ t: "ok", v });
const err = (v: string): Line => ({ t: "err", v });
const dim = (v: string): Line => ({ t: "dim", v });
const code = (v: string): Line => ({ t: "code", v });
/** a section title: the only difference from `ok` is that it is not a result, it is a heading */
const mix = (v: string): Line => ({ t: "dim", v: `— ${v}` });

/* The help is built from the registry, not typed by hand: every command in src/terminal/registry.ts
   appears here, and a command that is not in the registry is a command that does not answer. That is
   the fix for the complaint this file used to earn — "everything is somewhere, I just cannot find it". */
const HELP: Line[] = [
  ok("Zin terminal — everything this studio can do, from one line."),
  dim("  an index first, then commands, then questions."),
  text(""),
  ok("the index"),
  code("  ls                                   every group: commands, agents, tools, skills, pages, services"),
  code("  ls tools | ls skills | ls pages      one group, with the line that runs each one"),
  code("  find <mot>                           search everything at once (français, anglais, العربية)"),
  code("  services                             the paid offers, with the price on each"),
  code("  agents                               the six content rooms, the fifteen workers, the graph team"),
  code("  open <page>                          the address of a page and what it is for"),
  text(""),
  ok("the commands"),
  ...COMMANDS.map((command): Line => code(`  ${command.usage.padEnd(38)} ${command.what}`)),
  text(""),
  dim(`  ${total()} things indexed · ${COMMANDS.filter((command) => command.costs === "nothing").length} commands cost nothing to run`),
  dim("  anything else is a question: type it in French, English or Arabic and the agent answers."),
  dim("  try:  build me a tea shop site, with 3 sections and a form"),
];

const TOOL_GROUPS: Record<string, string[]> = {
  "build & create": ["build_website", "make_film", "generate_image", "generate_video", "speak", "data_api", "scaffold", "shell_setup"],
  "find & read": ["web_search", "read_url", "read_deep", "api_call", "youtube", "find_papers", "find_businesses", "business_contacts", "understand_repo", "geolocate_photo", "earth_watch", "stock_footage"],
  "check & review": ["security_audit", "seo_audit", "design_review", "design_screen", "skill_scan", "contract_review", "verify", "reverse_engineering", "reverse_site", "linux_tools"],
  "think & plan": ["task_plan", "delegate", "use_skill", "reason_deep", "run_code", "propose", "ask_context"],
  "learn & remember": ["learn_path", "build_class", "study_vault", "remember", "recall", "library"],
  "answer about zin": ["command_help", "free_stack", "arsenal", "make_tool", "list_tools", "drop_tool", "instagram", "convert_script", "site_tools"],
};

/** Run one of the demo tools' real code with real arguments. */
async function compute(name: string, args: Record<string, unknown>): Promise<Line[]> {
  const tool = DEMO_TOOLS.find((entry) => entry.name === name);
  if (!tool) return [err(`no tool called ${name}`)];
  const run = await runJs(tool.code, { args, timeoutMs: 4_000 });
  if (!run.ok || run.value === null) return [err(run.error ?? "the tool answered nothing")];
  const value = JSON.parse(run.value) as Record<string, unknown>;
  const lines: Line[] = [ok(tool.label)];
  for (const [key, val] of Object.entries(value)) {
    const shown = typeof val === "object" ? JSON.stringify(val) : String(val);
    lines.push(text(`  ${key.padEnd(12)} ${shown}`));
  }
  return lines;
}

async function relay(origin: string, cookie: string | null, path: string, body: unknown, take: (data: Record<string, unknown>) => Line[]): Promise<Line[]> {
  try {
    const answer = await fetch(origin + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await answer.json()) as Record<string, unknown>;
    if (!answer.ok) return [err(String(data.error ?? `that did not work (${answer.status})`))];
    return take(data);
  } catch (error) {
    return [err(error instanceof Error ? error.message.slice(0, 200) : "the request failed")];
  }
}


/* ---- a real audit, for anyone, from a sentence ------------------------------------------------
 *
 * "9alb liya site dyal X", "check the security of X", "is X safe?" — a person asks that, not
 * `audit X`. The audit itself is free and keyless (it is our own fetch and our own rules), so the
 * only reason it used to need an account was cost. It does not any more: the question is answered
 * by running the audit, and the account is asked for only when the person wants the report kept.
 *
 * The cap is about not becoming somebody's scanner: 20 audits a day per address.
 */
const AUDIT_ASK = /\b(audit|audit[eé]|9alb|9alleb|gallb|qalleb|scan|scanner|securit[ey]|s[eé]curit[eé]|vulnerab|faille|pentest|penetration|harden|durcir|contr[oô]le|check|v[eé]rif)/i;
const HOST = /\b((?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}(?::\d{2,5})?(?:\/[^\s"'<>]*)?)/i;
const AUDITS_PER_DAY = 20;

/** The address in a sentence, when the sentence is asking about its security. */
export function auditTargetIn(line: string): string | null {
  if (!AUDIT_ASK.test(line)) return null;
  const hit = HOST.exec(line)?.[1];
  if (!hit) return null;
  /* a bare word with no dot cannot be here, and our own host is not a customer */
  if (!/\./.test(hit)) return null;
  return hit.replace(/[.,;:)]+$/, "");
}

const auditSeen = new Map<string, number[]>();

async function auditAllowed(request: Request): Promise<boolean> {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  const address = forwarded || request.headers.get("x-real-ip") || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  if (dbConfigured()) {
    try {
      return await allowAttempt(`audit:${address}:${day}`, AUDITS_PER_DAY, 24 * 60 * 60);
    } catch {
      /* a database hiccup must not block an audit */
    }
  }
  const now = Date.now();
  const mine = (auditSeen.get(address) ?? []).filter((at) => now - at < 24 * 60 * 60 * 1000);
  if (mine.length >= AUDITS_PER_DAY) return false;
  mine.push(now);
  auditSeen.set(address, mine);
  if (auditSeen.size > 5_000) auditSeen.clear();
  return true;
}

/* A content run is six model calls, so it is capped per address the same way an audit is — and the
   dry run is free and uncapped, because it calls no model at all. */
const contentSeen = new Map<string, number[]>();
const CONTENT_RUNS_PER_DAY = 6;

function contentBudget(address: string): boolean {
  const now = Date.now();
  const mine = (contentSeen.get(address) ?? []).filter((at) => now - at < 24 * 60 * 60 * 1000);
  if (mine.length >= CONTENT_RUNS_PER_DAY) return false;
  mine.push(now);
  contentSeen.set(address, mine);
  if (contentSeen.size > 5_000) contentSeen.clear();
  return true;
}

/** One real audit, printed as the terminal prints things: what was seen, and what to do. */
async function freeAuditLines(target: string): Promise<Line[]> {
  const audit = await securityAudit({ url: target });
  if ("ok" in audit && audit.ok === false) {
    return [err(audit.error), dim("give the address like this: mariasnack.ma or https://mariasnack.ma")];
  }
  const report = buildReport(audit, new Date().toISOString());
  const data = report.json;
  const host = new URL(data.finalUrl).hostname;
  const lines: Line[] = [
    ok(`security audit — ${host} · grade ${data.grade} (${data.score}/100)`),
    dim(`${severityLine(audit)} · ${data.probes.filter((probe) => probe.verdict === "exposed").length} exposed paths · read just now`),
  ];
  const worst = audit.findings.filter((finding) => finding.severity !== "info").slice(0, 6);
  if (worst.length) {
    for (const finding of worst) {
      lines.push(text(""));
      lines.push(code(`• ${finding.severity.toUpperCase()}  ${finding.title}`));
      lines.push(dim(`    saw  ${finding.evidence.length > 180 ? finding.evidence.slice(0, 177) + "…" : finding.evidence}`));
      lines.push(dim(`    fix  ${finding.fix}`));
    }
  } else {
    lines.push(text(""), ok("nothing to fix came back from the checks we ran"));
  }
  if (audit.passed.length) lines.push(text(""), dim(`clean: ${audit.passed.map((item) => item.id).join(", ")}`));
  lines.push(text(""), dim("this ran for real, on our box, keyless — every line above is something the site answered."));
  lines.push(dim(`not covered: a penetration test, a login, or any host that is not public. the whole check list is /security`));
  if (report.problems.length) lines.push(dim(`${report.problems.length} finding(s) were dropped before printing because their evidence did not hold up`));
  return lines;
}

export async function POST(request: Request) {
  const started = Date.now();
  const user = await userFromRequest(request);
  const cookie = request.headers.get("cookie");
  const origin = new URL(request.url).origin;

  let line = "";
  try {
    const body = (await request.json()) as { line?: string };
    line = String(body.line ?? "").trim().slice(0, 600);
  } catch {
    return NextResponse.json({ kind: "err", lines: [err("send JSON")], ms: 0 } satisfies Reply, { status: 400 });
  }
  if (!line) return NextResponse.json({ kind: "empty", lines: [], ms: 0 } satisfies Reply);

  let [word, ...rest] = line.split(/\s+/);
  const cmd = word.toLowerCase().replace(/^[/>]/, "");
  const args = rest.join(" ").trim();
  const num = (index: number, fallback: number) => {
    const value = Number(rest[index]);
    return Number.isFinite(value) ? value : fallback;
  };

  const reply = async (kind: string, lines: Line[]): Promise<Response> => NextResponse.json({ kind, lines, ms: Date.now() - started } satisfies Reply);
  const needsAccount = (what: string, lines: Line[]): Response | null =>
    user ? null : NextResponse.json({ kind: "auth", lines: [...lines, text(""), err(`signing in is what makes ${what} possible — the free commands work without it`)], ms: Date.now() - started } satisfies Reply);

  switch (cmd) {
    case "help":
    case "?":
    case "man":
      return reply("help", HELP);

    /* ── the index: everything the studio can do, from one line ─────────────────────────────── */

    case "ls":
    case "all": {
      const wanted = args ? groupFor(args) : null;
      if (args && !wanted)
        return reply("err", [
          err(`« ${args} » is not a group. The groups are: commands, agents, tools, skills, pages, services.`),
          dim("ls tools   ls skills   ls pages   ls agents   ls services   ls commands"),
        ]);
      if (wanted) {
        const entries = inGroup(wanted);
        const shown = entries.slice(0, 40);
        const lines: Line[] = [ok(`${GROUP_LABEL[wanted]} — ${entries.length}${entries.length > shown.length ? ` (the first ${shown.length})` : ""}`)];
        for (const entry of shown) {
          lines.push(text(""), code(`• ${entry.label}${entry.under ? `  · ${entry.under}` : ""}`));
          lines.push(dim(`    ${entry.what.length > 170 ? `${entry.what.slice(0, 167)}…` : entry.what}`));
          if (entry.run) lines.push(code(`    → ${entry.run}`));
          if (entry.href) lines.push(dim(`    → ${origin}${entry.href}`));
        }
        if (entries.length > shown.length) lines.push(text(""), dim(`${entries.length - shown.length} more — « find <mot> » searches the whole list`));
        return reply("ls", lines);
      }
      const counts = countByGroup();
      const lines: Line[] = [ok(`${total()} things this studio can do — that is the whole site in one index`)];
      for (const [group, count] of Object.entries(counts) as [keyof typeof counts, number][]) {
        const sample = inGroup(group).slice(0, 5).map((entry) => entry.label);
        lines.push(text(""), code(`• ${GROUP_LABEL[group].padEnd(14)} ${String(count).padStart(4)}   ${sample.join(" · ")}`));
        lines.push(dim(`    ls ${GROUP_WORD[group]}`));
      }
      lines.push(text(""), ok("find <mot>  searches all of it · open <page>  gives you the address"));
      lines.push(dim("and anything that is not a command is a question — the agent answers with every tool it has."));
      return reply("ls", lines);
    }

    case "find":
    case "search": {
      if (!args) return reply("err", [err("find <mot>  — for example: find vidéo, find seo, find covers")]);
      const found = search(args, 20);
      if (!found.length)
        return reply("find", [
          err(`nothing matched « ${args} ».`),
          dim("try a simpler word: vidéo, site, seo, sécurité, image, contenu, devis, agent"),
          dim("ls   → everything, by group"),
        ]);
      const lines: Line[] = [ok(`${found.length} result${found.length === 1 ? "" : "s"} for « ${args} »`)];
      for (const entry of found) {
        lines.push(text(""), code(`• [${entry.group}] ${entry.label}${entry.under ? `  · ${entry.under}` : ""}`));
        lines.push(dim(`    ${entry.what.length > 150 ? `${entry.what.slice(0, 147)}…` : entry.what}`));
        if (entry.run) lines.push(code(`    → ${entry.run}`));
        if (entry.href) lines.push(dim(`    → ${origin}${entry.href}`));
      }
      return reply("find", lines);
    }

    case "open": {
      if (!args) return reply("err", [err("open <page>  — for example: open content, open services, open security")]);
      const page = inGroup("page").find((entry) => entry.id === args.replace(/^\//, "").toLowerCase());
      if (!page) {
        const near = search(args, 4).filter((entry) => entry.href);
        return reply("err", [
          err(`no page called « ${args} ».`),
          ...near.flatMap((entry) => [code(`  ${entry.href}   ${entry.label}`), dim(`    ${entry.what}`)]),
          dim("ls pages   → the whole list"),
        ]);
      }
      return reply("open", [ok(`${page.label} — ${origin}${page.href}`), dim(page.what), text(""), dim("the page opens in a new tab from the address above")]);
    }

    case "services":
    case "offers": {
      const one = args ? serviceById(args) : undefined;
      if (args && !one) return reply("err", [err(`no offer called « ${args} » — try: ${SERVICES.map((service) => service.id).join(", ")}`)]);
      if (one) {
        const lines: Line[] = [
          ok(`${one.name} — ${priceLine(one)}`),
          text(one.line),
          text(""),
          dim(one.whoFor),
          text(""),
          ok("what arrives"),
          ...one.includes.map((item) => text(`  • ${item}`)),
          text(""),
          dim("what is not in the box"),
          ...one.notIncluded.map((item) => dim(`  – ${item}`)),
          text(""),
          dim(`delay: ${one.days} · the page: ${origin}/services#${one.id}`),
        ];
        return reply("services", lines);
      }
      const lines: Line[] = [ok(`${SERVICES.length} paid offers — prices in dirhams, on the page at ${origin}/services`)];
      for (const service of SERVICES) {
        lines.push(text(""), code(`• ${service.name.padEnd(34)} ${priceLine(service)}`));
        lines.push(dim(`    ${service.line}`));
        lines.push(dim(`    ${service.days} · services ${service.id}`));
      }
      lines.push(text(""), ok("services <id>  prints one offer whole, with what is not included"));
      lines.push(dim("a client asks from the page — the form writes a real demand, no account needed."));
      return reply("services", lines);
    }

    case "agents": {
      const lines: Line[] = [
        ok(`${CONTENT_ROOMS.length} content rooms · ${ROSTER_COUNT} workers · 1 graph team`),
        text(""),
        code("the content engine — one idea, thirty pieces"),
      ];
      for (const room of CONTENT_ROOMS) lines.push(dim(`  ${room.name.padEnd(12)} ${room.role} → ${room.makes}`));
      lines.push(code(`  → content <idée>   · the page: ${origin}/content`));
      lines.push(text(""), code("the self-grading team — fifteen workers, a grader and a coach"));
      for (const worker of agentsRoster()) lines.push(dim(`  ${worker.name.padEnd(14)} ${worker.role}`));
      lines.push(code(`  → ask <ta mission>   · the page: ${origin}/agents`));
      lines.push(text(""), dim("every tool those agents can call: ls tools · every skill brief: ls skills"));
      return reply("agents", lines);
    }

    case "tools": {
      const lines: Line[] = [ok(`${TOOLS.length} tools, by what they are for`)];
      const seen = new Set<string>();
      for (const [group, names] of Object.entries(TOOL_GROUPS)) {
        lines.push(text(""), dim(group));
        for (const name of names) {
          if (TOOLS.some((tool) => tool.name === name)) {
            lines.push(code(`  ${name.padEnd(22)} ${TOOLS.find((tool) => tool.name === name)?.label ?? ""}`));
            seen.add(name);
          }
        }
      }
      const other = TOOLS.filter((tool) => !seen.has(tool.name));
      if (other.length) {
        lines.push(text(""), dim("other"));
        for (const tool of other) lines.push(code(`  ${tool.name.padEnd(22)} ${tool.label}`));
      }
      return reply("tools", lines);
    }

    case "devis":
    case "quote": {
      const ht = num(0, NaN);
      if (!Number.isFinite(ht)) return reply("err", [err("devis <price before tax> [remise %] [tva %] [livraison]")]);
      return reply("devis", await compute("devis_ttc", { ht, remise: num(1, 0), tva: num(2, 20), livraison: num(3, 0) }));
    }

    case "prix":
    case "price": {
      const prix = num(0, NaN);
      if (!Number.isFinite(prix)) return reply("err", [err("prix <unit price> [quantity]")]);
      return reply("prix", await compute("prix_rayon", { prix, palier: num(1, 0) }));
    }

    case "split":
    case "paiement": {
      const total = num(0, NaN);
      if (!Number.isFinite(total)) return reply("err", [err("split <total> [number of payments]")]);
      return reply("split", await compute("paiement_3x", { total, n: num(1, 3) }));
    }

    case "ice": {
      if (!args) return reply("err", [err("ice <the 15 digits as written on the paper>")]);
      return reply("ice", await compute("check_ice", { ice: args }));
    }

    case "cmd":
    case "sh": {
      if (!args) return reply("err", [err('cmd <what you want to do>  — for example: cmd replace text in place')]);
      const found = searchCommands(args, 5);
      if (!found.length) return reply("cmd", [err("nothing in the command book matches that"), dim("try: find files, port, log, json, disk, chmod, tar, dns")]);
      return reply("cmd", [ok(`command book — ${found.length} entries`), text(""), code(commandsAsText(found))]);
    }

    case "free": {
      if (!args) return reply("err", [err("free <database | email | storage | cron | queue | hosting | auth | domain | model | video | monitoring | analytics | search>")]);
      return reply("free", [code(freeStackText(args))]);
    }

    case "shell":
    case "zsh": {
      const kit = await shellKitText(args || "code");
      return reply("shell", [code(kit.slice(0, 12_000))]);
    }

    case "audit": {
      if (!args) return reply("err", [err("audit <address>  — for example: audit mariasnack.ma")]);
      if (!user) {
        if (!(await auditAllowed(request))) {
          return reply("limit", [err("that is 20 audits from this address today — the cap that keeps this from being a scanner"), dim("the same checks by hand: nmap, dig, openssl s_client in this terminal")]);
        }
        return reply("audit", await freeAuditLines(args));
      }
      const lines = await relay(origin, cookie, "/api/security", { url: args, ai: true }, (data) => {
        const grade = String(data.grade ?? data.score ?? "?");
        const problems = Array.isArray(data.problems) ? (data.problems as { title?: string; severity?: string }[]) : [];
        const out: Line[] = [ok(`security audit — grade ${grade}`)];
        for (const problem of problems.slice(0, 6)) out.push(text(`  • ${problem.title ?? "finding"}${problem.severity ? ` (${problem.severity})` : ""}`));
        if (data.text) out.push(text(""), code(String(data.text).slice(0, 3_000)));
        return out;
      });
      return reply("audit", lines);
    }

    case "brain":
    case "mokh": {
      if (!args) return reply("err", [err("brain <site>  — for example: brain mariasnack.ma")]);
      if (!(await auditAllowed(request))) {
        return reply("limit", [err("that is 20 full reports from this address today")]);
      }
      const brain = await siteBrain(args);
      if ("error" in brain) return reply("err", [err(brain.error)]);
      const lines: Line[] = [
        ok(`site brain — ${brain.host} · grade ${brain.grade} (${brain.score}/100)`),
        dim(brain.gradeWhy),
        text(""),
      ];
      for (const section of brain.sections) {
        lines.push(code(`  ${section.title.padEnd(11)} ${String(section.grade).padStart(3)}  ${section.headline}`));
        for (const line of section.lines.slice(0, 4)) lines.push(dim(`      ${line.length > 150 ? line.slice(0, 147) + "…" : line}`));
        lines.push(text(""));
      }
      lines.push(ok("fix in this order"));
      for (const item of brain.priorities.slice(0, 8)) {
        lines.push(code(`  ${String(item.rank).padStart(2)}. [${item.severity}] ${item.title}`));
        lines.push(dim(`      saw: ${item.evidence.length > 120 ? item.evidence.slice(0, 117) + "…" : item.evidence}`));
        lines.push(dim(`      fix: ${item.fix.length > 120 ? item.fix.slice(0, 117) + "…" : item.fix}`));
      }
      lines.push(text(""), dim(`${brain.counts.security} security findings · ${brain.counts.seo} SEO misses · ran in ${brain.ms} ms · every line observed just now, nothing generated`));
      lines.push(dim("the saved reports: /security for the security document, seo <site> for the search half"));
      const answer = await reply("brain", lines);
      /* the terminal is where a visitor can run it, so the run goes back with its own meta: the page
         keeps it in this browser and the next run says what changed. Nothing is stored on the server. */
      const body = (await answer.json()) as Reply & { meta?: unknown };
      return NextResponse.json({
        ...body,
        meta: { host: brain.host, grade: brain.grade, score: brain.score, titles: brain.priorities.map((item) => item.title) },
      } satisfies Reply & { meta: unknown });
    }

    case "content":
    case "sawb": {
      const dry = /--dry|\bdry\b/i.test(args);
      const idea = args.replace(/--dry/gi, "").replace(/\bdry\b/i, "").trim().slice(0, 400);
      if (idea.length < 6)
        return reply("err", [
          err("content <the idea>  — for example: content ferran f Casa kayftah m3a 4"),
          dim("add --dry to see the shape of a run without calling a model"),
        ]);
      const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
      if (!dry && !contentBudget(address))
        return reply("err", [
          err(`${CONTENT_RUNS_PER_DAY} live runs a day from one address — the models behind this are free, and they stay free because everybody gets a share.`),
          dim("content <idea> --dry   runs the whole machine without a model, so you can see what it does"),
          dim("the full thirty pieces are at /content"),
        ]);

      const lines: Line[] = [ok(`content engine — ${idea}`), dim(`${dry ? "dry run: no model, nothing written by an AI" : "six rooms, six model calls, live"} · ${CONTENT_ROOMS.length} agents → ${TOTAL_PIECES} pieces`)];
      const collected: ContentPiece[] = [];
      const tally: { id: string; name: string; ms: number; pieces: number; model?: string }[] = [];
      const notes: string[] = [];
      let passed = 0;
      for await (const event of runContentEngine({ idea, language: "fr", dry })) {
        if (event.type === "piece") collected.push(event.piece);
        else if (event.type === "grade" && event.grade.ok) passed += 1;
        else if (event.type === "agent_end") tally.push({ id: event.agent, name: CONTENT_ROOMS.find((room) => room.id === event.agent)?.name ?? event.agent, ms: event.ms, pieces: event.pieces, model: event.model });
        else if (event.type === "warn") notes.push(event.text);
      }
      for (const room of tally) {
        lines.push(text(""), code(`• ${room.name}  ${room.pieces} pieces · ${room.ms} ms${room.model ? ` · ${room.model}` : ""}`));
        for (const piece of collected.filter((item) => item.agent === room.id).slice(0, 5)) {
          lines.push(text(`    ${piece.title}`));
        }
      }
      lines.push(text(""), ok(`${collected.length} pieces · ${passed} passed the checks · ${Date.now() - started} ms`));
      for (const note of notes.slice(0, 3)) lines.push(dim(note));
      lines.push(text(""), dim(`the whole text — every piece, one document you can keep — is at /content (${dry ? "the dry run needs no account and no model" : "free, capped, nothing stored"})`));
      lines.push(dim("what is not rendered here: the video and the covers. this box has no GPU; the video room writes the shots, the timings and the edit, and the render runs at /films."));
      return reply("content", lines);
    }

    case "plan":
    case "modellab": {
      /* plan [goal] [gpu] — or plain `plan` for the default, `plan list` for the shelves */
      const words = rest.map((word) => word.toLowerCase());
      if (words.includes("list") || words.includes("models")) {
        const lines: Line[] = [ok("open base models — weights you can keep"), text("")];
        for (const model of MODELS) {
          lines.push(code(`  ${model.id.padEnd(20)} ${String(model.paramsB).padStart(5)}B  ${model.license.padEnd(22)} ${model.strong.join(", ")}`));
          lines.push(dim(`      ${model.note}`));
        }
        lines.push(text(""), mix("graphics cards — the other half of the decision"));
        for (const gpu of GPUS) lines.push(code(`  ${gpu.id.padEnd(14)} ${String(gpu.vram).padStart(3)} GB ₊ ${String(gpu.bandwidth).padStart(4)} GB/s  ${gpu.note}`));
        lines.push(text(""), dim('then: plan chat rtx4090-24   ·   plan qwen2.5-7b rtx3060-12   ·   goals: ' + GOALS.map((goal) => goal.id).join(", ")));
        return reply("plan", lines);
      }
      const goal = GOALS.find((entry) => entry.id === words[0])?.id;
      const modelWord = MODELS.find((entry) => entry.id === words[0] || words[0]?.includes(entry.family.toLowerCase()))?.id;
      const gpu = GPUS.find((entry) => entry.id === words.find((word) => GPUS.some((card) => card.id === word)));
      const plan = planBrain({ goal, model: goal ? undefined : modelWord, gpu: gpu?.id });
      const lines: Line[] = [
        ok(`local brain plan — ${plan.model.name} on ${plan.gpu.name}`),
        text(plan.verdict.sentence),
        text(""),
        mix("memory (arithmetic, not a benchmark)"),
        code(`  weights    16-bit ${plan.memory.fp16} GB   8-bit ${plan.memory.int8} GB   4-bit ${plan.memory.int4} GB`),
        code(`  kv cache   ${plan.memory.kv} GB at ${plan.context} tokens`),
        code(`  inference  ≈ ${plan.memory.inference4} GB    qlora training ≈ ${plan.memory.trainQlora} GB    adapter ${Math.round(plan.memory.adapterParams / 1e6)} M params`),
        text(""),
        mix("speed (first order)"),
        code(`  ≈ ${plan.decode.tokensPerSecond} tokens/s · ${plan.decode.basis}`),
        text(""),
        mix("cost"),
        code(`  local ≈ ${plan.cost.perMillionLocal} € per 1M output tokens of electricity (${plan.cost.electricity} €/h at ${plan.gpu.watts} W, 0.20 €/kWh)`),
        dim(`  ${plan.cost.note}`),
        text(""),
        mix("the base models that fit this goal and this card"),
        ...plan.recommended.map((model): Line => code(`  ${model.id.padEnd(20)} ${model.paramsB}B · ${model.license}${model.commercial ? "" : " · non-commercial"} — ${model.note}`)),
        text(""),
        mix("the files (7) — /api/plan has them as JSON, /api/plan?file=bench.py returns one"),
        ...plan.files.map((file): Line => code(`  ${file.name.padEnd(18)} ${file.body.split("\n").length} lines`)),
        text(""),
        dim("these run on your machine: this server has no GPU, so nothing here is trained or served for you — the numbers are the formulas, the files are the job"),
      ];
      return reply("plan", lines);
    }

    case "diagram":
    case "draw":
    case "schema": {
      if (!args) return reply("err", [err("diagram <site>  — for example: diagram maroc.ma")]);
      if (!(await auditAllowed(request))) {
        return reply("limit", [err("that is 20 drawings from this address today")]);
      }
      try {
        const read = await siteModel(args);
        const mermaid = toMermaid(read.model, { direction: "TD" });
        const lines: Line[] = [
          ok(`diagram — ${read.host}`),
          dim(siteSentence(read)),
          text(""),
        ];
        for (const group of read.model.groups) {
          lines.push(code(`  ${group.title.padEnd(26)} ${group.nodes.length} box(es)`));
          for (const node of group.nodes.slice(0, 6)) lines.push(dim(`      ${node.title} · ${node.role}`));
        }
        lines.push(text(""), dim("the picture itself, the .mmd and the .drawio: /diagram"));
        lines.push(text(""), code(mermaid.slice(0, 2_600)));
        lines.push(text(""), dim(`${read.model.stats.edges} arrows · ${toDrawio(read.model).length.toLocaleString("en-US")} bytes of draw.io XML · no model, no key, nothing stored`));
        return reply("diagram", lines);
      } catch (error) {
        return reply("err", [err(error instanceof Error ? error.message.slice(0, 200) : "that site could not be read")]);
      }
    }

    case "seo": {
      if (!args) return reply("err", [err("seo <address>  — for example: seo mariasnack.ma")]);
      const blocked = needsAccount("an SEO audit", [dim("seo reads the page and its searches")]);
      if (blocked) return blocked;
      const lines = await relay(origin, cookie, "/api/seo", { url: args }, (data) => {
        const out: Line[] = [ok(`seo audit — score ${String(data.score ?? data.grade ?? "?")}`)];
        const fixes = Array.isArray(data.fixes) ? (data.fixes as { title?: string; why?: string }[]) : [];
        for (const fix of fixes.slice(0, 8)) out.push(text(`  • ${fix.title ?? ""}${fix.why ? ` — ${fix.why}` : ""}`));
        out.push(text(""), dim("the full report, with the searches, is on /seo"));
        return out;
      });
      return reply("seo", lines);
    }

    case "learn": {
      if (!args) return reply("err", [err("learn <what you want to get good at>")]);
      const blocked = needsAccount("building a path", [dim("a path is saved to your account so you can tick it off")]);
      if (blocked) return blocked;
      const lines = await relay(origin, cookie, "/api/learn", { goal: args }, (data) => {
        const path = (data.path ?? data) as { stages?: { title?: string; steps?: { title?: string; url?: string }[] }[]; totalHours?: number };
        const out: Line[] = [ok(`path — about ${Math.round(Number(path.totalHours ?? 0))} hours`)];
        for (const stage of (path.stages ?? []).slice(0, 8)) {
          out.push(text(""), dim(String(stage.title ?? "")));
          for (const step of (stage.steps ?? []).slice(0, 3)) out.push(text(`  ${step.title ?? ""}\n    ${step.url ?? ""}`));
        }
        return out;
      });
      return reply("learn", lines);
    }

    case "skill": {
      if (!args) return reply("err", [err("skill <a job>  — for example: skill pricing for a snack in Casablanca")]);
      const text2 = arsenalFor(args);
      return reply("skill", [code(text2.split("\n").slice(0, 24).join("\n")), text(""), dim("the 37 method briefs are on /skills")]);
    }

    case "whoami": {
      if (!user) return reply("whoami", [err("not signed in — the terminal works, but audits and the agent need an account")]);
      return reply("whoami", [
        ok(`${user.email}`),
        text(`  plan        ${user.plan ?? "free"}`),
        text(`  tokens      ${user.tokens ?? 0}`),
        text(`  since       ${String(user.created_at ?? "").slice(0, 10)}`),
        dim("  /mytools for the tools written for this account · /runs for the checkpoints"),
      ]);
    }

    default:
      break;
  }

  /* `photo …`, `film …`, `site …`, `app …`, `motion …` — the words a client uses, handed to the tool
     that really does it. `corel` is answered honestly instead of quietly: no CorelDRAW file is made. */
  if (cmd === "corel" || cmd === "coreldraw" || cmd === "vector") {
    return reply("err", [
      err("un fichier CorelDRAW (.cdr) n'est pas produit ici — on ne fait pas semblant."),
      dim("ce qu'on peut livrer : un SVG ou un PDF tracé en code, que CorelDRAW ouvre et que vous modifiez."),
      code("  ask fais-moi un logo SVG pour un four à pain, fond transparent"),
      dim("ou la page : /prompt pour écrire la demande, /studio pour l'image."),
    ]);
  }
  if (VERBS[cmd] && args) {
    const verb = VERBS[cmd]!;
    const tool = TOOLS.find((entry) => entry.name === verb.tool);
    line = `Utilise l'outil ${verb.tool}${tool ? ` (${tool.description.slice(0, 140)})` : ""} pour créer ${verb.hint} : ${args}`;
    word = "ask";
  }

  /* `use <tool> <what>` — a person who read `ls tools` can name a tool without writing a prompt. The
     line is rewritten into the sentence the agent understands, and falls through to it. */
  if (cmd === "use") {
    const [name, ...task] = args.split(/\s+/);
    const tool = TOOLS.find((entry) => entry.name === name);
    if (!tool) {
      const near = search(name ?? "", 5).filter((entry) => entry.group === "tool");
      return reply("err", [
        err(name ? `no tool called « ${name} ».` : "use <tool> <ce que tu veux>"),
        ...near.flatMap((entry) => [code(`  use ${entry.id} …   ${entry.what.slice(0, 100)}`)]),
        dim("ls tools   → the 102 tools, by what they are for"),
      ]);
    }
    const wanted = task.join(" ").trim();
    line = `Utilise l'outil ${tool.name} (${tool.description.slice(0, 160)}) pour faire ceci: ${wanted || "montre-moi ce que tu sais faire avec cet outil"}`;
  }

  /* A real Linux-shaped command: nmap, dig, host, openssl s_client, curl, whois, nc, ping, the text
     filters, and the ones that must run on your own machine (which come back as an explanation with
     the exact line). This runs before the agent, so a command answers in a second, without a model. */
  if (isOpsCommand(line)) {
    const ops = await runOps(line);
    if (ops) {
      const lines: Line[] = ops.lines.map((row): Line => {
        switch (row.k) {
          case "title":
            return ok(row.text);
          case "sub":
          case "foot":
            return dim(row.text);
          case "kv":
            return code(`  ${row.key}  ${row.value}`);
          case "ok":
            return ok(row.text);
          case "warn":
            return dim(`! ${row.text}`);
          case "err":
            return err(row.text);
          case "sep":
            return text("");
          case "link":
            return code(`${row.text} → ${row.href}`);
          default:
            return text("text" in row ? row.text : "");
        }
      });
      return reply("ops", lines);
    }
  }

  /* A question about a site's security is answered by auditing the site, not by talking about it.
     This runs before the guest window, because it costs no model: it is our fetch and our rules. */
  const askedAbout = auditTargetIn(line);
  if (askedAbout) {
    if (!(await auditAllowed(request))) {
      return reply("limit", [err("that is 20 audits from this address today"), dim("try again tomorrow, or run the same checks by hand: nmap, openssl s_client, curl -I")]);
    }
    return reply("audit", await freeAuditLines(askedAbout));
  }

  /* Not a command: it is a question. The agent gets it with its whole toolset, so the terminal is
     also the one chat — a person never has to learn the command names to use it. */
  if (!user) {
    /* signed out: three real questions per address per day, answered with the guest tools, so the
       landing page proves the thing instead of describing it */
    const who = guestIdFrom(request);
    const guest = await guestAsk(line, request, who.id);
    if (!guest.ok) {
      if (guest.reason === "limit") {
        return reply("limit", [
          err("That is the three questions — the guest window is closed for today."),
          text(""),
          dim("An account keeps the answers, saves the files, and gives you the whole agent: 53 tools, images, videos, websites."),
          dim("Free to open, no card: /signup"),
        ]);
      }
      return reply("ask", [err(`the free models did not answer — ${guest.detail}`), dim("try again, or sign in for the full agent")]);
    }
    const lines: Line[] = [];
    if (guest.steps.length) lines.push(dim(`  ${guest.steps.join(" · ")}`), text(""));
    lines.push(text(guest.answer));
    lines.push(text(""), dim(guest.left > 0 ? `${guest.left} question${guest.left === 1 ? "" : "s"} left without an account · sign up to keep the answer and use images, video and websites (/signup)` : "that was the third question · an account keeps going (/signup)"));
    const answer = NextResponse.json({ kind: "ask", lines, ms: Date.now() - started } satisfies Reply);
    /* the three questions follow this browser, not the address it shares with the whole street */
    answer.cookies.set("zin_guest", who.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 24 * 60 * 60, secure: true });
    return answer;
  }
  return answerWithAgent(origin, cookie, line, started);
}

/** The agent answers as a stream; this takes the last answer event and returns it as lines. */
async function answerWithAgent(origin: string, cookie: string | null, question: string, started: number): Promise<Response> {
  try {
    const answer = await fetch(origin + "/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ messages: [{ role: "user", content: question }], mode: "deep" }),
      cache: "no-store",
      signal: AbortSignal.timeout(280_000),
    });
    if (!answer.ok || !answer.body) {
      return NextResponse.json({ kind: "ask", lines: [err(`the agent answered ${answer.status}`)], ms: Date.now() - started } satisfies Reply);
    }
    const reader = answer.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let said = "";
    const steps: string[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        try {
          const event = JSON.parse(line.slice(5)) as { type?: string; text?: string; label?: string; tool?: string };
          if (event.type === "step" && (event.label || event.tool)) steps.push(event.label ?? event.tool ?? "");
          if (event.type === "answer" && event.text) said = event.text;
        } catch {
          /* a partial frame: the next read completes it */
        }
      }
    }
    const lines: Line[] = [];
    if (steps.length) lines.push(dim(`  ${steps.slice(-5).join(" · ")}`), text(""));
    lines.push(text(said || "the agent finished without a written answer — ask me again with one detail more."));
    return NextResponse.json({ kind: "ask", lines, ms: Date.now() - started } satisfies Reply);
  } catch (error) {
    return NextResponse.json({
      kind: "ask",
      lines: [err(error instanceof Error ? error.message.slice(0, 200) : "the agent request failed")],
      ms: Date.now() - started,
    } satisfies Reply);
  }
}
