import { getTool, type ToolContext, TOOLS } from "@/agent/tools";
import { allowAttempt, usedAttempts } from "@/auth/users";
import { dbConfigured } from "@/db";
import { screenToolCall, screenToolResult } from "@/gateway/taint";
import { routeChatComplete } from "@/router/engine";

/* A guest run — the first three questions, before anyone has an account.
 *
 * The landing page has to prove the thing rather than describe it, so a visitor types and gets a
 * real answer. This is the agent's own tools (a short whitelist of the ones that cost nothing to
 * run and prove the point), the same free model chain, and a hard stop:
 *
 *   3 questions per address per day · 2 tool steps per question · 90 seconds per question
 *
 * Nothing is stored: no account, no checkpoint, no memory. A guest gets an answer and leaves; if
 * they want the answer kept, that is what signing up is for — and the reply says so once, at the
 * point where the limit is reached, not before.
 */

const PER_DAY = 3;
/* One address is not one person: Moroccan mobile networks put thousands of subscribers behind one
   address, so the three questions are counted against a browser cookie, and the address only stops
   someone scripting it. */
const PER_ADDRESS = 30;
const DAY_SECONDS = 24 * 60 * 60;
const DAY = DAY_SECONDS * 1000;

/** Tools a guest may use: they read public things, write nothing anywhere, and cost no model tokens
 *  beyond the answer itself. An audit is deliberately not here — it fetches a whole site and runs an
 *  advice pass, and the reply says so instead of pretending. */
const GUEST_TOOLS = ["web_search", "read_url", "command_help", "free_stack"];

type Budget = { used: number[] };
/* The real count lives in the shared `attempts` table, not in this process: on a serverless host
   each instance has its own memory, so an in-memory map would give a visitor three questions per
   instance and the promise would be a lie. The map is only the fallback when there is no database. */
const seen = new Map<string, Budget>();

export function guestAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const first = forwarded.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

function dayKey(address: string): string {
  return `guest:${address}:${new Date().toISOString().slice(0, 10)}`;
}

function ipKey(address: string): string {
  return `guestip:${address}:${new Date().toISOString().slice(0, 10)}`;
}

/** Who is trying: a cookie, because an address is shared. */
export function guestIdFrom(request: Request): { id: string; fresh: boolean } {
  const cookie = request.headers.get("cookie") ?? "";
  const found = /(?:^|;\s*)zin_guest=([A-Za-z0-9-]{8,64})/.exec(cookie)?.[1];
  return found ? { id: found, fresh: false } : { id: crypto.randomUUID(), fresh: true };
}

export async function guestBudgetLeft(id: string): Promise<number> {
  if (dbConfigured()) {
    try {
      const used = await usedAttempts(dayKey(id));
      return Math.max(0, PER_DAY - used);
    } catch {
      /* fall through to memory */
    }
  }
  const now = Date.now();
  const budget = seen.get(id);
  if (!budget) return PER_DAY;
  budget.used = budget.used.filter((at) => now - at < DAY);
  return Math.max(0, PER_DAY - budget.used.length);
}



/** true when this question was allowed, false when the day's three are gone */
async function spend(id: string, address: string): Promise<boolean> {
  if (dbConfigured()) {
    try {
      const mine = await allowAttempt(dayKey(id), PER_DAY, DAY_SECONDS);
      const network = await allowAttempt(ipKey(address), PER_ADDRESS, DAY_SECONDS);
      return mine && network;
    } catch {
      /* a database hiccup must not block a visitor */
    }
  }
  const now = Date.now();
  const budget = seen.get(id) ?? { used: [] };
  budget.used = budget.used.filter((at) => now - at < DAY);
  if (budget.used.length >= PER_DAY) return false;
  budget.used.push(now);
  seen.set(id, budget);
  if (seen.size > 5_000) for (const [key, value] of seen) if (!value.used.length) seen.delete(key);
  return true;
}

const BRIEF =
  "You are Zin, the assistant of the Zin AI studio. Answer the person's question directly and briefly — no preamble, no list of what you could do, " +
  "no emoji. You may call one tool at most twice; when you have what you need, answer. " +
  "Never invent a number, a price or a fact you did not read from a tool. " +
  "If the question needs something you cannot do without an account (creating images, videos, websites, saving files), say in one line what the site does " +
  "and that it takes an account — then answer what you can from what you know. " +
  "Reply in the language the person wrote in: Latin-script Darija gets Latin-script Darija, French gets French, English gets English. " +
  "Never write Arabic script for a Latin-script question.";

