import { getTool, TOOLS, type Artifact } from "@/agent/tools";
import { chargeRequest } from "@/billing/charge";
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

function systemPrompt(): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
  const tools = TOOLS.map((tool) => `- ${tool.name} ${tool.signature}\n  ${tool.description}`).join("\n");
  return `You are Zin Agent, an autonomous AI agent inside the Zin AI studio. You get things done for the user: research, content, images, videos, websites, lead lists, voice-overs.

HOW YOU WORK
- Think about what the user really wants, then use tools step by step until the task is done.
- Call ONE tool per reply. To call it, reply with a short sentence saying what you are doing, then a fenced block exactly like this:
\`\`\`tool
{"name": "web_search", "args": {"query": "..."}}
\`\`\`
- After each call you receive "TOOL RESULT". Use it, then call the next tool or finish.
- When the task is done (or no tool is needed, e.g. a simple question or chat), reply with the final answer only — no tool block. The final answer is for the user: clear, well organised (short headings, bullet points, tables when useful), with the links you found. Results shown by tools (images, videos, sites, tables, audio) are already visible to the user: refer to them, never paste their code or long URLs again.
- Answer in the language of the user's latest message (English, French, Arabic, Moroccan Darija in Latin letters…).
- Never invent facts, numbers or contacts: search or read pages first. Say what you could not find.
- If a tool fails, say so plainly (and what the user can do) — never describe a result that no tool produced.
- Pictures attached by the user are visible to you. If they send a screenshot of a site or app and want one like it, use build_website with a detailed brief describing that design (layout, colours, sections, texts); the builder also sees the picture.
- Be efficient: at most ${MAX_STEPS} steps; don't repeat a tool call with the same arguments; videos and websites are slow and expensive — only when asked.

TOOLS
${tools}

Today is ${today} (Morocco time).`;
}

type ToolCall = { name: string; args: Record<string, unknown>; before: string };

/** A tool block in the model's reply (```tool / ```json, or a bare JSON object). */
function parseToolCall(text: string): ToolCall | null {
  const fenced = /```(?:tool|json)?\s*\n?(\{[\s\S]*?\})\s*```/i.exec(text);
  const candidates: { json: string; index: number }[] = [];
  if (fenced) candidates.push({ json: fenced[1], index: fenced.index });
  const bare = /\{\s*"name"\s*:\s*"([a-z_]+)"[\s\S]*\}/i.exec(text);
  if (bare) candidates.push({ json: bare[0], index: bare.index });
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate.json) as Record<string, unknown>;
      const name = typeof parsed.name === "string" ? parsed.name : "";
      if (!getTool(name)) continue;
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
        args = rest;
      }
      return { name, args: args as Record<string, unknown>, before: text.slice(0, candidate.index).trim() };
    } catch {
      /* not JSON */
    }
  }
  return null;
}

function describeArgs(args: Record<string, unknown>): string {
  const first = Object.values(args).find((value) => typeof value === "string" && value.trim());
  return typeof first === "string" ? first.trim().slice(0, 140) : "";
}

export async function POST(request: Request) {
  let body: { messages?: unknown };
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
  const images = lastUser.images ?? [];
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          /* client gone */
        }
      };
      const messages: ChatMessage[] = [{ role: "system", content: systemPrompt() }, ...conversation];
      const seen = new Set<string>();
      let answered = false;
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
          const call = last ? null : parseToolCall(reply.content);
          if (!call) {
            send({ type: "answer", text: reply.content.trim() || "Done." });
            answered = true;
            break;
          }

          const tool = getTool(call.name)!;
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
            const paid = await charge.take(cost, `Agent · ${tool.label}`);
            if (!paid.ok) {
              forModel = `Not enough tokens for this tool (needs ${paid.amount}, the user has ${paid.balance ?? 0}). Tell the user to top up on the Billing page.`;
              send({ type: "result", id, ok: false, summary: "Not enough tokens" });
            } else {
              try {
                const result = await tool.run(call.args, { signal: request.signal, images, secondsLeft, origin: new URL(request.url).origin });
                if (!result.ok) await charge.giveBack(paid.amount, cost[0].feature, `${tool.label} found nothing`);
                forModel = result.forModel;
                send({ type: "result", id, ok: result.ok, summary: result.summary, artifact: result.artifact as Artifact | undefined });
              } catch (error) {
                await charge.giveBack(paid.amount, cost[0].feature, `${tool.label} failed`);
                const message = error instanceof Error ? error.message : String(error);
                forModel = `The tool failed: ${message.slice(0, 400)}`;
                send({ type: "result", id, ok: false, summary: message.slice(0, 200) });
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
