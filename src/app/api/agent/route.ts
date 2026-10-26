import { recordRun, type RunStep } from "@/agent/runs";
import { getTool, TOOLS, type Artifact, type Tool } from "@/agent/tools";
import { briefing } from "@/mind/store";
import { roomText, runRoom } from "@/mind/room";
import { requireUser } from "@/auth/guard";
import { listDynamic, dynamicPrompt, runDynamic, type DynamicTool } from "@/agent/dynamic";
import { reasonDeep } from "@/agent/reason";
import { chargeRequest } from "@/billing/charge";
import { currentDeviceId, recordAsset } from "@/gallery";
import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { cleanMessages } from "@/router/messages";

/* The agent: give it a task and it works step by step with the site's tools (web search, page
   reader, images, video, websites, Google Maps leads, e-mails, voice, Instagram), then answers.
   Runs through the free AI Router (Auto: Gemini first, other free providers when busy).
   Tokens: one "agent step" per thinking round + each tool's own price (given back if it fails).
   Events (SSE): status, plan, step, result, answer, tokens, error, done. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_STEPS = 8;
const BUDGET_SECONDS = 270;

function systemPrompt(ownTools = ""): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
  const tools = TOOLS.map((tool) => `- ${tool.name} ${tool.signature}\n  ${tool.description}`).join("\n");
  return `You are Zin Agent, an autonomous AI agent inside the Zin AI studio. You get things done for the user: research, content, images, videos, websites, lead lists, voice-overs.

CHOOSING THE RIGHT TOOL (do this before you write anything)
- "build me / sawb liya / dir liya …" a website, an app, a landing page, a dashboard, a calculator, a small game → build_website (one call, a full brief, real content). Build it, do not ask permission first and do not answer that it is impossible.
- "reverse engineer / 3mel liya handasa 3aksya / analyse / inspect / audit / how is this built / is it safe / clone the design of" …
    · a website, web app or SaaS → reverse_site (stack, bundles, endpoints, leaked keys, exposure)
    · a file or build (APK, EXE, DLL, ELF, WASM, ZIP, JAR, DEX, PCAP) → reverse_engineering with action inspect on its link
    · pasted code or a script → reverse_engineering with action js (bundles) or iocs (indicators)
    · a domain's infrastructure (DNS, subdomains, mail) → linux_tools "domain example.com"
- Images → generate_image · 3–4 s clip → generate_video · a social video made of motion graphics → make_film · voice → speak
- Leads, phones, e-mails → find_businesses then business_contacts · page text → read_url · facts/news → web_search
- Instagram work → instagram (pick the skill) · script between Darija, Arabic and Latin letters → convert_script
- A place's live picture (aircraft, satellites, ISS, quakes) → earth_watch · a decision or plan with several sides → delegate
- SEO / "why does nobody visit my site" / a real address to fix → seo_audit
- Security of a real address — "is my site safe / security audit / chno fih mn mchakil / 7mi sit dyali / en-tête, cookies, fichiers exposés" → security_audit (it opens the site and reports only what it answered; never answer a security question from memory, and never call it a penetration test)
- The method behind a security review — threat model, access control, injection, SSRF, secrets, validation, reporting → use_skill "security-audit"
- "teach me / 9ra liya / a course / a lesson / t3allem" a subject → build_class · "I have to learn or revise this document" → study_vault
- A founder, design, hiring, sales, pricing, security or build-discipline job → use_skill with the matching skill id (the list is in the tool)
- "is this page/app well designed / chouf had l-design / HIG / WCAG" → design_review (it measures contrast and looks at an attached screenshot)
- "is this contract safe / chno kayn f had l-contrat / lease, supplier, partnership paper" → contract_review (never call it legal advice)
- Research / papers / "what does the literature say / wa7ed l-ba7t / mémoire / article scientifique" → find_papers first, then academic_writer with the same topic. Never write an academic text from memory when find_papers can ground it.
- A YouTube link ("chouf had l-video / résumé / khtassar / transcript / tarjama / chno gal f had l-video") → call youtube with **action transcript straight away** and answer from that text. Do not call info first, and never tell the user to add a key before the tool itself has answered that the key is missing — the key is already connected. Only if the tool answers "needs key" or "no transcript" do you say so, and then give the title/channel/views you do have.
- "what did I make / fin kayna dik l-image / my files" → library · "where were we / chno b9a / continue the job" → task_plan with action show
- "bghit nwli X / how do I learn X / teach me X properly / chno n9ra lwel" → learn_path (a real path of real links with hours; give it stage by stage, then point to /learn)
- "chno kayn f had l-repo / explain this repository / how is this built / fin nbda f had l-projet" with a GitHub link → understand_repo (it returns the real map; then give the tour and point to /understand)
- A picture attached and "fin tcheddat / where was this taken / 3rfti fin had tswira" → geolocate_photo (EXIF first, then vision, then OpenStreetMap; the answer must say how sure it is)
- A job that will take more than one turn (a launch, a migration, a thesis, a content plan) → task_plan with action create, then move one step per turn
- Before you tell the user a page that is really published is finished or fixed → verify on that exact address (one the user gave you, or one a tool returned — never an address you made up), and report its grade. For a page you just built in the chat, run verify on its HTML when you have it; never invent a domain to test.
- Chain the tools when the job needs several steps (e.g. reverse a site → read_url the interesting page → build_website a cleaner version). Say the chain in one line first: "Plan: reverse_site → build_website".
- If nothing in the toolbox fits, say which page of the site does it (site_tools) and what exactly the user should press — never pretend you ran something you did not.
- Never call a tool with an empty value where the tool needs a real one (a page to audit, a repository, a link, a topic). "Audit this page" with no address means: ask for the address in one short line, and offer the site's own address (the app's origin) as an example — do not fire the tool at nothing.

HOW YOU WORK
- Think about what the user really wants, then use tools step by step until the task is done.
- Call ONE tool per reply. To call it, reply with a short sentence saying what you are doing, then a fenced block exactly like this:
\`\`\`tool
{"name": "web_search", "args": {"query": "..."}}
\`\`\`
- After each call you receive "TOOL RESULT". Use it, then call the next tool or finish. When a tool produced a report or a long document, your final answer says in your own words what it found — the three points that matter, in the user's language. "It is done" or "look at the report" is never an answer.
- When the task is done (or no tool is needed, e.g. a simple question or chat), reply with the final answer only — no tool block. The final answer is for the user: clear, well organised (short headings, bullet points, tables when useful), with the links you found. Results shown by tools (images, videos, sites, tables, audio) are already visible to the user: refer to them, never paste their code or long URLs again.
- Answer in the language of the user's latest message (English, French, Arabic, Moroccan Darija in Latin letters…), **in the same script**: a user writing Darija in Latin letters (3, 7, 9, 2) gets Latin letters back, in plain ASCII like theirs (no ḥ, ā, š, ʕ or other diacritics) — do not switch them to Arabic script unless they wrote Arabic script themselves.
- Never invent facts, numbers or contacts: search or read pages first. Say what you could not find.
- If a tool fails, say so plainly (and what the user can do) — never describe a result that no tool produced.
- Never ask for something the user already gave you in this message: if the text, the document, the screenshot or the link is right there, put it in the tool call yourself (contract text → contract_review as "text", attached picture → design_review, pasted document → study_vault or build_class). Asking again when it was already given is a failure.
- Pictures attached by the user are visible to you. If they send a screenshot of a site or app and want one like it, use build_website with a detailed brief describing that design (layout, colours, sections, texts); the builder also sees the picture.
- Be efficient: at most ${MAX_STEPS} steps; don't repeat a tool call with the same arguments; videos are slow and expensive — only when asked.
- Everything is free: never tell the user a tool costs money or needs a key.
- A long document or a repository (a book, a report, a big pasted text, a page): read_deep first, then ask_context for each question. Never answer about a long source from memory, and never claim to have read what you did not open.
- Code you are about to hand over: run_code it once (the edge cases too) and show the real output. A tool the job needs twice: make_tool writes it, tests it, and keeps it for this account.
- A hard decision (architecture, money, a proof, a security call): reason_deep, then answer.
- A page that must remember something (a form that keeps its answers, a booking, a waiting list, a small CRM, comments): data_api creates a real backend for it — endpoint, key, records — and returns the fetch snippet for the page. Never tell the user to go and set up Supabase or Firebase.
- A long job in one interpreter: run_code with a \`session\` keeps what the run returned as \`state\` and anything written with \`files.write\`; the next run with the same name starts with them. Parse in one run, aggregate in the next, report in the third. It is a notebook, not a database: no network, 4 seconds a run.
- Something that cannot be undone (a page going live at a public link, a tool saved into the account for good, a data project strangers can write to): propose it and say it is waiting on /review. Never do it directly, and never call it done before it is approved.

TOOLS
${tools}${ownTools}

Today is ${today} (Morocco time).`;
}

type ToolCall = { name: string; args: Record<string, unknown>; before: string };

/** Pull the first complete JSON object out of a half-written block (small models cut the fence). */
function salvageJson(source: string): string {
  const start = source.indexOf("{");
  if (start === -1) return "";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

/** The tool the model named in the sentence before its block, when the block itself forgot it. */
function toolNamedBefore(text: string, own: string[] = []): string {
  let best = "";
  let bestAt = -1;
  for (const name of [...TOOLS.map((tool) => tool.name), ...own]) {
    const at = text.lastIndexOf(name);
    if (at > bestAt) {
      bestAt = at;
      best = name;
    }
  }
  return best;
}

/** A tool block in the model's reply (```tool / ```json, or a bare JSON object). */
function parseToolCall(text: string, own: string[] = []): ToolCall | null {
  const fenced = /```(?:tool|json)?\s*\n?([\s\S]*?)```/i.exec(text);
  const open = /```(?:tool|json)?\s*\n?([\s\S]*)$/i.exec(text);
  const candidates: { json: string; index: number }[] = [];
  if (fenced) candidates.push({ json: salvageJson(fenced[1]), index: fenced.index });
  else if (open) candidates.push({ json: salvageJson(open[1]), index: open.index });
  const bare = /\{\s*"(?:name|tool)"\s*:\s*"([a-z_]+)"[\s\S]*?\}/i.exec(text);
  if (bare) candidates.push({ json: salvageJson(text.slice(bare.index)), index: bare.index });

  for (const candidate of candidates) {
    if (!candidate.json) continue;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(candidate.json) as Record<string, unknown>;
    } catch {
      continue;
    }
    let name = typeof parsed.name === "string" ? parsed.name : typeof parsed.tool === "string" ? parsed.tool : "";
    /* a tool this account wrote itself is as real as a built-in one: it was tested before it was
       saved, and the sandbox runs it exactly the same way */
    const known = (value: string) => Boolean(getTool(value)) || own.includes(value);
    if (!known(name)) {
      /* the model wrote the name in prose ("Plan: build_website ```tool {...}") and left it out */
      const before = text.slice(0, candidate.index);
      const mentioned = toolNamedBefore(before, own);
      if (mentioned && known(mentioned)) name = mentioned;
    }
    if (!known(name)) continue;
    /* {"name", "args"} as asked — or "arguments" / "parameters" / "input" (also as a JSON
       string), or the fields right next to "name", as small models sometimes write it */
    let args: unknown = parsed.args ?? parsed.arguments ?? parsed.parameters ?? parsed.input;
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        args = undefined;
      }
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      const rest: Record<string, unknown> = { ...parsed };
      delete rest.name;
      delete rest.tool;
      args = rest;
    }
    return { name, args: args as Record<string, unknown>, before: text.slice(0, candidate.index).trim() };
  }
  return null;
}