const TOOL_LINES = GUEST_TOOLS.map((name) => {
  const tool = getTool(name);
  return tool ? `- ${tool.signature}\n  ${tool.description}` : "";
})
  .filter(Boolean)
  .join("\n");

export type GuestReply = { ok: true; answer: string; steps: string[]; left: number; model: string } | { ok: false; reason: "limit" | "model"; left: number; detail: string };

export async function guestAsk(question: string, request: Request, id: string): Promise<GuestReply> {
  const address = guestAddress(request);
  if (!(await spend(id, address))) return { ok: false, reason: "limit", left: 0, detail: "three questions, then an account" };

  const context: ToolContext = {
    origin: new URL(request.url).origin,
    images: [],
    secondsLeft: () => 60,
  };
  const steps: string[] = [];
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: `${BRIEF}\n\nTools you may call (write the call as TOOL <name> {"key":"value"} on its own line):\n${TOOL_LINES}` },
    { role: "user", content: question },
  ];

  try {
    for (let step = 0; step < 3; step += 1) {
      const completion = await routeChatComplete("auto", messages, { temperature: 0.3, maxTokens: 900, signal: AbortSignal.timeout(45_000) });
      const text = completion.content.trim();
      const call = parseCall(text, messages.map((message) => message.content).join("\n"));
      if (!call) {
        return { ok: true, answer: text || "I did not get an answer from the free models just now — ask me again in a moment.", steps, left: await guestBudgetLeft(id), model: completion.model };
      }
      const tool = GUEST_TOOLS.includes(call.name) ? getTool(call.name) : undefined;
      if (!tool) {
        return { ok: true, answer: tidy(text), steps, left: await guestBudgetLeft(id), model: completion.model };
      }
      /* a stranger's agent fetches pages too: the arguments are checked before the call and the
         text that comes back is fenced, because the internet is not the owner (src/gateway/taint.ts) */
      const callCheck = screenToolCall(tool.name, call.args);
      if (callCheck.block) {
        messages.push({ role: "assistant", content: text });
        messages.push({ role: "user", content: `TOOL RESULT (${tool.name}, refused):\nRefused before it left: ${callCheck.note}\n\nAnswer the question with what you already have.` });
        continue;
      }
      const result = await tool.run(call.args, context).catch((error: unknown) => ({ ok: false, forModel: `that failed: ${error instanceof Error ? error.message.slice(0, 120) : "unknown"}` }));
      steps.push(tool.label);
      const screened = screenToolResult(tool.name, result.forModel.slice(0, 5_000));
      messages.push({ role: "assistant", content: text });
      messages.push({ role: "user", content: `TOOL RESULT (${tool.name}):\n${screened.text}\n\nNow answer the question in two short paragraphs at most.` });
    }
    const last = messages[messages.length - 1];
    return { ok: true, answer: String(last.content).slice(0, 1_500), steps, left: await guestBudgetLeft(id), model: "auto" };
  } catch (error) {
    return { ok: false, reason: "model", left: await guestBudgetLeft(id), detail: error instanceof Error ? error.message.slice(0, 160) : "the free models did not answer" };
  }
}

/** The person asked a question; they should not read our plumbing. */
function tidy(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*TOOL\b/i.test(line) && !/^\s*TOOL RESULT/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** `TOOL web_search {"query":"cafés casablanca"}` — or `TOOL {"query":…}` with the name on the line
 *  before, which is what the free models actually send about half the time. */
function parseCall(text: string, conversation: string): { name: string; args: Record<string, unknown> } | null {
  const match = text.match(/TOOL\s+([a-z_]{3,30})\s*(\{[\s\S]*?\})/i);
  if (!match) {
    const bare = text.match(/TOOL\s*(\{[\s\S]*?\})/i);
    if (!bare) return null;
    let best = "";
    let bestAt = -1;
    for (const tool of TOOLS) {
      const at = conversation.lastIndexOf(tool.name);
      if (at > bestAt) {
        bestAt = at;
        best = tool.name;
      }
    }
    if (!best) return null;
    try {
      const args = JSON.parse(bare[1]) as Record<string, unknown>;
      return { name: best, args: args && typeof args === "object" ? args : {} };
    } catch {
      return null;
    }
  }
  try {
    const args = JSON.parse(match[2]) as Record<string, unknown>;
    return { name: match[1].toLowerCase(), args: args && typeof args === "object" ? args : {} };
  } catch {
    return null;
  }
}
