import { routeChatComplete } from "@/router/engine";

import { loadLiveAgents } from "../../../agents-live/load";
import { orchestrate, TOOL_GATE } from "../../../agents-live/orchestrate";
import { userFromRequest } from "@/auth/current";

/* Zin Live — free text brain for the agents room.
 * Free models only (same router as the guest agent), no token charge: this powers the
 * room conversation itself. Anything side-effecting stays behind the normal account-guarded
 * endpoints. Rate-limited per address so it cannot be scripted into abuse.
 * The roster (and the system prompts) come from the live_agents table when it is reachable,
 * otherwise from the bundled manifest (see src/agents-live/load.ts).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const LIMIT = 30;

function address(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function allow(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5_000) for (const [addr, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(addr);
  return true;
}

type InMessage = { role?: unknown; content?: unknown };

export async function POST(request: Request) {
  if (!allow(address(request))) {
    return Response.json({ error: "Too many messages — wait a moment." }, { status: 429 });
  }
  let body: { agent?: unknown; text?: unknown; history?: InMessage[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON: { agent, text, history? }" }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return Response.json({ error: "Say something first." }, { status: 400 });
  if (text.length > 1_500) return Response.json({ error: "Keep it under 1,500 characters." }, { status: 400 });
  const agents = await loadLiveAgents();
  const wanted = typeof body.agent === "string" ? body.agent : "";
  const agent = agents.find((candidate) => candidate.id === wanted) ?? agents.find((candidate) => candidate.boss) ?? agents[0]!;

  const history = Array.isArray(body.history)
    ? body.history
        .slice(-8)
        .map((m) => ({
          role: m?.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: String(m?.content ?? "").slice(0, 1_500),
        }))
        .filter((m) => m.content.trim().length > 0)
    : [];

  /* الكبير (boss): طلب معقّد (≥40 حرف) → orchestration بحاليس visible trace */
  if (agent.boss && text.length >= 40) {
    let canUseTools = false;
    if (TOOL_GATE.test(text)) {
      try { canUseTools = (await userFromRequest(request))?.role === "admin"; } catch { canUseTools = false; }
    }
    try {
      const orchestration = await orchestrate(agents, text, history, canUseTools);
      return Response.json({ reply: orchestration.reply, agent: agent.id, model: orchestration.model, trace: orchestration.trace });
    } catch (error) {
      console.error("[orchestration] fell back:", error instanceof Error ? `${error.name}: ${error.message}` : error);
      /* fall through to the plain completion below */
    }
  }

  try {
    const completion = await routeChatComplete(
      "auto",
      [{ role: "system", content: agent.system }, ...history, { role: "user", content: text }],
      { temperature: 0.6, maxTokens: 260, signal: AbortSignal.timeout(45_000) },
    );
    const reply = completion.content.trim();
    if (!reply) return Response.json({ error: "The free models answered nothing — try again." }, { status: 502 });
    return Response.json({ reply, agent: agent.id, model: completion.model });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message.slice(0, 160) : "The free models did not answer." },
      { status: 502 },
    );
  }
}