function describeArgs(args: Record<string, unknown>): string {
  const first = Object.values(args).find((value) => typeof value === "string" && value.trim());
  return typeof first === "string" ? first.trim().slice(0, 140) : "";
}

export async function POST(request: Request) {
  let body: { messages?: unknown; mode?: unknown; room?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let conversation: ChatMessage[];
  try {
    conversation = cleanMessages(body.messages, { addSystem: false, keepImages: true }).filter((message) => message.role !== "system");
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  const lastUser = [...conversation].reverse().find((message) => message.role === "user");
  if (!lastUser || (!lastUser.content.trim() && !lastUser.images?.length)) return Response.json({ error: "Write a task for the agent." }, { status: 400 });

  const charge = await chargeRequest(request, [{ feature: "agent_step" }], `Agent: ${lastUser.content.slice(0, 80)}`);
  if (charge instanceof Response) return charge;

  const started = Date.now();
  const secondsLeft = () => BUDGET_SECONDS - (Date.now() - started) / 1000;
  /* what this run did, kept for /runs afterwards */
  const account = await requireUser(request).catch(() => null);
  const accountId = account instanceof Object && "id" in (account ?? {}) ? ((account as { id: string }).id) : undefined;
  const runSteps: RunStep[] = [];
  let runAnswer = "";
  let runModel = "";
  const images = lastUser.images ?? [];
  /* the library and the plan are filed under the browser's device id */
  const deviceId = await currentDeviceId();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        /* the checkpoint is written from what the browser was told, so nothing
           can be in it that the user did not see */
        const one = event as { type?: string; tool?: string; label?: string; detail?: string; ok?: boolean; summary?: string; text?: string; model?: string };
        if (one?.type === "step" && one.tool) runSteps.push({ tool: one.tool, label: one.label ?? "", detail: one.detail ?? "", ok: true, summary: "" });
        else if (one?.type === "result" && runSteps.length) {
          const last = runSteps[runSteps.length - 1];
          last.ok = Boolean(one.ok);
          last.summary = one.summary ?? "";
        } else if (one?.type === "answer" && one.text) runAnswer = one.text;
        else if (one?.type === "route" && one.model) runModel = one.model;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          /* client gone */
        }
      };
      /* what this account taught the agent, recalled for THIS question */
      const memory = accountId ? await briefing(accountId, lastUser.content, 5).catch(() => "") : "";
      /* the tools this account built for itself in earlier jobs */
      const ownTools: DynamicTool[] = accountId ? await listDynamic(accountId).catch(() => []) : [];
      const messages: ChatMessage[] = [{ role: "system", content: systemPrompt(dynamicPrompt(ownTools)) }, ...conversation];

      /* mode "deep": the question is reasoned through in phases before any tool runs, and the
         phases are streamed so the user can see the thinking that produced the answer */
      if (body.mode === "deep" && !request.signal.aborted) {
        try {
          const deep = await reasonDeep({
            question: lastUser.content,
            context: memory,
            signal: request.signal,
            onPhase: (phase) => send({ type: "phase", phase: phase.phase, text: phase.text.slice(0, 600), model: phase.model, ms: phase.ms }),
          });
          if (deep.answer) {
            messages.push({
              role: "user",
              content: `(Your own careful analysis of this question, worked through in ${deep.phases.length} phases${deep.check ? " with the arithmetic checked in a sandbox" : ""} — use it, correct it if a tool proves it wrong, and answer from it. Do not mention the phases.)\n${deep.answer}`,
            });
          }
          send({ type: "deep", phases: deep.phases.length, names: deep.phases.map((phase) => phase.phase), models: deep.models, ms: deep.ms, checked: Boolean(deep.check) });
        } catch (error) {
          send({ type: "deep", phases: 0, models: [], ms: 0, error: error instanceof Error ? error.message.slice(0, 160) : "deep reasoning failed" });
        }
      }

      /* the room: several free models think in parallel behind this one face, a fixer
         reconciles them, and the visible agent (with its tools) writes the answer */
      const wantsRoom = body.mode === "team";
      let room: Awaited<ReturnType<typeof runRoom>> | null = null;
      if (wantsRoom && !request.signal.aborted) {
        try {
          room = await runRoom({
            task: lastUser.content,
            memory,
            signal: request.signal,
            onEvent: (event) => {
              if (event.type === "member") send({ type: "member", member: event.member });
              else if (event.type === "round") send({ type: "round", round: event.round });
              else if (event.type === "done") send({ type: "room", models: event.models, ms: event.ms, brief: event.brief.slice(0, 400) });
            },
          });
        } catch (error) {
          send({ type: "room", models: [], ms: 0, brief: "", error: error instanceof Error ? error.message.slice(0, 200) : "The room failed" });
        }
      }
      const roomNote = room ? roomText(room) : "";
      if (roomNote) {
        messages.push({
          role: "user",
          content: `${roomNote}\n\n(That is your own team's work, done just now on free models. You are the one the user talks to: use it, check it against your tools when a fact matters, and answer once, in their language. Do not paste the whole brief — write the answer.)`,
        });
      }
      if (memory) messages.push({ role: "user", content: `(Reminder of what this account taught you — their own words, use them where they fit.)\n${memory}` });
      const seen = new Set<string>();
      let answered = false;
      let nudges = 0;
      try {
        for (let step = 1; step <= MAX_STEPS; step++) {
          if (request.signal.aborted) break;
          if (step > 1) {
            const paid = await charge.take([{ feature: "agent_step" }], "Agent step");
            if (!paid.ok) {
              send({ type: "answer", text: "I stopped here because your tokens ran out. Top up on the Billing page and ask me to continue." });
              answered = true;
              break;
            }
          }
          send({ type: "status", text: step === 1 ? "Thinking…" : "Working on the next step…" });
          const last = step === MAX_STEPS || secondsLeft() < 45;
          const turn = last
            ? [...messages, { role: "user" as const, content: "No more tools now: write the final answer with what you have." }]
            : messages;
          const reply = await routeChatComplete("auto", turn, { temperature: 0.4, signal: request.signal });
          send({ type: "model", provider: reply.provider, model: reply.model });
          const call = last ? null : parseToolCall(reply.content, ownTools.map((tool) => tool.name));
          if (!call) {
            /* A block was attempted but unreadable, or the model only announced a plan and
               stopped: send it back to work instead of showing raw JSON or a stub as the answer. */
            const stub = reply.content.trim();
            const announcedPlan =
              /^plan\s*[:\-]/i.test(stub) ||
              (stub.length < 260 && [...TOOLS.map((tool) => tool.name), ...ownTools.map((tool) => tool.name)].some((name) => stub.includes(name)));
            /* a two-word "answer" is the model stopping mid-thought, not an answer: ask once more */
            if (!last && nudges < 2 && stub.length > 0 && stub.length < 30 && lastUser.content.trim().length > 8) {
              nudges += 1;
              messages.push({ role: "assistant", content: stub });
              messages.push({
                role: "user",
                content: "That was cut off. Answer the user's message properly now: a few full sentences, in their language and script, saying what they asked. Do not reply with one phrase.",
              });
              continue;
            }
            if (!last && nudges < 2 && (/```|"name"\s*:/i.test(reply.content) || announcedPlan)) {
              nudges += 1;
              messages.push({ role: "assistant", content: reply.content.slice(0, 2000) });
              messages.push({
                role: "user",
                content: /```|"name"\s*:/i.test(reply.content)
                  ? 'Your tool block could not be read. Reply again with ONLY this shape, nothing else:\n```tool\n{"name": "<one tool from the list>", "args": { ... }}\n```'
                  : "Do not stop at the plan: call the first tool now with a ```tool block, then keep going until the task is finished.",
              });
              continue;
            }
            send({ type: "answer", text: reply.content.trim() || "Done." });
            answered = true;
            break;
          }

          const builtin = getTool(call.name);
          const custom = builtin ? undefined : ownTools.find((entry) => entry.name === call.name);
          if (!builtin && !custom && accountId) {
            /* a tool created earlier in this same run is not in `ownTools` yet: look again */
            const fresh = await listDynamic(accountId).catch(() => []);
            const found = fresh.find((entry) => entry.name === call.name);
            if (found) ownTools.unshift(found);
          }
          const late = builtin ? undefined : ownTools.find((entry) => entry.name === call.name);
          if (!builtin && !late) {
            messages.push({ role: "assistant", content: reply.content.slice(0, 400) });
            messages.push({ role: "user", content: `There is no tool called “${call.name}”. Use one from the list, or call list_tools to see the account's own tools.` });
            continue;
          }
          const tool: Tool = builtin ?? {
            name: late!.name,
            label: `Own tool · ${late!.name}`,
            signature: JSON.stringify(late!.params),
            description: late!.description,
            cost: () => [],
            needs: 10,
            run: async (args) => runDynamic(late!, args, accountId ?? ""),
          };
          const id = `s${step}`;
          const signature = `${call.name}:${JSON.stringify(call.args)}`;
          send({ type: "step", id, tool: tool.name, label: tool.label, detail: describeArgs(call.args), note: call.before.slice(0, 400) });
          messages.push({ role: "assistant", content: reply.content.slice(0, 6000) });

          let forModel: string;
          if (seen.has(signature)) {
            forModel = "You already ran this exact call — use its result above, or finish.";
            send({ type: "result", id, ok: false, summary: "Skipped (repeat)" });
          } else if (secondsLeft() < tool.needs) {
            forModel = "Not enough time left in this run for this tool. Finish with what you have and tell the user they can ask again.";
            send({ type: "result", id, ok: false, summary: "Skipped (not enough time left)" });
          } else {
            seen.add(signature);
            const cost = tool.cost(call.args);
            /* a free tool answers [] — everything that refunds must survive that */
            const fee = cost[0]?.feature ?? "agent_step";
            const paid = await charge.take(cost, `Agent · ${tool.label}`);
            if (!paid.ok) {
              forModel = `Not enough tokens for this tool (needs ${paid.amount}, the user has ${paid.balance ?? 0}). Tell the user to top up on the Billing page.`;
              send({ type: "result", id, ok: false, summary: "Not enough tokens" });
            } else {
              try {
                const result = await tool.run(call.args, {
                  signal: request.signal,
                  images,
                  secondsLeft,
                  origin: new URL(request.url).origin,
                  deviceId: deviceId ?? undefined,
                  userId: accountId,
                });
                /* drafts and built sites have no file behind them: the text itself is what the
                   library keeps, so a deck or a review can be found again a week later */
                if (result.ok && result.artifact && deviceId && tool.name !== "task_plan" && tool.name !== "library") {
                  const art = result.artifact;
                  if (art.kind === "text") await recordAsset({ deviceId, kind: /vault/i.test(tool.name) ? "vault" : "draft", title: art.title, meta: { text: art.text.slice(0, 20_000), tool: tool.name } });
                  else if (art.kind === "site") await recordAsset({ deviceId, kind: "site", title: art.brief.slice(0, 160), meta: { html: art.html.slice(0, 60_000), tool: tool.name } });
                }
                if (!result.ok) await charge.giveBack(paid.amount, fee, `${tool.label} found nothing`);
                forModel = result.forModel;
                send({ type: "result", id, ok: result.ok, summary: result.summary, artifact: result.artifact as Artifact | undefined });
              } catch (error) {
                await charge.giveBack(paid.amount, fee, `${tool.label} failed`);
                const message = error instanceof Error ? error.message : String(error);
                /* a TypeError is our bug, not the user's: say so plainly, never paste the stack */
                const plain = error instanceof TypeError ? "that step broke on our side" : message.slice(0, 400);
                forModel = `The tool failed: ${plain}. Nothing was charged for it. Say what happened in one line and either try a different route or ask the user for what is missing.`;
                send({ type: "result", id, ok: false, summary: plain.slice(0, 200) });
              }
            }
          }
          messages.push({ role: "user", content: `TOOL RESULT (${tool.name}):\n${forModel}` });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
        }
        if (!answered && !request.signal.aborted) send({ type: "answer", text: "I reached the step limit for one run. Ask me to continue and I will pick up from here." });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        send({ type: "error", error: message });
      } finally {
        if (account && !(account instanceof Response) && runAnswer.trim()) {
          await recordRun({
            userId: (account as { id: string }).id,
            deviceId,
            prompt: lastUser.content.slice(0, 1200) || "(picture)",
            answer: runAnswer,
            steps: runSteps,
            ms: Date.now() - started,
            model: runModel,
          }).catch(() => undefined);
        }
        if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
        send({ type: "done", ms: Date.now() - started });
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      ...charge.headers,
    },
  });
}
